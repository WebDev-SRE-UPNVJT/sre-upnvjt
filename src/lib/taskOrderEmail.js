import { db } from "@/lib/db";
import { user } from "@/db/schema";
import { eq, and, ilike, or } from "drizzle-orm";
import { sendEmail } from "./email";

/**
 * Base Application URL for CTA buttons
 */
function getBaseUrl() {
  return process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "https://sreupnjatim.com";
}

/**
 * Beautiful HTML email wrapper with SRE UPN Veteran Jawa Timur branding
 */
function emailTemplate({ title, badge, greeting, paragraphs = [], tableRows = [], ctaText, ctaUrl, note }) {
  const primaryColor = "#10b981"; // Emerald
  const darkColor = "#0f172a"; // Slate-900

  const rowsHtml = tableRows.map(([label, val]) => `
    <tr>
      <td style="padding: 9px 12px; font-weight: 600; color: #64748b; font-size: 13px; width: 35%; border-bottom: 1px solid #f1f5f9; vertical-align: top;">${label}</td>
      <td style="padding: 9px 12px; color: #0f172a; font-size: 13px; font-weight: 500; border-bottom: 1px solid #f1f5f9; vertical-align: top;">${val}</td>
    </tr>
  `).join("");

  const paragraphsHtml = paragraphs.map(p => `
    <p style="margin: 0 0 14px 0; color: #334155; font-size: 14px; line-height: 1.6;">${p}</p>
  `).join("");

  return `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <!-- Main Card -->
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;" cellspacing="0" cellpadding="0">
          
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #064e3b 0%, #065f46 50%, #047857 100%); padding: 32px 28px; text-align: left;">
              <div style="display: inline-block; padding: 4px 10px; background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.25); border-radius: 999px; font-size: 11px; font-weight: 700; color: #a7f3d0; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 10px;">
                ${badge || "SRE UPN Veteran Jawa Timur"}
              </div>
              <h1 style="margin: 0; color: #ffffff; font-size: 22px; font-weight: 800; line-height: 1.3; letter-spacing: -0.02em;">
                ${title}
              </h1>
              <p style="margin: 6px 0 0 0; color: #d1fae5; font-size: 13px; font-weight: 400;">
                Delegasi Tugas & Kolaborasi Antar-Departemen
              </p>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td style="padding: 28px 28px 24px 28px;">
              ${greeting ? `<h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 16px; font-weight: 700;">${greeting}</h2>` : ""}
              ${paragraphsHtml}

              <!-- Table Summary -->
              ${tableRows.length > 0 ? `
              <div style="margin: 20px 0; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  ${rowsHtml}
                </table>
              </div>
              ` : ""}

              <!-- CTA Button -->
              ${ctaText && ctaUrl ? `
              <div style="margin: 28px 0 16px 0; text-align: center;">
                <a href="${ctaUrl}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #ffffff; font-weight: 800; font-size: 14px; text-decoration: none; padding: 13px 32px; border-radius: 10px; box-shadow: 0 4px 14px rgba(16,185,129,0.35); letter-spacing: 0.02em;">
                  ${ctaText} &rarr;
                </a>
              </div>
              ` : ""}

              ${note ? `
              <p style="margin: 20px 0 0 0; padding: 12px; background-color: #f1f5f9; border-radius: 8px; color: #475569; font-size: 12px; line-height: 1.5; font-style: italic;">
                ${note}
              </p>
              ` : ""}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 28px; text-align: center; color: #94a3b8; font-size: 12px;">
              <p style="margin: 0 0 4px 0; font-weight: 600; color: #64748b;">Society of Renewable Energy (SRE) UPN Veteran Jawa Timur</p>
              <p style="margin: 0;">Email ini dikirim secara otomatis oleh Sistem Delegasi Tugas SRE Officer Portal.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * 1. NOTIFIKASI AWAL ORDER DIBUAT (Kepada Manager Divisi / Director Departemen & Tembusan)
 * - Jika memilih Divisi Spesifik (misal Crevdes): Masuk ke Manager Divisi tersebut.
 * - Jika tidak memilih divisi: Masuk ke Director Departemen tersebut.
 * - Jika departemen Executive (misal Sekretaris): Masuk ke akun Sekretaris/Executive.
 * - Tembusan (CC): Masuk ke Atasan / Wakil Presiden / Pengawas yang dipilih.
 */
export async function sendOrderCreatedNotification({ order, targetDept, targetDiv, requester, supervisor, supervisors }) {
  try {
    const portalUrl = `${getBaseUrl()}/officer/orders`;
    let recipientUsers = [];

    // CASE 1: Executive Department (e.g. Secretary / Pres / VP)
    if (targetDept?.code === "EXE" || targetDept?.name?.toLowerCase().includes("executive")) {
      const execUsers = await db.query.user.findMany({
        where: and(eq(user.isActive, true), eq(user.departmentId, targetDept.id)),
      });
      // Prioritize secretary if task relates to administration / letters
      const isSecretarial = order.taskType?.toLowerCase().includes("surat") || order.taskType?.toLowerCase().includes("sk") || order.taskType?.toLowerCase().includes("proposal");
      const secretaries = execUsers.filter(u => u.positionName?.toLowerCase().includes("secretary"));
      if (isSecretarial && secretaries.length > 0) {
        recipientUsers = secretaries;
      } else {
        recipientUsers = execUsers.length > 0 ? execUsers : [];
      }
    } 
    // CASE 2: Specific Division chosen (e.g. Crevdes) -> Find Manager of that division
    else if (targetDiv && targetDiv.id) {
      const managers = await db.query.user.findMany({
        where: and(
          eq(user.isActive, true),
          eq(user.divisionId, targetDiv.id),
          ilike(user.positionName, "%Manager%")
        ),
      });

      if (managers.length > 0) {
        recipientUsers = managers;
      } else {
        // Fallback to Director of the parent department
        const directors = await db.query.user.findMany({
          where: and(
            eq(user.isActive, true),
            eq(user.departmentId, targetDept.id),
            ilike(user.positionName, "%Director%")
          ),
        });
        recipientUsers = directors.length > 0 ? directors : [];
      }
    } 
    // CASE 3: No specific division chosen -> Find Director of the department
    else {
      const directors = await db.query.user.findMany({
        where: and(
          eq(user.isActive, true),
          eq(user.departmentId, targetDept.id),
          ilike(user.positionName, "%Director%")
        ),
      });
      recipientUsers = directors.length > 0 ? directors : [];
    }

    // If still no recipients found, fallback to any active staff in target department
    if (recipientUsers.length === 0 && targetDept?.id) {
      recipientUsers = await db.query.user.findMany({
        where: and(eq(user.isActive, true), eq(user.departmentId, targetDept.id)),
        limit: 3,
      });
    }

    if (recipientUsers.length === 0) {
      console.warn(`[sendOrderCreatedNotification] Tidak ada penerima ditemukan untuk dept ${targetDept?.name}`);
      return;
    }

    const recipientEmails = recipientUsers.map(u => u.email).filter(Boolean);

    // Support multiple supervisors (CC)
    const supervisorList = Array.isArray(supervisors) && supervisors.length > 0
      ? supervisors
      : (supervisor ? [supervisor] : []);

    const supervisorEmails = supervisorList.map(s => s.email).filter(Boolean);
    const supervisorNames = supervisorList.map(s => `${s.name} (${s.positionName || "Pimpinan"})`).join(", ");

    const targetLabel = targetDiv?.name 
      ? `Divisi ${targetDiv.name} (${targetDept.name})` 
      : `Departemen ${targetDept.name}`;

    const tableRows = [
      ["Kode Tiket", `<span style="font-family: monospace; font-weight: 800; color: #059669;">${order.ticketCode}</span>`],
      ["Judul Kebutuhan", `<strong>${order.title}</strong>`],
      ["Jenis Tugas", `<span style="display:inline-block; padding: 2px 8px; background: #ecfdf5; color: #047857; border-radius: 6px; font-weight: 700; font-size: 12px;">${order.taskType}</span>`],
      ["Departemen Tujuan", targetLabel],
      ["Pemohon", `${requester?.name || "Staf"} (${order.fromDepartment?.name || "Organisasi"}${order.fromDivision ? ` • Divisi ${order.fromDivision.name}` : ""})`],
      ["No. WA Pemohon", order.requesterPhone ? `<a href="https://wa.me/${order.requesterPhone.replace(/^0/, '62').replace(/[^0-9]/g, '')}" style="color: #10b981; font-weight: 700; text-decoration: none;">${order.requesterPhone} (Chat WA)</a>` : "-"],
      ["Target Deadline", new Date(order.deadline).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })],
      ["Detail Brief", `<div style="white-space: pre-wrap; color: #334155; line-height: 1.5;">${order.detailNote}</div>`],
    ];

    if (order.referenceUrl) {
      tableRows.push(["Link Acuan / Bahan", `<a href="${order.referenceUrl}" target="_blank" style="color: #2563eb; text-decoration: underline;">Buka Link Referensi</a>`]);
    }

    if (supervisorList.length > 0) {
      tableRows.push([
        "Tembusan Pemantauan", 
        supervisorList.map(s => `<strong>${s.name}</strong> (${s.positionName || "Pimpinan"})`).join("<br/>")
      ]);
    }

    for (const recipient of recipientUsers) {
      const ccList = supervisorEmails.filter(e => e && e.toLowerCase() !== recipient.email?.toLowerCase());

      const html = emailTemplate({
        title: `Pengajuan Tugas Baru: ${order.ticketCode}`,
        badge: "Tugas Masuk • Menunggu Penugasan PIC",
        greeting: `Halo ${recipient.name} (${recipient.positionName || "Pimpinan"}),`,
        paragraphs: [
          `Departemen Anda (<strong>${targetLabel}</strong>) menerima permohonan pengerjaan tugas baru dari <strong>${requester?.name}</strong>.`,
          `Mohon untuk meninjau detail brief dan menunjuk staf pelaksana (PIC) yang bertugas mengeksekusi order ini melalui tombol di bawah:`
        ],
        tableRows,
        ctaText: "Buka Order & Tunjuk Staf PIC",
        ctaUrl: portalUrl,
        note: supervisorList.length > 0 
          ? `Catatan: Email ini juga ditembuskan kepada ${supervisorNames} untuk fungsi pemantauan & pengawasan.` 
          : null
      });

      await sendEmail({
        to: recipient.email,
        cc: ccList.length > 0 ? ccList : undefined,
        subject: `[Tugas Baru ${order.ticketCode}] ${order.title} - ${targetLabel}`,
        html,
        text: `Tugas baru diajukan untuk ${targetLabel}: ${order.title}. Kode Tiket: ${order.ticketCode}. Buka portal: ${portalUrl}`
      });
    }

    console.log(`[sendOrderCreatedNotification] Sent to ${recipientEmails.join(", ")} (CC: ${supervisorEmails.join(", ") || "none"})`);
  } catch (error) {
    console.error("[sendOrderCreatedNotification] Error sending email:", error);
  }
}

