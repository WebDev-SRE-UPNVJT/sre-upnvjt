"use server";

import { db } from "@/lib/db";
import { 
  staffTaskOrder, 
  staffTaskOrderLog, 
  user, 
  department, 
  division 
} from "@/db/schema";
import { eq, desc, asc, and, or, sql, ilike, inArray } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { revalidatePath } from "next/cache";
import {
  sendOrderCreatedNotification,
  sendPicAssignedNotification,
  sendProgressUpdatedNotification,
  sendAccReviewNotification,
} from "@/lib/taskOrderEmail";

/**
 * Generate a unique ticket code e.g. WO-2026-0042
 */
async function generateTicketCode() {
  const year = new Date().getFullYear();
  const countResult = await db.select({ count: sql`count(*)` }).from(staffTaskOrder);
  const total = Number(countResult[0]?.count || 0) + 1;
  const pad = String(total).padStart(4, "0");
  return `WO-${year}-${pad}`;
}

/**
 * Helper to batch attach multiple supervisors to orders
 */
async function attachSupervisorsToOrders(orders) {
  if (!orders || orders.length === 0) return orders;

  const allSupervisorIds = new Set();
  orders.forEach(o => {
    if (Array.isArray(o.supervisorIds)) {
      o.supervisorIds.forEach(id => id && allSupervisorIds.add(Number(id)));
    }
    if (o.supervisorId) {
      allSupervisorIds.add(Number(o.supervisorId));
    }
  });

  if (allSupervisorIds.size === 0) {
    return orders.map(o => ({
      ...o,
      supervisors: o.supervisor ? [o.supervisor] : []
    }));
  }

  const supervisorList = await db.query.user.findMany({
    where: inArray(user.id, Array.from(allSupervisorIds)),
    columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
  });

  const supervisorMap = new Map();
  supervisorList.forEach(s => supervisorMap.set(s.id, s));

  return orders.map(o => {
    let orderSupervisors = [];
    if (Array.isArray(o.supervisorIds) && o.supervisorIds.length > 0) {
      orderSupervisors = o.supervisorIds
        .map(id => supervisorMap.get(Number(id)))
        .filter(Boolean);
    } else if (o.supervisor) {
      orderSupervisors = [o.supervisor];
    } else if (o.supervisorId && supervisorMap.has(Number(o.supervisorId))) {
      orderSupervisors = [supervisorMap.get(Number(o.supervisorId))];
    }

    return {
      ...o,
      supervisors: orderSupervisors
    };
  });
}

/**
 * Get all task orders with full relational context
 */
export async function getTaskOrders() {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized. Silakan login kembali." };
    }

    const currentUserId = parseInt(session.user.id, 10);
    const dbUser = await db.query.user.findFirst({
      where: eq(user.id, currentUserId),
      with: {
        department: true,
        division: true,
        role: true,
      }
    });

    const userDeptId = dbUser?.departmentId ? parseInt(dbUser.departmentId, 10) : (session.user.departmentId ? parseInt(session.user.departmentId, 10) : null);
    const userDivId = dbUser?.divisionId ? parseInt(dbUser.divisionId, 10) : (session.user.divisionId ? parseInt(session.user.divisionId, 10) : null);

    const orders = await db.query.staffTaskOrder.findMany({
      with: {
        requester: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        fromDepartment: {
          columns: { id: true, name: true, code: true }
        },
        fromDivision: {
          columns: { id: true, name: true }
        },
        targetDepartment: {
          columns: { id: true, name: true, code: true }
        },
        targetDivision: {
          columns: { id: true, name: true }
        },
        creativePic: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        accBy: {
          columns: { id: true, name: true }
        },
        supervisor: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        sosmedPic: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        sosmedDivision: {
          columns: { id: true, name: true }
        },
        logs: {
          with: {
            user: { columns: { id: true, name: true } }
          },
          orderBy: [desc(staffTaskOrderLog.createdAt)]
        }
      },
      orderBy: [desc(staffTaskOrder.createdAt)]
    });

    const ordersWithSupervisors = await attachSupervisorsToOrders(orders);

    return { 
      success: true, 
      data: {
        orders: ordersWithSupervisors,
        currentUser: {
          id: currentUserId,
          name: dbUser?.name || session.user.name,
          email: dbUser?.email || session.user.email,
          departmentId: userDeptId,
          departmentCode: dbUser?.department?.code || session.user.departmentCode,
          departmentName: dbUser?.department?.name || session.user.departmentName,
          divisionId: userDivId,
          divisionName: dbUser?.division?.name || session.user.divisionName,
          positionName: dbUser?.positionName || session.user.positionName,
          roleName: dbUser?.role?.name || session.user.roleName,
        }
      }
    };
  } catch (error) {
    console.error("Error getTaskOrders:", error);
    return { success: false, error: error.message || "Gagal mengambil daftar order." };
  }
}

