"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Layers,
  ChevronDown,
  CheckCircle2,
  Zap,
  Clock,
} from "lucide-react";
import QuestCard from "./QuestCard";

export default function SideQuestAccordionGroup({
  group,
  isOpen,
  onToggle,
  subMap,
  submissions,
  isTaskLocked,
  onOpenTask,
  language = "id",
}) {
  const isEn = language === "en";
  const progressPct = group.total > 0 ? Math.round((group.approved / group.total) * 100) : 0;
  const Icon = group.isGeneral ? Layers : BookOpen;

  // Determine concise status badge for the accordion header
  let statusBadge = null;
  if (group.allCompleted) {
    statusBadge = {
      label: isEn ? "Completed" : "Semua Selesai",
      className:
        "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
      icon: CheckCircle2,
    };
  } else if (group.hasActiveUpcoming) {
    statusBadge = {
      label: isEn ? "Active" : "Aktif",
      className:
        "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      dot: true,
    };
  } else if (group.allEnded) {
    statusBadge = {
      label: isEn ? "Ended" : "Berakhir",
      className:
        "bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/40 border-slate-200 dark:border-white/10",
    };
  } else {
    statusBadge = {
      label: isEn ? "Past Due" : "Lewat Tenggat",
      className:
        "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
      icon: Clock,
    };
  }

  return (
    <div
      className={`rounded-2xl border bg-white dark:bg-[#08120e] transition-colors duration-200 overflow-hidden ${
        isOpen
          ? "border-emerald-500/30 dark:border-emerald-500/25 shadow-[0_4px_20px_rgba(16,185,129,0.05)]"
          : "border-slate-200/80 dark:border-white/10 hover:border-emerald-500/25 dark:hover:border-white/20 shadow-sm"
      }`}
    >
      {/* ── Accordion Header ───────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => onToggle(group.key)}
        aria-expanded={isOpen}
        aria-controls={`side-quest-group-${group.key}`}
        className="w-full flex items-center justify-between gap-3 sm:gap-4 px-4 sm:px-5 py-3.5 sm:py-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/50 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
      >
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
          {/* Module Icon / Number */}
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
              group.allCompleted
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                : group.hasActiveUpcoming || isOpen
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-100 dark:bg-white/5 border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-white/40"
            }`}
          >
            {group.moduleNumber !== null ? (
              <span className="text-xs font-black font-mono tracking-tight">
                M{group.moduleNumber}
              </span>
            ) : (
              <Icon className="w-4 h-4" />
            )}
          </div>

          {/* Title & Metadata */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              {group.phaseName && (
                <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/45 border border-slate-200/80 dark:border-white/10">
                  {group.phaseName}
                </span>
              )}
              <h3 className="text-sm sm:text-[15px] font-black text-slate-900 dark:text-white truncate">
                {group.title}
              </h3>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 mt-1 flex-wrap text-[11px] font-semibold text-slate-500 dark:text-white/45">
              <span>
                {group.approved}/{group.total}{" "}
                {isEn ? "completed" : "selesai"}
              </span>

              {group.pending > 0 && (
                <>
                  <span className="text-slate-300 dark:text-white/15">•</span>
                  <span className="text-amber-600 dark:text-amber-400 font-bold">
                    {group.pending} {isEn ? "in review" : "menunggu review"}
                  </span>
                </>
              )}

              {group.rejected > 0 && (
                <>
                  <span className="text-slate-300 dark:text-white/15">•</span>
                  <span className="text-rose-600 dark:text-rose-400 font-bold">
                    {group.rejected} {isEn ? "needs revision" : "perlu revisi"}
                  </span>
                </>
              )}

              {group.totalXp > 0 && (
                <>
                  <span className="text-slate-300 dark:text-white/15">•</span>
                  <span className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-600 dark:text-amber-400">
                    <Zap className="w-3 h-3 fill-current" />+{group.totalXp} XP
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Status Chip + Mini Progress Bar + Chevron */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {statusBadge && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border ${statusBadge.className}`}
            >
              {statusBadge.dot && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              )}
              {statusBadge.icon && <statusBadge.icon className="w-3 h-3" />}
              {statusBadge.label}
            </span>
          )}

          {/* Compact Progress Bar */}
          <div
            className="hidden md:flex items-center gap-2 w-24"
            aria-label={`${progressPct}%`}
          >
            <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-[10px] font-mono font-bold text-slate-400 dark:text-white/40 w-7 text-right">
              {progressPct}%
            </span>
          </div>

          <span
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
              isOpen
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-50 dark:bg-white/5 border-slate-200/70 dark:border-white/10 text-slate-400 dark:text-white/40"
            }`}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                isOpen ? "rotate-180" : "rotate-0"
              }`}
            />
          </span>
        </div>
      </button>

      {/* ── Collapsible Body ───────────────────────────────────────── */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={`side-quest-group-${group.key}`}
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-100 dark:border-white/5 bg-slate-50/60 dark:bg-white/[0.015] p-3.5 sm:p-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
                {group.tasks.map((tk, idx) => (
                  <QuestCard
                    key={tk.id}
                    task={tk}
                    submission={subMap[tk.id]}
                    isLocked={isTaskLocked(tk, submissions)}
                    onOpen={onOpenTask}
                    index={idx}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