/**
 * 2. NOTIFIKASI PENUNJUKAN PIC PELAKSANA
 * - Staf yang ditunjuk mendapat email penugasan.
 * - KECUALI jika dikerjakan oleh Manager / pimpinan sendiri (tidak perlu kirim ke diri sendiri).
 * - Pemohon juga mendapat email pemberitahuan bahwa tugas mulai dikerjakan oleh PIC tersebut.
 */
export async function sendPicAssignedNotification({ order, assignedStaff, assignedBy, note }) {
  try {
    const portalUrl = `${getBaseUrl()}/officer/orders`;
    const isSelfAssigned = assignedStaff.id === assignedBy.id;

    const tableRows = [
      ["Kode Tiket", `<span style="font-family: monospace; font-weight: 800; color: #059669;">${order.ticketCode}</span>`],
      ["Judul Tugas", `<strong>${order.title}</strong>`],
      ["Jenis Tugas", order.taskType],
      ["Target Deadline", new Date(order.deadline).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })],
      ["Pemohon", `${order.requester?.name || "Pemohon"} (${order.fromDepartment?.name || ""})`],
      ["Kontak Pemohon", order.requesterPhone ? `<a href="https://wa.me/${order.requesterPhone.replace(/^0/, '62').replace(/[^0-9]/g, '')}" style="color: #10b981; font-weight: 700;">${order.requesterPhone} (WhatsApp)</a>` : "-"],
      ["Instruksi Pimpinan", note ? `<em>"${note}"</em>` : `Ditugaskan oleh ${assignedBy.name} (${assignedBy.positionName || "Pimpinan"})`],
    ];

    if (order.referenceUrl) {
      tableRows.push(["Link Bahan / Acuan", `<a href="${order.referenceUrl}" target="_blank" style="color: #2563eb;">Buka Tautan Acuan</a>`]);
    }

    // A. Email to Assigned Staff (ONLY if not self-assigned!)
    if (!isSelfAssigned && assignedStaff?.email) {
      const htmlStaff = emailTemplate({
        title: `Penugasan Tugas: ${order.ticketCode}`,
        badge: "Penugasan PIC Pelaksana",
        greeting: `Halo ${assignedStaff.name},`,
        paragraphs: [
          `Anda telah ditunjuk oleh <strong>${assignedBy.name}</strong> (${assignedBy.positionName || "Pimpinan"}) sebagai <strong>PIC Pelaksana</strong> untuk mengerjakan tugas berikut:`,
          `Silakan segera koordinasikan kebutuhan dengan pemohon dan update progres pengerjaan di portal secara berkala.`
        ],
        tableRows,
        ctaText: "Buka Order & Update Progres",
        ctaUrl: portalUrl,
        note: "Pengerjaan tepat waktu mencerminkan profesionalitas dan dedikasi kita dalam organisasi."
      });

      await sendEmail({
        to: assignedStaff.email,
        subject: `[Penugasan PIC ${order.ticketCode}] ${order.title}`,
        html: htmlStaff,
        text: `Anda ditunjuk sebagai PIC untuk order ${order.ticketCode}: ${order.title}. Segera buka portal: ${portalUrl}`
      });
      console.log(`[sendPicAssignedNotification] Sent assignment email to staff: ${assignedStaff.email}`);
    } else if (isSelfAssigned) {
      console.log(`[sendPicAssignedNotification] Self-assigned by ${assignedBy.name}. Skipping email to self as requested.`);
    }

    // B. Email to Requester informing them who is working on it
    if (order.requester?.email) {
      const htmlRequester = emailTemplate({
        title: `PIC Pelaksana Ditetapkan: ${order.ticketCode}`,
        badge: "Status Update: Dalam Pengerjaan",
        greeting: `Halo ${order.requester.name},`,
        paragraphs: [
          `Permohonan tugas Anda dengan kode <strong>${order.ticketCode}</strong> telah ditindaklanjuti.`,
          `Departemen pelaksana telah menunjuk <strong>${assignedStaff.name}</strong> (${assignedStaff.positionName || "Staf Pelaksana"}) sebagai PIC pengerjaan.`
        ],
        tableRows: [
          ["Kode Tiket", order.ticketCode],
          ["Judul Tugas", order.title],
          ["PIC Pelaksana", `<strong>${assignedStaff.name}</strong> (${assignedStaff.positionName || "Staf Pelaksana"})`],
          ["No. WA PIC Pelaksana", order.creativePicPhone ? `<a href="https://wa.me/${order.creativePicPhone.replace(/^0/, '62').replace(/[^0-9]/g, '')}" style="color: #10b981; font-weight: 700;">${order.creativePicPhone} (WhatsApp)</a>` : "Tersedia di portal"],
          ["Status", `<span style="color: #2563eb; font-weight: 800;">DALAM PENGERJAAN (IN PROGRESS)</span>`],
        ],
        ctaText: "Pantau Status di Portal",
        ctaUrl: portalUrl,
      });

      await sendEmail({
        to: order.requester.email,
        subject: `[PIC Ditetapkan ${order.ticketCode}] Tugas Sedang Dikerjakan oleh ${assignedStaff.name}`,
        html: htmlRequester,
        text: `PIC Pelaksana untuk ${order.ticketCode} telah ditunjuk: ${assignedStaff.name}. Buka portal: ${portalUrl}`
      });
      console.log(`[sendPicAssignedNotification] Sent update email to requester: ${order.requester.email}`);
    }
  } catch (error) {
    console.error("[sendPicAssignedNotification] Error:", error);
  }
}

