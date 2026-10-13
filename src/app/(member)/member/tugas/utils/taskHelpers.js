import { formatJakartaDisplay } from "@/lib/dateUtils";

// ─── HTML Stripper Helper ───────────────────────────────────────────────────
export function stripHtml(html) {
  if (!html) return "";
  return html.replace(/<[^>]*>?/gm, "").trim();
}

export function parseBool(val, defaultVal = true) {
  if (val === undefined || val === null) return defaultVal;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    if (s === "false" || s === "0" || s === "off" || s === "no") return false;
    if (s === "true" || s === "1" || s === "on" || s === "yes") return true;
  }
  if (typeof val === "number") return val !== 0;
  return Boolean(val);
}

// ─── Quest Prerequisite Lock Helper ──────────────────────────────────────────
export function isTaskLocked(task, submissions = []) {
  if (!task || !task.prerequisiteTaskId) return false;
  const prereqSub = submissions.find((s) => s.taskId === task.prerequisiteTaskId);
  return !prereqSub || prereqSub.status !== "APPROVED";
}

// ─── Status Config ──────────────────────────────────────────────────────────
export const STATUS_CONFIG = {
  NOT_STARTED: {
    badge: "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-white/50 border-slate-200 dark:border-white/10",
    border: "hover:border-slate-300 dark:hover:border-white/20",
    glow: "hover:shadow-[0_4px_20px_rgba(0,0,0,0.06)]",
    dot: "bg-slate-300 dark:bg-white/20",
  },
  PENDING: {
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
    border: "hover:border-amber-500/40",
    glow: "hover:shadow-[0_4px_20px_rgba(245,158,11,0.12)]",
    dot: "bg-amber-400 animate-pulse",
  },
  APPROVED: {
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    border: "hover:border-emerald-500/40",
    glow: "hover:shadow-[0_4px_20px_rgba(16,185,129,0.12)]",
    dot: "bg-emerald-400",
  },
  REJECTED: {
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
    border: "hover:border-rose-500/40",
    glow: "hover:shadow-[0_4px_20px_rgba(244,63,94,0.12)]",
    dot: "bg-rose-400",
  },
  LOCKED: {
    badge: "bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/40 border-slate-200 dark:border-white/10",
    border: "border-slate-200/90 dark:border-white/10",
    glow: "",
    dot: "bg-slate-300 dark:bg-white/20",
  },
};

export function getStatusLabel(status, t) {
  switch (status) {
    case "NOT_STARTED":
      return t("member_tasks.status_not_started") || "Belum Selesai";
    case "PENDING":
      return t("member_tasks.status_pending") || "Menunggu Review";
    case "APPROVED":
      return t("member_tasks.status_approved") || "Quest Selesai";
    case "REJECTED":
      return t("member_tasks.status_rejected") || "Perlu Revisi";
    default:
      return status;
  }
}

// ─── Quest Classification Helper ────────────────────────────────────────────
export function getQuestType(task) {
  if (!task) return "SIDE";
  if (task.category) {
    const cat = String(task.category).toUpperCase();
    if (cat === "MAIN" || cat === "SIDE") return cat;
  }
  const title = (task.title || "").toLowerCase();
  const combinedDesc = ((task.introduction || "") + " " + (task.instructions || "") + " " + (task.submissionGuidelines || "")).toLowerCase();

  if (
    title.includes("[main]") ||
    title.includes("main quest") ||
    title.includes("utama") ||
    combinedDesc.includes("main quest") ||
    combinedDesc.includes("misi utama")
  ) {
    return "MAIN";
  }

  if (
    title.includes("[side]") ||
    title.includes("side quest") ||
    title.includes("sampingan") ||
    title.includes("opsional") ||
    combinedDesc.includes("side quest")
  ) {
    return "SIDE";
  }

  // Tasks with higher XP or formal form templates are classified as Main Quests
  if ((task.rewardXp && task.rewardXp >= 50) || task.formTemplateId || task.submissionType === "BOTH") {
    return "MAIN";
  }

  return "SIDE";
}

// ─── Deadline Helper ────────────────────────────────────────────────────────
export function getDeadlineInfo(deadlineStr, t, language) {
  if (!deadlineStr) return { isOverdue: false, text: t("member_tasks.no_deadline") || "Tanpa Deadline", isSoon: false, isUrgent: false };

  const now = new Date();
  const deadline = new Date(deadlineStr);
  const diffMs = deadline - now;

  if (diffMs < 0) {
    const overdueDays = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
    const text = overdueDays === 0
      ? (t("member_tasks.overdue_today") || "Lewat deadline (Hari ini)")
      : (t("member_tasks.overdue_days", { count: overdueDays }) || `Lewat ${overdueDays} hari`);
    return { isOverdue: true, text, isSoon: false, isUrgent: false };
  }

  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffHours === 0) {
    const mins = Math.max(1, diffMinutes);
    const text = t("member_tasks.due_minutes", { count: mins }) || (language === "en" ? `Due in ${mins} minutes` : `Tenggat ${mins} menit lagi`);
    return { isOverdue: false, text, isSoon: true, isUrgent: true };
  } else if (diffDays === 0) {
    const text = t("member_tasks.due_hours", { count: diffHours }) || (language === "en" ? `Due in ${diffHours} hours` : `Tenggat ${diffHours} jam lagi`);
    return { isOverdue: false, text, isSoon: true, isUrgent: true };
  } else if (diffDays <= 3) {
    const text = t("member_tasks.due_days", { count: diffDays }) || (language === "en" ? `Due in ${diffDays} days` : `Tenggat ${diffDays} hari lagi`);
    return { isOverdue: false, text, isSoon: true, isUrgent: false };
  } else {
    const formatted = formatJakartaDisplay(deadline, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }, language === "en" ? "en-US" : "id-ID");
    return { isOverdue: false, text: t("member_tasks.due_date", { days: diffDays, formatted }) || `${diffDays} hari lagi (${formatted})`, isSoon: false, isUrgent: false };
  }
}

export function getStatus(taskId, submissions = []) {
  const sub = submissions.find((s) => s.taskId === taskId);
  if (!sub) return "NOT_STARTED";
  if (sub.status === "APPROVED") return "APPROVED";
  if (sub.status === "REJECTED") return "REJECTED";
  return "PENDING";
}
