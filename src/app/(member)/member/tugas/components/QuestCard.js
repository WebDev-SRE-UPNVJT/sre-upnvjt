"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Crown, Swords, Zap, Clock, ChevronRight, Sparkles,
  Gamepad2, FileText, Lock,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { formatJakartaDisplay } from "@/lib/dateUtils";
import {
  stripHtml,
  parseBool,
  getQuestType,
  getDeadlineInfo,
  getStatus,
  getStatusLabel,
  STATUS_CONFIG,
} from "../utils/taskHelpers";

export default function QuestCard({ task, submission, onOpen, index, isLocked = false }) {
  const { t, language } = useLanguage();
  const status = getStatus(task.id, submission ? [submission] : []);
  const cfg = isLocked ? STATUS_CONFIG.LOCKED : STATUS_CONFIG[status];
  const dlInfo = getDeadlineInfo(task.deadline, t, language);
  const isLateBlocked = task.allowLateSubmission === false && dlInfo.isOverdue && status !== "APPROVED";
  const statusLabel = isLocked
    ? (language === "en" ? "Locked" : "Terkunci")
    : isLateBlocked
    ? (language === "en" ? "Closed (Overdue)" : "Ditutup (Lewat DL)")
    : getStatusLabel(status, t);
  const questType = getQuestType(task);
  const isMain = questType === "MAIN";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={`group relative bg-white dark:bg-[#08120e] border rounded-2xl p-4 sm:p-5 transition-all duration-300 cursor-pointer hover:-translate-y-1 overflow-hidden w-full max-w-full min-w-0 flex flex-col justify-between h-full ${
        isLocked
          ? "border-slate-200/90 dark:border-white/10 opacity-90 hover:border-slate-300 dark:hover:border-white/20 shadow-sm"
          : isMain
          ? "border-amber-500/25 dark:border-amber-500/20 hover:border-amber-400/50 shadow-[0_4px_20px_rgba(245,158,11,0.04)] hover:shadow-[0_8px_30px_rgba(245,158,11,0.12)]"
          : "border-slate-200/80 dark:border-white/10 hover:border-emerald-500/40 hover:shadow-[0_8px_30px_rgba(16,185,129,0.08)]"
      }`}
      onClick={() => onOpen(task)}
    >
      {/* Subtle Ambient Glow */}
      <div
        className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none ${
          isLocked
            ? "bg-gradient-to-br from-slate-500/[0.02] via-transparent to-transparent"
            : isMain
            ? "bg-gradient-to-br from-amber-500/[0.05] via-transparent to-transparent"
            : "bg-gradient-to-br from-emerald-500/[0.04] via-transparent to-transparent"
        }`}
      />

      {/* Top Status Dot Indicator */}
      <div className={`absolute top-3.5 sm:top-4 right-3.5 sm:right-4 w-2 h-2 rounded-full ${cfg.dot}`} />

      <div className="flex items-start gap-3 sm:gap-4 relative z-10 w-full min-w-0 flex-1">
        {/* Quest Icon Badge */}
        <div
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform duration-300 border shadow-sm ${
            isLocked
              ? "bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-400 dark:text-white/40 group-hover:scale-105"
              : isMain
              ? "bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-300 group-hover:scale-105"
              : "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400 group-hover:scale-105"
          }`}
        >
          {isLocked ? (
            <Lock className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
          ) : isMain ? (
            <Crown className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
          ) : (
            <Swords className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between h-full">
          <div>
            {/* Quest Category, Mandatory Tag & XP Bounty Row */}
            <div className="flex items-center justify-between gap-1.5 mb-2 w-full flex-wrap min-w-0 pr-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Category Badge */}
                <span
                  className={`inline-flex items-center gap-1 text-[8px] sm:text-[9px] font-black uppercase tracking-wider px-2 sm:px-2.5 py-0.5 rounded-md border ${
                    isMain
                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                  }`}
                >
                  {isMain ? (
                    <Crown className="w-2.5 h-2.5 fill-current" />
                  ) : (
                    <Sparkles className="w-2.5 h-2.5" />
                  )}
                  {isMain
                    ? (t("member_tasks.main_quest_badge") || "Main Quest")
                    : (t("member_tasks.side_quest_badge") || "Side Quest")}
                </span>

                {/* TTS Badge */}
                {(task.submissionType === "TTS" || task.ttsCrosswordId) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 text-[8px] sm:text-[9px] font-bold">
                    <Gamepad2 className="w-2.5 h-2.5" />
                    <span>TTS</span>
                  </span>
                )}

                {/* Form Badge */}
                {(task.submissionType === "FORM" || task.formTemplateId) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 text-[8px] sm:text-[9px] font-bold">
                    <FileText className="w-2.5 h-2.5" />
                    <span>Form</span>
                  </span>
                )}

                {/* Requirement Tag */}
                <span
                  className={`inline-flex items-center text-[8px] sm:text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                    task.isRequired !== false
                      ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20"
                      : "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20"
                  }`}
                >
                  {task.isRequired !== false
                    ? (t("member_tasks.badge_mandatory") || "Wajib")
                    : (t("member_tasks.badge_optional") || "Opsional")}
                </span>
              </div>

              {/* XP or Manual Review Tag */}
              {task.rewardXp > 0 ? (
                <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-black px-2 sm:px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 font-mono shrink-0">
                  <Zap className="w-3 h-3 fill-amber-400" />
                  <span>+{task.rewardXp} XP</span>
                  {parseBool(task.enableSpeedBonus, true) && (
                    <span className="text-[8px] sm:text-[9px] font-bold text-blue-500 ml-0.5" title={language === "en" ? "Speed bonus up to +10 XP for early submission" : "Bonus kecepatan hingga +10 XP jika submit sebelum deadline"}>
                      +Bonus
                    </span>
                  )}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[8px] sm:text-[9px] font-bold px-2 sm:px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/60 font-mono shrink-0">
                  <Clock className="w-2.5 h-2.5 text-slate-400" />
                  <span>{language === "en" ? "Manual Review" : "Penilaian Manual"}</span>
                </span>
              )}
            </div>

            {/* Title */}
            <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors line-clamp-2 leading-snug flex items-center gap-1.5">
              {isLocked && <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-white/40 shrink-0" />}
              <span>{task.title}</span>
            </h4>

            {/* Description Preview */}
            <p className="text-xs text-slate-500 dark:text-white/45 mt-1 line-clamp-2 leading-relaxed">
              {stripHtml(task.introduction) || stripHtml(task.instructions) || stripHtml(task.submissionGuidelines) || ""}
            </p>

            {/* Prerequisite Tag if locked */}
            {isLocked && task.prerequisiteTask && (
              <div className="mt-2.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 text-[10px] sm:text-[11px] font-medium text-slate-600 dark:text-white/70 flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">
                  {language === "en"
                    ? `Requires: ${task.prerequisiteTask.title}`
                    : `Perlu Selesaikan: ${task.prerequisiteTask.title}`}
                </span>
              </div>
            )}
          </div>

          {/* Bottom Metas */}
          <div className="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-slate-100 dark:border-white/5 min-w-0">
            {/* Deadline chip */}
            {status === "APPROVED" ? (
              <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold px-2 sm:px-2.5 py-1 rounded-md border transition-all truncate min-w-0 bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-white/50 border-slate-200 dark:border-white/10">
                <Clock className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {task.deadline
                    ? `${language === "en" ? "Deadline" : "Tenggat"}: ${formatJakartaDisplay(task.deadline, { day: "numeric", month: "short" }, language === "en" ? "en-US" : "id-ID")}`
                    : (t("member_tasks.no_deadline") || "Tanpa Deadline")}
                </span>
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold px-2 sm:px-2.5 py-1 rounded-md border transition-all truncate min-w-0 ${
                  dlInfo.isOverdue
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 font-black"
                    : dlInfo.isUrgent
                    ? "bg-rose-500/10 text-rose-500 border-rose-500/20 font-bold animate-pulse"
                    : dlInfo.isSoon
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 font-bold"
                    : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-white/50 border-slate-200 dark:border-white/10"
                }`}
              >
                <Clock className="w-3 h-3 shrink-0" />
                <span className="truncate">{dlInfo.text}</span>
              </span>
            )}

            {/* Status badge */}
            <span
              className={`text-[9px] sm:text-[10px] font-black px-2.5 py-1 rounded-md border uppercase tracking-wider shrink-0 flex items-center gap-1 ${
                isLocked
                  ? "bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/40 border-slate-200 dark:border-white/10"
                  : isLateBlocked
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25"
                  : cfg.badge
              }`}
            >
              {isLocked && <Lock className="w-2.5 h-2.5" />}
              {isLateBlocked && <Clock className="w-2.5 h-2.5" />}
              {statusLabel}
            </span>
          </div>
        </div>

        {/* Action Arrow */}
        <ChevronRight className="hidden lg:block w-4 h-4 text-slate-300 dark:text-white/20 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all flex-shrink-0 self-center" />
      </div>

      {/* Rejected feedback preview */}
      {status === "REJECTED" && submission?.feedback && (
        <div className="mt-3 ml-12 sm:ml-15 pl-3 sm:pl-4 border-l-2 border-rose-500/40 relative z-10">
          <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium italic line-clamp-1">
            &quot;{submission.feedback}&quot;
          </p>
        </div>
      )}
    </motion.div>
  );
}