/**
 * Get single task order detail
 */
export async function getTaskOrderById(id) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized." };
    }

    const orderId = parseInt(id, 10);
    const order = await db.query.staffTaskOrder.findFirst({
      where: eq(staffTaskOrder.id, orderId),
      with: {
        requester: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        fromDepartment: {
          columns: { id: true, name: true, code: true }
        },
        fromDivision: {
          columns: { id: true, name: true }
        },
        targetDepartment: {
          columns: { id: true, name: true, code: true }
        },
        targetDivision: {
          columns: { id: true, name: true }
        },
        creativePic: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        accBy: {
          columns: { id: true, name: true }
        },
        supervisor: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        sosmedPic: {
          columns: { id: true, name: true, email: true, positionName: true, profilePictureUrl: true }
        },
        sosmedDivision: {
          columns: { id: true, name: true }
        },
        logs: {
          with: {
            user: { columns: { id: true, name: true } }
          },
          orderBy: [desc(staffTaskOrderLog.createdAt)]
        }
      }
    });

    if (!order) {
      return { success: false, error: "Order tidak ditemukan." };
    }

    const [orderWithSupervisors] = await attachSupervisorsToOrders([order]);
    return { success: true, data: orderWithSupervisors };
  } catch (error) {
    console.error("Error getTaskOrderById:", error);
    return { success: false, error: error.message || "Gagal mengambil detail order." };
  }
}

/**
 * Fetch departments, divisions, and active staff for form selection
 */
export async function getDepartmentsAndDivisionsForOrder() {
  try {
    const [departments, staffUsers, supervisors] = await Promise.all([
      db.query.department.findMany({
        with: {
          divisions: true,
        },
        orderBy: [asc(department.name)],
      }),
      db.query.user.findMany({
        where: eq(user.isActive, true),
        columns: {
          id: true,
          name: true,
          email: true,
          departmentId: true,
          divisionId: true,
          positionName: true,
          profilePictureUrl: true
        },
        orderBy: [asc(user.name)]
      }),
      db.query.user.findMany({
        where: and(
          eq(user.isActive, true),
          or(
            ilike(user.positionName, "%President%"),
            ilike(user.positionName, "%Secretary%"),
            ilike(user.positionName, "%Treasurer%"),
            ilike(user.positionName, "%Director%"),
          )
        ),
        columns: {
          id: true,
          name: true,
          email: true,
          positionName: true,
          departmentId: true,
        },
        orderBy: [asc(user.name)]
      })
    ]);

    return { 
      success: true, 
      data: {
        departments,
        staffUsers,
        supervisors
      } 
    };
  } catch (error) {
    console.error("Error getDepartmentsAndDivisionsForOrder:", error);
    return { success: false, error: error.message };
  }
}

/**
 * Create a new task order (Requester)
 */