/**
 * 3. NOTIFIKASI STATUS BERUBAH DARI PENGERJA (Kirim Email ke Pemohon)
 * - Ketika staf pelaksana update progres atau mengajukan hasil untuk review / ACC.
 */
export async function sendProgressUpdatedNotification({ order, progressPercent, resultUrl, creativeNote, submitForReview }) {
  try {
    const portalUrl = `${getBaseUrl()}/officer/orders`;
    const requester = order.requester;
    if (!requester?.email) return;

    const picName = order.creativePic?.name || "Tim Pelaksana";

    if (submitForReview) {
      // Draft submitted for Review & ACC
      const html = emailTemplate({
        title: `Hasil Pengerjaan Siap Ditinjau: ${order.ticketCode}`,
        badge: "Tahap Review & Persetujuan (ACC)",
        greeting: `Halo ${requester.name},`,
        paragraphs: [
          `Kabar baik! PIC Pelaksana (<strong>${picName}</strong>) telah menyelesaikan draft tugas dan mengajukannya untuk ditinjau oleh Anda.`,
          `Silakan periksa hasil pengerjaan di bawah dan berikan persetujuan (ACC) atau catatan revisi bila diperlukan:`
        ],
        tableRows: [
          ["Kode Tiket", order.ticketCode],
          ["Judul Tugas", order.title],
          ["PIC Pelaksana", picName],
          ["Link Hasil", resultUrl ? `<a href="${resultUrl}" target="_blank" style="color: #2563eb; font-weight: 700; text-decoration: underline;">Buka Draft Hasil Pengerjaan &rarr;</a>` : "-"],
          ["Catatan PIC", creativeNote ? `<em>"${creativeNote}"</em>` : "-"],
          ["Status Saat Ini", `<span style="color: #9333ea; font-weight: 800;">MENUNGGU REVIEW & ACC</span>`],
        ],
        ctaText: "Review & Berikan Persetujuan (ACC)",
        ctaUrl: portalUrl,
        note: "Mohon segera lakukan peninjauan agar alur publikasi / penggunaan dapat berjalan sesuai timeline."
      });

      await sendEmail({
        to: requester.email,
        subject: `[Siap Ditinjau ${order.ticketCode}] Hasil Pengerjaan: ${order.title}`,
        html,
        text: `Hasil pengerjaan order ${order.ticketCode} telah diajukan untuk review oleh ${picName}. Tinjau di portal: ${portalUrl}`
      });
      console.log(`[sendProgressUpdatedNotification] Sent review notification to ${requester.email}`);
    } else {
      // General progress update
      const html = emailTemplate({
        title: `Update Progres Pengerjaan (${progressPercent}%): ${order.ticketCode}`,
        badge: "Update Progres Tugas",
        greeting: `Halo ${requester.name},`,
        paragraphs: [
          `PIC Pelaksana (<strong>${picName}</strong>) telah memperbarui progres pengerjaan tugas Anda menjadi <strong>${progressPercent}%</strong>.`
        ],
        tableRows: [
          ["Kode Tiket", order.ticketCode],
          ["Judul Tugas", order.title],
          ["Progres", `<strong style="color: #2563eb; font-size: 15px;">${progressPercent}% Selesai</strong>`],
          ["Catatan PIC", creativeNote ? `<em>"${creativeNote}"</em>` : "Sedang dalam proses pengerjaan sesuai instruksi."],
        ],
        ctaText: "Lihat Detail di Portal",
        ctaUrl: portalUrl,
      });

      await sendEmail({
        to: requester.email,
        subject: `[Progres ${progressPercent}% ${order.ticketCode}] ${order.title}`,
        html,
        text: `Update progres pengerjaan order ${order.ticketCode} menjadi ${progressPercent}%. Cek di portal: ${portalUrl}`
      });
    }
  } catch (error) {
    console.error("[sendProgressUpdatedNotification] Error:", error);
  }
}

