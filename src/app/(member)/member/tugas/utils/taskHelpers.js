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

// ─── Module Grouping Helpers (Side Quest Accordion) ─────────────────────────
export function extractModuleNumber(text) {
  if (!text) return null;
  const match = String(text).match(/\bmodul(?:e)?\s*(\d+)\b/i);
  return match ? parseInt(match[1], 10) : null;
}

export function groupQuestsByModule(tasks = [], submissions = [], language = "id") {
  const now = new Date();
  const groupMap = new Map();
  const moduleNumToKey = new Map();

  // First pass: register explicit pptModule groups so text-inferred tasks merge cleanly
  for (const tk of tasks) {
    if (tk.pptModule?.id) {
      const key = `module-${tk.pptModule.id}`;
      if (!groupMap.has(key)) {
        const modNum = extractModuleNumber(tk.pptModule.title);
        groupMap.set(key, {
          key,
          title: tk.pptModule.title,
          phaseName: tk.pptModule.phase?.name || null,
          phaseOrder: tk.pptModule.phase?.order ?? 999,
          moduleId: tk.pptModule.id,
          moduleNumber: modNum,
          isGeneral: false,
          tasks: [],
          total: 0,
          approved: 0,
          pending: 0,
          rejected: 0,
          notStarted: 0,
          closedOverdue: 0,
          hasActiveUpcoming: false,
          totalXp: 0,
          earliestDeadline: null,
        });
        if (modNum !== null && !moduleNumToKey.has(modNum)) {
          moduleNumToKey.set(modNum, key);
        }
      }
    }
  }

  // Second pass: assign every task to its module group
  for (const tk of tasks) {
    let key;
    if (tk.pptModule?.id) {
      key = `module-${tk.pptModule.id}`;
    } else {
      const combinedText = `${tk.title || ""} ${stripHtml(tk.introduction || "")} ${stripHtml(tk.instructions || "")}`;
      const inferredNum = extractModuleNumber(combinedText);
      if (inferredNum !== null) {
        if (moduleNumToKey.has(inferredNum)) {
          key = moduleNumToKey.get(inferredNum);
        } else {
          key = `inferred-module-${inferredNum}`;
          if (!groupMap.has(key)) {
            groupMap.set(key, {
              key,
              title: language === "en" ? `Module ${inferredNum}` : `Modul ${inferredNum}`,
              phaseName: null,
              phaseOrder: 999,
              moduleId: null,
              moduleNumber: inferredNum,
              isGeneral: false,
              tasks: [],
              total: 0,
              approved: 0,
              pending: 0,
              rejected: 0,
              notStarted: 0,
              closedOverdue: 0,
              hasActiveUpcoming: false,
              totalXp: 0,
              earliestDeadline: null,
            });
            moduleNumToKey.set(inferredNum, key);
          }
        }
      } else {
        key = "general";
        if (!groupMap.has(key)) {
          groupMap.set(key, {
            key,
            title: language === "en" ? "General & Other Quests" : "Quest Umum & Lainnya",
            phaseName: null,
            phaseOrder: 9999,
            moduleId: null,
            moduleNumber: null,
            isGeneral: true,
            tasks: [],
            total: 0,
            approved: 0,
            pending: 0,
            rejected: 0,
            notStarted: 0,
            closedOverdue: 0,
            hasActiveUpcoming: false,
            totalXp: 0,
            earliestDeadline: null,
          });
        }
      }
    }

    const group = groupMap.get(key);
    group.tasks.push(tk);
    group.total += 1;
    group.totalXp += tk.rewardXp || 0;

    const status = getStatus(tk.id, submissions);
    const deadlineDate = tk.deadline ? new Date(tk.deadline) : null;
    const isOverdue = deadlineDate ? deadlineDate < now : false;
    const isClosedOverdue = tk.allowLateSubmission === false && isOverdue && status !== "APPROVED";

    if (deadlineDate && (!group.earliestDeadline || deadlineDate < group.earliestDeadline)) {
      group.earliestDeadline = deadlineDate;
    }

    if (status === "APPROVED") {
      group.approved += 1;
    } else if (status === "PENDING") {
      group.pending += 1;
    } else if (status === "REJECTED") {
      group.rejected += 1;
    } else {
      group.notStarted += 1;
    }

    if (isClosedOverdue) {
      group.closedOverdue += 1;
    }

    // Upcoming active task: not yet completed, not closed, and deadline still in future (or no deadline)
    if (status !== "APPROVED" && !isClosedOverdue && !isOverdue) {
      group.hasActiveUpcoming = true;
    }
  }

  // Finalize derived flags and sort tasks inside each group
  const groups = Array.from(groupMap.values()).map((g) => {
    g.tasks.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    g.allCompleted = g.total > 0 && g.approved === g.total;
    g.allEnded = g.total > 0 && g.approved + g.closedOverdue === g.total;
    return g;
  });

  // Sort groups in curriculum order (non-general first, then phaseOrder, moduleNumber, moduleId, deadline)
  groups.sort((a, b) => {
    if (a.isGeneral !== b.isGeneral) return a.isGeneral ? 1 : -1;
    if (a.phaseOrder !== b.phaseOrder) return a.phaseOrder - b.phaseOrder;
    const numA = a.moduleNumber ?? 9999;
    const numB = b.moduleNumber ?? 9999;
    if (numA !== numB) return numA - numB;
    const idA = a.moduleId ?? 999999;
    const idB = b.moduleId ?? 999999;
    if (idA !== idB) return idA - idB;
    const dlA = a.earliestDeadline ? a.earliestDeadline.getTime() : Number.MAX_SAFE_INTEGER;
    const dlB = b.earliestDeadline ? b.earliestDeadline.getTime() : Number.MAX_SAFE_INTEGER;
    return dlA - dlB;
  });

  return groups;
}

export function computeInitialExpandedGroups(groups = []) {
  const map = {};
  if (groups.length === 0) return map;

  // If there is only 1 group, keep it expanded
  if (groups.length === 1) {
    map[groups[0].key] = true;
    return map;
  }

  // Priority 1: auto-expand groups with active upcoming quests; collapse older/completed ones
  const activeUpcomingGroups = groups.filter((g) => g.hasActiveUpcoming);
  if (activeUpcomingGroups.length > 0) {
    for (const g of groups) {
      map[g.key] = g.hasActiveUpcoming;
    }
    return map;
  }

  // Priority 2: no upcoming deadlines -> auto-expand only the latest incomplete module
  let latestOpenKey = null;
  for (let i = groups.length - 1; i >= 0; i--) {
    if (!groups[i].allCompleted) {
      latestOpenKey = groups[i].key;
      break;
    }
  }

  for (const g of groups) {
    map[g.key] = g.key === latestOpenKey;
  }
  return map;
}