export async function createTaskOrder(data) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized. Silakan login kembali." };
    }

    const requesterId = parseInt(session.user.id, 10);
    const {
      title,
      taskType,
      referenceUrl,
      deadline,
      detailNote,
      fromDepartmentId,
      fromDivisionId,
      targetDepartmentId,
      targetDivisionId,
      requesterPhone,
      supervisorId,
      supervisorIds,
      creativePicId,
    } = data;

    if (!title?.trim()) {
      return { success: false, error: "Judul order tidak boleh kosong." };
    }
    if (!taskType?.trim()) {
      return { success: false, error: "Pilih jenis tugas." };
    }
    if (!deadline) {
      return { success: false, error: "Tentukan target deadline pengerjaan." };
    }
    if (!detailNote?.trim()) {
      return { success: false, error: "Isi detail brief / instruksi pengerjaan." };
    }
    if (!targetDepartmentId) {
      return { success: false, error: "Pilih departemen tujuan." };
    }

    // Always fetch fresh requester data from DB
    const dbUser = await db.query.user.findFirst({
      where: eq(user.id, requesterId),
    });

    const finalFromDeptId = parseInt(fromDepartmentId || dbUser?.departmentId || session.user.departmentId, 10);
    const finalFromDivId = fromDivisionId 
      ? parseInt(fromDivisionId, 10) 
      : (dbUser?.divisionId ? parseInt(dbUser.divisionId, 10) : (session.user.divisionId ? parseInt(session.user.divisionId, 10) : null));

    if (!finalFromDeptId) {
      return { success: false, error: "Departemen pemohon tidak ditemukan. Silakan hubungi admin untuk melengkapi departemen akun Anda." };
    }

    const ticketCode = await generateTicketCode();
    const picId = creativePicId ? parseInt(creativePicId, 10) : null;
    const initialStatus = picId ? "IN_PROGRESS" : "PENDING_ASSIGN";

    // Handle multiple supervisors
    let parsedSupervisorIds = [];
    if (Array.isArray(supervisorIds)) {
      parsedSupervisorIds = supervisorIds.map(id => parseInt(id, 10)).filter(Boolean);
    } else if (typeof supervisorIds === "string" && supervisorIds.trim()) {
      try {
        const parsed = JSON.parse(supervisorIds);
        if (Array.isArray(parsed)) {
          parsedSupervisorIds = parsed.map(id => parseInt(id, 10)).filter(Boolean);
        }
      } catch {
        parsedSupervisorIds = supervisorIds.split(",").map(id => parseInt(id.trim(), 10)).filter(Boolean);
      }
    } else if (supervisorId) {
      parsedSupervisorIds = [parseInt(supervisorId, 10)];
    }

    const primarySupervisorId = parsedSupervisorIds[0] || (supervisorId ? parseInt(supervisorId, 10) : null);

    const [newOrder] = await db.insert(staffTaskOrder).values({
      ticketCode,
      title: title.trim(),
      taskType: taskType.trim(),
      referenceUrl: referenceUrl?.trim() || null,
      deadline: new Date(deadline),
      detailNote: detailNote.trim(),
      requesterId,
      requesterPhone: requesterPhone?.trim() || null,
      fromDepartmentId: finalFromDeptId,
      fromDivisionId: finalFromDivId,
      supervisorId: primarySupervisorId,
      supervisorIds: parsedSupervisorIds,
      targetDepartmentId: parseInt(targetDepartmentId, 10),
      targetDivisionId: targetDivisionId ? parseInt(targetDivisionId, 10) : null,
      creativePicId: picId,
      status: initialStatus,
      progressPercent: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }).returning();

    // Log the creation
    await db.insert(staffTaskOrderLog).values({
      orderId: newOrder.id,
      userId: requesterId,
      action: "CREATED",
      note: picId 
        ? `Order dibuat oleh ${session.user.name} dan ditugaskan ke PIC pelaksana.`
        : `Order diajukan oleh ${session.user.name}${requesterPhone ? ` (WA: ${requesterPhone.trim()})` : ""}. Menunggu penunjukan PIC oleh tim departemen tujuan.`,
      createdAt: new Date(),
    });

    // Fetch full order with relational context & supervisors array
    const fullOrder = await getTaskOrderById(newOrder.id);

    // Trigger initial notification email to Manager/Director & CC Supervisors
    if (fullOrder.success && fullOrder.data) {
      sendOrderCreatedNotification({
        order: fullOrder.data,
        targetDept: fullOrder.data.targetDepartment,
        targetDiv: fullOrder.data.targetDivision,
        requester: fullOrder.data.requester,
        supervisor: fullOrder.data.supervisor,
        supervisors: fullOrder.data.supervisors,
      }).catch(err => console.error("Email notification error in createTaskOrder:", err));
    }

    revalidatePath("/officer/orders");
    return { success: true, data: fullOrder.success ? fullOrder.data : newOrder };
  } catch (error) {
    console.error("Error createTaskOrder:", error);
    return { success: false, error: error.message || "Gagal membuat order baru." };
  }
}

/**
 * Assign CP / PIC Pelaksana to the task
 */