/**
 * 4. NOTIFIKASI REVIEW DARI PEMOHON (ACC atau Perlu Revisi)
 * - Jika ACC: Email ke PIC pelaksana bahwa tugasnya telah disetujui.
 * - Jika Revisi: Email ke PIC pelaksana berisi instruksi revisi yang harus diperbaiki.
 */
export async function sendAccReviewNotification({ order, isApproved, revisionNote, satisfactionRating, feedbackNote }) {
  try {
    const portalUrl = `${getBaseUrl()}/officer/orders`;
    const pic = order.creativePic;
    if (!pic?.email) return;

    if (isApproved) {
      const html = emailTemplate({
        title: `Hasil Disetujui (ACC): ${order.ticketCode}`,
        badge: "Persetujuan Diterima",
        greeting: `Halo ${pic.name},`,
        paragraphs: [
          `Selamat! Hasil pengerjaan Anda untuk order <strong>${order.ticketCode}</strong> telah <strong>disetujui (ACC)</strong> oleh pemohon (${order.requester?.name}).`,
          `Terima kasih atas kerja keras dan kontribusi terbaik Anda untuk organisasi SRE!`
        ],
        tableRows: [
          ["Kode Tiket", order.ticketCode],
          ["Judul Tugas", order.title],
          ["Status", `<span style="color: #059669; font-weight: 800;">SELESAI (DI-ACC)</span>`],
          ["Kepuasan Pemohon", satisfactionRating ? `★ ${satisfactionRating}/5 Bintang` : "-"],
          ["Apresiasi / Feedback", feedbackNote ? `<em>"${feedbackNote}"</em>` : "Hasil pengerjaan sesuai dengan ekspektasi brief."],
        ],
        ctaText: "Buka Detail Tiket",
        ctaUrl: portalUrl,
      });

      await sendEmail({
        to: pic.email,
        subject: `[ACC Selesai ${order.ticketCode}] Hasil Tugas Telah Disetujui!`,
        html,
        text: `Hasil tugas ${order.ticketCode} telah di-ACC oleh pemohon. Cek di portal: ${portalUrl}`
      });
      console.log(`[sendAccReviewNotification] Sent ACC approval to ${pic.email}`);
    } else {
      const html = emailTemplate({
        title: `Catatan Revisi: ${order.ticketCode}`,
        badge: "Perlu Revisi (Revision Requested)",
        greeting: `Halo ${pic.name},`,
        paragraphs: [
          `Pemohon (${order.requester?.name}) telah meninjau draft tugas dan meminta adanya sedikit perbaikan / revisi.`,
          `Mohon perhatikan catatan perbaikan berikut dan segera perbarui draft pengerjaan:`
        ],
        tableRows: [
          ["Kode Tiket", order.ticketCode],
          ["Judul Tugas", order.title],
          ["Catatan Revisi", `<div style="padding: 10px; background-color: #fff1f2; border-left: 4px solid #f43f5e; color: #9f1239; font-weight: 600;">${revisionNote}</div>`],
          ["Status", `<span style="color: #e11d48; font-weight: 800;">PERLU REVISI</span>`],
        ],
        ctaText: "Buka Detail Revisi di Portal",
        ctaUrl: portalUrl,
        note: "Jika ada poin yang kurang jelas, silakan hubungi langsung pemohon melalui nomor WhatsApp yang tertera pada tiket."
      });

      await sendEmail({
        to: pic.email,
        subject: `[Perlu Revisi ${order.ticketCode}] Catatan Revisi dari Pemohon: ${order.title}`,
        html,
        text: `Order ${order.ticketCode} membutuhkan revisi: "${revisionNote}". Buka portal: ${portalUrl}`
      });
      console.log(`[sendAccReviewNotification] Sent revision note to ${pic.email}`);
    }
  } catch (error) {
    console.error("[sendAccReviewNotification] Error:", error);
  }
}

