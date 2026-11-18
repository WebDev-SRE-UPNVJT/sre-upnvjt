"use client";

import React, { useState, useMemo, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Crown, Swords, Clock, ChevronRight, Search, Sparkles,
  Compass, ChevronsUpDown,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EmptyState } from "../components/ui/CommonUI";
import QuestCard from "./components/QuestCard";
import SideQuestAccordionGroup from "./components/SideQuestAccordionGroup";
import QuestDetailModal from "./components/QuestDetailModal";
import {
  stripHtml,
  parseBool,
  isTaskLocked,
  getQuestType,
  getStatus,
  getStatusLabel,
  STATUS_CONFIG,
  groupQuestsByModule,
  computeInitialExpandedGroups,
} from "./utils/taskHelpers";

// Re-export helpers for backward compatibility
export {
  stripHtml,
  parseBool,
  isTaskLocked,
  getQuestType,
  getStatus,
  getStatusLabel,
  STATUS_CONFIG,
};

// ─── Main Quest Client Component ────────────────────────────────────────────
export default function TugasClient({ user, initialTasks, initialSubmissions, initialTaskId }) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const [tasks] = useState(() => initialTasks ?? []);
  const [submissions, setSubm] = useState(() => initialSubmissions ?? []);
  const [activeTask, setActive] = useState(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const qTaskId = urlParams.get("taskId") || initialTaskId;
      if (qTaskId && initialTasks) {
        return initialTasks.find((t) => String(t.id) === String(qTaskId)) || null;
      }
    }
    if (initialTaskId && initialTasks) {
      return initialTasks.find((t) => String(t.id) === String(initialTaskId)) || null;
    }
    return null;
  });

  // Refresh server state when window / tab gains focus
  useEffect(() => {
    const handleFocus = () => {
      router.refresh();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [router]);

  // Quest Category Filter: "ALL" | "MAIN" | "SIDE"
  const [questCategory, setQuestCategory] = useState("ALL");

  // Status Filter: "ALL" | "NOT_STARTED" | "PENDING" | "APPROVED" | "REJECTED"
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const statusFilterTabs = [
    { key: "ALL", label: t("member_tasks.tabs.all") || "Semua Status" },
    { key: "NOT_STARTED", label: t("member_tasks.tabs.not_started") || "Belum Selesai" },
    { key: "PENDING", label: t("member_tasks.tabs.pending") || "Review" },
    { key: "APPROVED", label: t("member_tasks.tabs.completed") || "Selesai" },
    { key: "REJECTED", label: t("member_tasks.tabs.rejected") || "Revisi" },
  ];

  // Derive submissions map
  const subMap = useMemo(() => {
    return Object.fromEntries(submissions.map((s) => [s.taskId, s]));
  }, [submissions]);

  // Split tasks into Main Quest and Side Quest
  const { mainQuests, sideQuests } = useMemo(() => {
    const mains = [];
    const sides = [];
    for (const tk of tasks) {
      if (getQuestType(tk) === "MAIN") {
        mains.push(tk);
      } else {
        sides.push(tk);
      }
    }
    return { mainQuests: mains, sideQuests: sides };
  }, [tasks]);

  const filteredMainQuests = useMemo(() => {
    return mainQuests
      .filter((tk) => {
        const status = getStatus(tk.id, submissions);
        if (statusFilter !== "ALL" && status !== statusFilter) return false;
        if (search && !tk.title.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
  }, [mainQuests, statusFilter, search, submissions]);

  const filteredSideQuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sideQuests
      .filter((tk) => {
        const status = getStatus(tk.id, submissions);
        if (statusFilter !== "ALL" && status !== statusFilter) return false;
        if (q) {
          const inTitle = (tk.title || "").toLowerCase().includes(q);
          const inModule = (tk.pptModule?.title || "").toLowerCase().includes(q);
          if (!inTitle && !inModule) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
  }, [sideQuests, statusFilter, search, submissions]);

  // Group Side Quests by Module (pptModule with smart fallback)
  const sideQuestGroups = useMemo(() => {
    return groupQuestsByModule(filteredSideQuests, submissions, language);
  }, [filteredSideQuests, submissions, language]);

  const isSideFilterActive = Boolean(search.trim()) || statusFilter !== "ALL";
  const filterScope = `${statusFilter}::${search.trim()}`;

  const defaultExpandedGroups = useMemo(() => {
    return computeInitialExpandedGroups(sideQuestGroups);
  }, [sideQuestGroups]);

  const [expandedOverrides, setExpandedOverrides] = useState({ scope: "", map: {} });
  const activeOverrides =
    expandedOverrides.scope === filterScope ? expandedOverrides.map : {};

  const isGroupOpen = (groupKey) => {
    if (activeOverrides[groupKey] !== undefined) {
      return activeOverrides[groupKey];
    }
    return isSideFilterActive ? true : Boolean(defaultExpandedGroups[groupKey]);
  };

  const handleToggleGroup = (groupKey) => {
    const currentlyOpen = isGroupOpen(groupKey);
    setExpandedOverrides((prev) => ({
      scope: filterScope,
      map: {
        ...(prev.scope === filterScope ? prev.map : {}),
        [groupKey]: !currentlyOpen,
      },
    }));
  };

  const allSideGroupsOpen =
    sideQuestGroups.length > 0 && sideQuestGroups.every((g) => isGroupOpen(g.key));

  const handleToggleAllSideGroups = () => {
    const targetOpen = !allSideGroupsOpen;
    const next = {};
    for (const g of sideQuestGroups) {
      next[g.key] = targetOpen;
    }
    setExpandedOverrides({ scope: filterScope, map: next });
  };

  // Overall Stats
  const approvedCount = submissions.filter((s) => s.status === "APPROVED").length;
  const pendingCount = submissions.filter((s) => s.status === "PENDING").length;
  const totalTasks = tasks.length;
  const totalXPPoints = tasks.reduce((sum, t) => sum + (t.rewardXp || 0), 0);

  const handleSubmitSuccess = (newSub) => {
    setSubm((prev) => {
      const idx = prev.findIndex((s) => s.taskId === newSub.taskId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = newSub;
        return next;
      }
      return [...prev, newSub];
    });
  };

  return (
    <div className="w-full max-w-full space-y-6 sm:space-y-8 overflow-x-hidden">
      {/* ── Header ───────────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-black text-emerald-600 dark:text-emerald-400 tracking-widest uppercase mb-3 shadow-sm">
            <Compass className="w-3.5 h-3.5 text-emerald-500" /> {t("member_tasks.badge_active") || "SRE Quest Board"}
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-black tracking-tighter text-slate-900 dark:text-white leading-none">
            {t("member_tasks.title") || "Quest & Misi"}
          </h1>
          <p className="text-slate-500 dark:text-white/50 text-xs sm:text-sm mt-2 font-medium max-w-2xl leading-relaxed">
            {t("member_tasks.subtitle") || "Selesaikan Main Quest dan Side Quest untuk mengumpulkan XP dan meningkatkan level keanggotaanmu!"}
          </p>
        </div>

        {/* Mini stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
          {[
            { label: t("member_tasks.stats.total") || "Total Quest", val: totalTasks, color: "text-slate-700 dark:text-white" },
            { label: t("member_tasks.stats.review") || "Review", val: pendingCount, color: "text-amber-600 dark:text-amber-400" },
            { label: t("member_tasks.stats.completed") || "Selesai", val: approvedCount, color: "text-emerald-600 dark:text-emerald-400" },
            { label: t("member_tasks.stats.potential_xp") || "Potensi XP", val: `+${totalXPPoints}`, color: "text-amber-500 dark:text-amber-400 font-mono" },
          ].map((s) => (
            <div
              key={s.label}
              className="flex flex-col items-center justify-center px-3 sm:px-3.5 py-2 bg-white dark:bg-[#08120e] border border-slate-200/80 dark:border-white/5 rounded-xl shadow-sm min-w-0"
            >
              <span className={`text-base sm:text-lg font-black ${s.color}`}>{s.val}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/30 truncate max-w-full">{s.label}</span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* ── Quest Category Tabs (MAIN QUEST vs SIDE QUEST) ──────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="w-full max-w-full overflow-x-auto no-scrollbar min-w-0"
      >
        <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/8 rounded-xl w-max min-w-0">
          <button
            onClick={() => setQuestCategory("ALL")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-black whitespace-nowrap transition-all cursor-pointer ${
              questCategory === "ALL"
                ? "bg-white dark:bg-[#0d1f17] text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-sm"
                : "text-slate-500 dark:text-white/40 hover:text-slate-800 dark:hover:text-white"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t("member_tasks.categories.all") || "Semua Quest"}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-200 dark:bg-white/10 font-bold">
              {tasks.length}
            </span>
          </button>

          <button
            onClick={() => setQuestCategory("MAIN")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-black whitespace-nowrap transition-all cursor-pointer ${
              questCategory === "MAIN"
                ? "bg-white dark:bg-[#162010] text-amber-600 dark:text-amber-300 border border-amber-500/30 shadow-sm"
                : "text-slate-500 dark:text-white/40 hover:text-amber-600 dark:hover:text-amber-300"
            }`}
          >
            <Crown className="w-3.5 h-3.5 fill-current text-amber-500" />
            <span>{t("member_tasks.categories.main") || "Main Quest (Misi Utama)"}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/25">
              {mainQuests.length}
            </span>
          </button>

          <button
            onClick={() => setQuestCategory("SIDE")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-black whitespace-nowrap transition-all cursor-pointer ${
              questCategory === "SIDE"
                ? "bg-white dark:bg-[#0a1e16] text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shadow-sm"
                : "text-slate-500 dark:text-white/40 hover:text-emerald-600 dark:hover:text-emerald-300"
            }`}
          >
            <Swords className="w-3.5 h-3.5 text-emerald-500" />
            <span>{t("member_tasks.categories.side") || "Side Quest (Misi Sampingan)"}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/25">
              {sideQuests.length}
            </span>
          </button>
        </div>
      </motion.div>

      {/* ── Status Filter + Search & History Link ──────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex flex-col lg:flex-row gap-3 w-full max-w-full min-w-0"
      >
        {/* Status Filter tabs */}
        <div className="w-full max-w-full min-w-0 lg:w-auto overflow-x-auto no-scrollbar py-0.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/8 rounded-xl w-max min-w-0">
            {statusFilterTabs.map(({ key, label }) => {
              const count =
                key === "ALL"
                  ? tasks.length
                  : tasks.filter((tk) => getStatus(tk.id, submissions) === key).length;
              return (
                <button
                  key={key}
                  onClick={() => setStatusFilter(key)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-black whitespace-nowrap transition-all duration-200 cursor-pointer ${
                    statusFilter === key
                      ? "bg-white dark:bg-[#0d1f17] text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-sm"
                      : "text-slate-500 dark:text-white/40 hover:text-slate-800 dark:hover:text-white/70"
                  }`}
                >
                  <span>{label}</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold ${statusFilter === key ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-slate-200 dark:bg-white/10"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search + Riwayat Button */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-white/30" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("member_tasks.search_placeholder") || "Cari judul quest..."}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#08120e] border border-slate-200/80 dark:border-white/8 rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/25 focus:outline-none focus:border-emerald-500/50 transition-all"
            />
          </div>

          <Link
            href="/member/tugas/riwayat"
            className="group flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white dark:bg-[#08120e] border border-slate-200/80 dark:border-white/8 hover:border-emerald-500/30 rounded-xl transition-all duration-300 hover:shadow-[0_0_16px_rgba(16,185,129,0.1)] whitespace-nowrap shrink-0"
          >
            <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-white/40 group-hover:text-emerald-500 transition-colors" />
            <span className="text-xs font-black text-slate-600 dark:text-white/60 group-hover:text-emerald-500 transition-colors">
              {t("member_tasks.history_btn") || "Riwayat Quest"}
            </span>
            <ChevronRight className="w-3 h-3 text-slate-300 dark:text-white/20 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
          </Link>
        </div>
      </motion.div>

      {/* ── Quest Sections ────────────────────────────────────────── */}
      <div className="space-y-10">
        {/* ========================================================= */}
        {/* SECTION 1: MAIN QUEST (MISI UTAMA) */}
        {/* ========================================================= */}
        {(questCategory === "ALL" || questCategory === "MAIN") && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-amber-500/15">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-500 dark:text-amber-400 flex items-center justify-center shadow-sm">
                  <Crown className="w-4 h-4 fill-current" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{language === "en" ? "Main Quests" : "Main Quest (Misi Utama)"}</span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold">
                      {filteredMainQuests.length}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-white/40">
                    {t("member_tasks.main_desc") || "Misi utama organisasi dengan hadiah XP besar dan prioritas tinggi."}
                  </p>
                </div>
              </div>
            </div>

            {filteredMainQuests.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                {filteredMainQuests.map((tk, i) => (
                  <QuestCard
                    key={tk.id}
                    task={tk}
                    submission={subMap[tk.id]}
                    isLocked={isTaskLocked(tk, submissions)}
                    onOpen={setActive}
                    index={i}
                  />
                ))}
              </div>
            ) : (
              <div className="py-10 bg-white dark:bg-[#08120e] border border-dashed border-amber-500/20 rounded-xl text-center text-xs text-slate-500 dark:text-white/40 flex flex-col items-center justify-center gap-2">
                <Crown className="w-7 h-7 text-amber-400/40" />
                <span>{t("member_tasks.empty_main") || "Tidak ada Main Quest yang sesuai dengan filter."}</span>
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* SECTION 2: SIDE QUEST (MISI SAMPINGAN & TANTANGAN) */}
        {/* ========================================================= */}
        {(questCategory === "ALL" || questCategory === "SIDE") && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-emerald-500/15">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm shrink-0">
                  <Swords className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                    <span>{language === "en" ? "Side Quests" : "Side Quest (Misi Sampingan)"}</span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                      {filteredSideQuests.length}
                    </span>
                    {sideQuestGroups.length > 1 && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/45 font-bold">
                        {sideQuestGroups.length} {language === "en" ? "Modules" : "Modul"}
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-white/40">
                    {t("member_tasks.side_desc") || "Misi sampingan dan tantangan mingguan untuk mendongkrak perolehan XP."}
                  </p>
                </div>
              </div>

              {sideQuestGroups.length > 1 && (
                <button
                  type="button"
                  onClick={handleToggleAllSideGroups}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-[#08120e] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-white/60 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-500/30 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                  <span>
                    {allSideGroupsOpen
                      ? (language === "en" ? "Collapse All" : "Lipat Semua")
                      : (language === "en" ? "Expand All" : "Buka Semua")}
                  </span>
                </button>
              )}
            </div>

            {sideQuestGroups.length > 0 ? (
              <div className="space-y-3">
                {sideQuestGroups.map((group) => (
                  <SideQuestAccordionGroup
                    key={group.key}
                    group={group}
                    isOpen={isGroupOpen(group.key)}
                    onToggle={handleToggleGroup}
                    subMap={subMap}
                    submissions={submissions}
                    isTaskLocked={isTaskLocked}
                    onOpenTask={setActive}
                    language={language}
                  />
                ))}
              </div>
            ) : (
              <div className="py-10 bg-white dark:bg-[#08120e] border border-dashed border-emerald-500/20 rounded-xl text-center text-xs text-slate-500 dark:text-white/40 flex flex-col items-center justify-center gap-2">
                <Swords className="w-7 h-7 text-emerald-400/40" />
                <span>{t("member_tasks.empty_side") || "Tidak ada Side Quest yang sesuai dengan filter."}</span>
              </div>
            )}
          </div>
        )}

        {/* Global Empty State if completely empty */}
        {filteredMainQuests.length === 0 && filteredSideQuests.length === 0 && (
          <EmptyState
            icon={Compass}
            title={t("member_tasks.empty_title") || "Quest Tidak Ditemukan"}
            description={t("member_tasks.empty_desc") || "Tidak ada quest yang cocok dengan kata kunci atau filter pencarian Anda."}
            className="py-20 bg-white dark:bg-[#08120e] border border-slate-200/80 dark:border-white/5 rounded-xl"
          />
        )}
      </div>

      {/* ── Quest Detail Modal ────────────────────────────────────── */}
      <AnimatePresence>
        {activeTask && (
          <QuestDetailModal
            task={activeTask}
            submission={subMap[activeTask.id]}
            isLocked={isTaskLocked(activeTask, submissions)}
            onClose={() => {
              setActive(null);
              if (typeof window !== "undefined" && window.location.search) {
                const url = new URL(window.location.href);
                if (url.searchParams.has("taskId")) {
                  url.searchParams.delete("taskId");
                  const newUrl = url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : "");
                  window.history.replaceState(null, "", newUrl);
                }
              }
            }}
            onSubmitSuccess={(sub) => {
              handleSubmitSuccess(sub);
              setActive(null);
              if (typeof window !== "undefined" && window.location.search) {
                const url = new URL(window.location.href);
                if (url.searchParams.has("taskId")) {
                  url.searchParams.delete("taskId");
                  const newUrl = url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : "");
                  window.history.replaceState(null, "", newUrl);
                }
              }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