export async function assignCreativePic(orderId, picUserId, payload = "") {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized." };
    }

    const orderIdInt = parseInt(orderId, 10);
    const picIdInt = parseInt(picUserId, 10);
    const note = typeof payload === "string" ? payload : (payload?.note || "");
    const picPhone = typeof payload === "object" ? payload?.phone : null;

    const targetUser = await db.query.user.findFirst({
      where: eq(user.id, picIdInt),
      columns: { id: true, name: true, email: true, positionName: true }
    });

    if (!targetUser) {
      return { success: false, error: "Staf yang dipilih tidak ditemukan." };
    }

    const [updated] = await db.update(staffTaskOrder)
      .set({
        creativePicId: picIdInt,
        ...(picPhone !== undefined && { creativePicPhone: picPhone?.trim() || null }),
        status: "IN_PROGRESS",
        updatedAt: new Date(),
      })
      .where(eq(staffTaskOrder.id, orderIdInt))
      .returning();

    await db.insert(staffTaskOrderLog).values({
      orderId: orderIdInt,
      userId: parseInt(session.user.id, 10),
      action: "ASSIGNED_PIC",
      note: note 
        ? `${targetUser.name} ditunjuk sebagai PIC. Catatan: ${note}` 
        : `${targetUser.name} ditunjuk sebagai PIC pelaksana.${picPhone ? ` (No. WA: ${picPhone.trim()})` : ""}`,
      createdAt: new Date(),
    });

    const fullOrder = await getTaskOrderById(orderIdInt);

    // Send assignment notification (skips self if manager assigns themselves)
    if (fullOrder.success && fullOrder.data) {
      sendPicAssignedNotification({
        order: fullOrder.data,
        assignedStaff: targetUser,
        assignedBy: {
          id: parseInt(session.user.id, 10),
          name: session.user.name,
          positionName: session.user.positionName || "Pimpinan",
        },
        note: typeof payload === "string" ? payload : payload?.note,
      }).catch(err => console.error("Email error in assignCreativePic:", err));
    }

    revalidatePath("/officer/orders");
    return { success: true, data: fullOrder.success ? fullOrder.data : updated };
  } catch (error) {
    console.error("Error assignCreativePic:", error);
    return { success: false, error: error.message || "Gagal menunjuk PIC." };
  }
}

/**
 * Update Progress & Result by Medcrev / Creative PIC
 */
export async function updateCreativeProgress(orderId, data) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized." };
    }

    const orderIdInt = parseInt(orderId, 10);
    const { progressPercent, resultUrl, creativeNote, submitForReview } = data;

    const progressInt = Math.min(100, Math.max(0, parseInt(progressPercent || 0, 10)));
    const newStatus = submitForReview ? "WAITING_ACC" : (progressInt >= 100 ? "WAITING_ACC" : "IN_PROGRESS");

    const [updated] = await db.update(staffTaskOrder)
      .set({
        progressPercent: progressInt,
        ...(resultUrl !== undefined && { resultUrl: resultUrl?.trim() || null }),
        ...(creativeNote !== undefined && { creativeNote: creativeNote?.trim() || null }),
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(eq(staffTaskOrder.id, orderIdInt))
      .returning();

    const actionType = submitForReview ? "SUBMITTED_RESULT" : "PROGRESS_UPDATED";
    const logNote = submitForReview
      ? `Draft hasil pengerjaan di-submit oleh ${session.user.name} untuk ditinjau pemohon.`
      : `Progres diperbarui menjadi ${progressInt}%. ${creativeNote ? `Catatan: ${creativeNote}` : ""}`;

    await db.insert(staffTaskOrderLog).values({
      orderId: orderIdInt,
      userId: parseInt(session.user.id, 10),
      action: actionType,
      note: logNote,
      createdAt: new Date(),
    });

    revalidatePath("/officer/orders");
    const fullOrder = await getTaskOrderById(orderIdInt);

    // Notify requester of progress update / review submission
    if (fullOrder.success && fullOrder.data) {
      sendProgressUpdatedNotification({
        order: fullOrder.data,
        progressPercent: progressInt,
        resultUrl: resultUrl?.trim() || null,
        creativeNote: creativeNote?.trim() || null,
        submitForReview,
      }).catch(err => console.error("Email error in updateCreativeProgress:", err));
    }

    return { success: true, data: fullOrder.success ? fullOrder.data : updated };
  } catch (error) {
    console.error("Error updateCreativeProgress:", error);
    return { success: false, error: error.message || "Gagal memperbarui progres." };
  }
}

