/**
 * Helpers for Scheduled Publishing (PPT Modules & Tasks)
 *
 * Semantics:
 * - PPT Module:
 *   - DRAFT:     isPublished === false
 *   - SCHEDULED: isPublished === true && publishedAt > now
 *   - PUBLISHED: isPublished === true && (!publishedAt || publishedAt <= now)
 *
 * - Task:
 *   - SCHEDULED: publishedAt != null && publishedAt > now
 *   - PUBLISHED: !publishedAt || publishedAt <= now
 */

export function isPptModuleLive(mod, now = new Date()) {
  if (!mod || !mod.isPublished) return false;
  if (!mod.publishedAt) return true;
  const pubDate = mod.publishedAt instanceof Date ? mod.publishedAt : new Date(mod.publishedAt);
  if (isNaN(pubDate.getTime())) return true;
  return pubDate.getTime() <= now.getTime();
}

export function getPptPublishState(mod, now = new Date()) {
  if (!mod || !mod.isPublished) return "DRAFT";
  if (mod.publishedAt) {
    const pubDate = mod.publishedAt instanceof Date ? mod.publishedAt : new Date(mod.publishedAt);
    if (!isNaN(pubDate.getTime()) && pubDate.getTime() > now.getTime()) {
      return "SCHEDULED";
    }
  }
  return "PUBLISHED";
}

export function isTaskLive(tk, now = new Date()) {
  if (!tk) return false;
  if (!tk.publishedAt) return true;
  const pubDate = tk.publishedAt instanceof Date ? tk.publishedAt : new Date(tk.publishedAt);
  if (isNaN(pubDate.getTime())) return true;
  return pubDate.getTime() <= now.getTime();
}

export function getTaskPublishState(tk, now = new Date()) {
  if (!tk) return "PUBLISHED";
  if (tk.publishedAt) {
    const pubDate = tk.publishedAt instanceof Date ? tk.publishedAt : new Date(tk.publishedAt);
    if (!isNaN(pubDate.getTime()) && pubDate.getTime() > now.getTime()) {
      return "SCHEDULED";
    }
  }
  return "PUBLISHED";
}

/**
 * Evaluates real-time availability of a Form Template (zero-cron).
 * States: 'DRAFT' | 'SCHEDULED' | 'CLOSED' | 'FULL' | 'OPEN'
 */
export function getFormAvailability(form, submissionCount = 0, now = new Date()) {
  if (!form || !form.isPublished) {
    return {
      state: "DRAFT",
      canSubmit: false,
      reason: "Formulir ini saat ini berstatus draf atau tidak menerima tanggapan baru.",
    };
  }

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();

  if (form.openAt) {
    const openDate = form.openAt instanceof Date ? form.openAt : new Date(form.openAt);
    if (!isNaN(openDate.getTime()) && openDate.getTime() > nowMs) {
      return {
        state: "SCHEDULED",
        canSubmit: false,
        openAt: openDate,
        reason: "Formulir ini belum dibuka. Silakan kembali sesuai jadwal pembukaan.",
      };
    }
  }

  if (form.closeAt) {
    const closeDate = form.closeAt instanceof Date ? form.closeAt : new Date(form.closeAt);
    if (!isNaN(closeDate.getTime()) && closeDate.getTime() <= nowMs) {
      return {
        state: "CLOSED",
        canSubmit: false,
        closeAt: closeDate,
        reason: "Waktu pengisian formulir ini telah berakhir.",
      };
    }
  }

  const maxResp = Number(form.maxResponses);
  if (Number.isFinite(maxResp) && maxResp > 0 && Number(submissionCount) >= maxResp) {
    return {
      state: "FULL",
      canSubmit: false,
      maxResponses: maxResp,
      reason: `Kuota pengisian formulir ini telah terpenuhi (${maxResp} tanggapan).`,
    };
  }

  return {
    state: "OPEN",
    canSubmit: true,
    reason: "",
  };
}