/**
 * Review & ACC by Requester (ACE)
 */
export async function reviewAccTaskOrder(orderId, data) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized." };
    }

    const orderIdInt = parseInt(orderId, 10);
    const currentUserId = parseInt(session.user.id, 10);
    const { isApproved, revisionNote, satisfactionRating, feedbackNote } = data;

    if (isApproved) {
      const rating = satisfactionRating ? Math.min(5, Math.max(1, parseInt(satisfactionRating, 10))) : null;

      const [updated] = await db.update(staffTaskOrder)
        .set({
          isAcc: true,
          accAt: new Date(),
          accById: currentUserId,
          status: "ACC_COMPLETED",
          satisfactionRating: rating,
          feedbackNote: feedbackNote?.trim() || null,
          revisionNote: null,
          updatedAt: new Date(),
        })
        .where(eq(staffTaskOrder.id, orderIdInt))
        .returning();

      await db.insert(staffTaskOrderLog).values({
        orderId: orderIdInt,
        userId: currentUserId,
        action: "APPROVED_ACC",
        note: `Hasil pengerjaan tugas telah disetujui (ACC) oleh ${session.user.name}.${rating ? ` Kepuasan: ${rating}/5 bintang.` : ""}${feedbackNote ? ` Masukan: "${feedbackNote}"` : ""}`,
        createdAt: new Date(),
      });

      revalidatePath("/officer/orders");
      const fullOrder = await getTaskOrderById(orderIdInt);

      if (fullOrder.success && fullOrder.data) {
        sendAccReviewNotification({
          order: fullOrder.data,
          isApproved: true,
          revisionNote: null,
          satisfactionRating: rating,
          feedbackNote: feedbackNote?.trim() || null,
        }).catch(err => console.error("Email error in reviewAccTaskOrder (approval):", err));
      }

      return { success: true, data: fullOrder.success ? fullOrder.data : updated };
    } else {
      // Revision request
      if (!revisionNote?.trim()) {
        return { success: false, error: "Tuliskan catatan perbaikan / revisi." };
      }

      const [updated] = await db.update(staffTaskOrder)
        .set({
          isAcc: false,
          status: "REVISION",
          revisionNote: revisionNote.trim(),
          updatedAt: new Date(),
        })
        .where(eq(staffTaskOrder.id, orderIdInt))
        .returning();

      await db.insert(staffTaskOrderLog).values({
        orderId: orderIdInt,
        userId: currentUserId,
        action: "REQUEST_REVISION",
        note: `Permintaan revisi dari ${session.user.name}: "${revisionNote.trim()}"`,
        createdAt: new Date(),
      });

      revalidatePath("/officer/orders");
      const fullOrder = await getTaskOrderById(orderIdInt);

      if (fullOrder.success && fullOrder.data) {
        sendAccReviewNotification({
          order: fullOrder.data,
          isApproved: false,
          revisionNote: revisionNote.trim(),
        }).catch(err => console.error("Email error in reviewAccTaskOrder (revision):", err));
      }

      return { success: true, data: fullOrder.success ? fullOrder.data : updated };
    }
  } catch (error) {
    console.error("Error reviewAccTaskOrder:", error);
    return { success: false, error: error.message || "Gagal memproses review." };
  }
}

/**
 * Forward Task Order to Social Media Division
 */
export async function forwardToSosmed(orderId, data) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized." };
    }

    const orderIdInt = parseInt(orderId, 10);
    const currentUserId = parseInt(session.user.id, 10);
    const { sosmedDivisionId, sosmedPicId, postingSchedule, finalCaption, note } = data;

    const [updated] = await db.update(staffTaskOrder)
      .set({
        isForwardedToSosmed: true,
        sosmedDivisionId: sosmedDivisionId ? parseInt(sosmedDivisionId, 10) : null,
        sosmedPicId: sosmedPicId ? parseInt(sosmedPicId, 10) : null,
        postingSchedule: postingSchedule ? new Date(postingSchedule) : null,
        finalCaption: finalCaption?.trim() || null,
        status: "FORWARDED_TO_SOSMED",
        updatedAt: new Date(),
      })
      .where(eq(staffTaskOrder.id, orderIdInt))
      .returning();

    await db.insert(staffTaskOrderLog).values({
      orderId: orderIdInt,
      userId: currentUserId,
      action: "FORWARDED_SOSMED",
      note: `Proyek diteruskan ke Divisi Sosial Media untuk jadwal publikasi.${postingSchedule ? ` Target tayang: ${new Date(postingSchedule).toLocaleDateString('id-ID')}` : ""}${note ? ` Pesan: ${note}` : ""}`,
      createdAt: new Date(),
    });

    revalidatePath("/officer/orders");
    const fullOrder = await getTaskOrderById(orderIdInt);

    // Notify requester of progress update / review submission
    if (fullOrder.success && fullOrder.data) {
      sendProgressUpdatedNotification({
        order: fullOrder.data,
        progressPercent: progressInt,
        resultUrl: resultUrl?.trim() || null,
        creativeNote: creativeNote?.trim() || null,
        submitForReview,
      }).catch(err => console.error("Email error in updateCreativeProgress:", err));
    }

    return { success: true, data: fullOrder.success ? fullOrder.data : updated };
  } catch (error) {
    console.error("Error forwardToSosmed:", error);
    return { success: false, error: error.message || "Gagal meneruskan ke divisi sosial media." };
  }
}

/**
 * Publish / Complete task order (Sosmed or final step)
 */
export async function publishTaskOrder(orderId, data) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized." };
    }

    const orderIdInt = parseInt(orderId, 10);
    const currentUserId = parseInt(session.user.id, 10);
    const { publishedUrl, note } = data;

    const finalUrl = publishedUrl?.trim() || "Telah Diselesaikan (Internal Organisasi)";

    const [updated] = await db.update(staffTaskOrder)
      .set({
        publishedUrl: finalUrl,
        status: "PUBLISHED",
        updatedAt: new Date(),
      })
      .where(eq(staffTaskOrder.id, orderIdInt))
      .returning();

    await db.insert(staffTaskOrderLog).values({
      orderId: orderIdInt,
      userId: currentUserId,
      action: "COMPLETED",
      note: publishedUrl?.trim()
        ? `Konten / tugas telah berhasil dipublikasikan secara live: ${publishedUrl.trim()}.${note ? ` Catatan: ${note}` : ""}`
        : `Tugas telah ditandai selesai penuh oleh ${session.user.name}.${note ? ` Catatan: ${note}` : ""}`,
      createdAt: new Date(),
    });

    revalidatePath("/officer/orders");
    const fullOrder = await getTaskOrderById(orderIdInt);

    // Notify requester of progress update / review submission
    if (fullOrder.success && fullOrder.data) {
      sendProgressUpdatedNotification({
        order: fullOrder.data,
        progressPercent: progressInt,
        resultUrl: resultUrl?.trim() || null,
        creativeNote: creativeNote?.trim() || null,
        submitForReview,
      }).catch(err => console.error("Email error in updateCreativeProgress:", err));
    }

    return { success: true, data: fullOrder.success ? fullOrder.data : updated };
  } catch (error) {
    console.error("Error publishTaskOrder:", error);
    return { success: false, error: error.message || "Gagal menyelesaikan publikasi." };
  }
}

/**
 * Delete a task order (only requester or admin)
 */
export async function deleteTaskOrder(orderId) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized." };
    }

    const orderIdInt = parseInt(orderId, 10);
    const currentUserId = parseInt(session.user.id, 10);

    const existing = await db.query.staffTaskOrder.findFirst({
      where: eq(staffTaskOrder.id, orderIdInt)
    });

    if (!existing) {
      return { success: false, error: "Order tidak ditemukan." };
    }

    // Only allow requester or admin to delete
    const isOwner = existing.requesterId === currentUserId;
    const isAdmin = session.user.roleName === "Super Admin" || session.user.roleName === "Admin";

    if (!isOwner && !isAdmin) {
      return { success: false, error: "Hanya pemohon atau admin yang berhak membatalkan/menghapus order ini." };
    }

    await db.delete(staffTaskOrder).where(eq(staffTaskOrder.id, orderIdInt));

    revalidatePath("/officer/orders");
    return { success: true };
  } catch (error) {
    console.error("Error deleteTaskOrder:", error);
    return { success: false, error: error.message || "Gagal menghapus order." };
  }
}

