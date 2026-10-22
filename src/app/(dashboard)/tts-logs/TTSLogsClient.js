"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Grid3X3,
  Search,
  CheckCircle2,
  Clock,
  Users,
  Award,
  Download,
  Filter,
  Eye,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Zap,
  ShieldCheck,
  Calendar,
  X,
  FileSpreadsheet,
  UsersRound,
  RotateCcw,
  Sparkles,
  Target,
  ListFilter,
  History,
  Check,
  XCircle,
  HelpCircle,
  TrendingUp,
  Info,
} from "lucide-react";
import ExcelJS from "exceljs";
import { deleteTTSSubmission, getTTSLogsData } from "@/app/actions/ttsLogActions";

export default function TTSLogsClient({ initialData, currentUser }) {
  const [submissions, setSubmissions] = useState(initialData?.submissions || []);
  const [groupStats, setGroupStats] = useState(initialData?.groupStats || []);
  const mentorGroups = initialData?.mentorGroups || [];
  const crosswords = initialData?.crosswords || [];
  const metrics = initialData?.metrics || {
    totalSubmissions: 0,
    averageScore: 0,
    totalMistakes: 0,
    perfectScoresCount: 0,
  };
  const isRestrictedMentor = initialData?.isRestrictedMentor || false;

  // View Mode: 'groups' (Kelompok Mentoring) | 'table' (Semua Submisi)
  const [viewMode, setViewMode] = useState("groups");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGroupFilter, setSelectedGroupFilter] = useState("ALL");
  const [selectedCrosswordFilter, setSelectedCrosswordFilter] = useState("ALL");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState("ALL"); // 'ALL' | 'PERFECT' | 'MISTAKES' | 'REVEALED'

  // Selected Submission for Detail Modal
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  // Group Accordion Expanded State
  const [expandedGroups, setExpandedGroups] = useState(() => {
    const initial = {};
    (initialData?.groupStats || []).forEach((g, idx) => {
      initial[g.groupId] = idx === 0; // expand first group by default
    });
    return initial;
  });

  // Loading & Notification State
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notification, setNotification] = useState(null);

  const notify = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3500);
  };

  const toggleGroupExpand = (groupId) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const res = await getTTSLogsData();
      if (res.success) {
        setSubmissions(res.data.submissions);
        setGroupStats(res.data.groupStats);
        notify("success", "Data Log TTS berhasil diperbarui.");
      } else {
        notify("error", res.error || "Gagal menyinkronkan data.");
      }
    } catch (err) {
      notify("error", err.message);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Filter Submissions
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const memberName = (sub.member?.name || "").toLowerCase();
        const memberNpm = (sub.member?.npm || "").toLowerCase();
        const memberEmail = (sub.member?.email || "").toLowerCase();
        const puzzleTitle = (sub.crossword?.title || "").toLowerCase();
        const groupName = (sub.mentorGroup?.groupName || "").toLowerCase();

        const match =
          memberName.includes(q) ||
          memberNpm.includes(q) ||
          memberEmail.includes(q) ||
          puzzleTitle.includes(q) ||
          groupName.includes(q);

        if (!match) return false;
      }

      // 2. Mentoring Group Filter
      if (selectedGroupFilter !== "ALL") {
        if (selectedGroupFilter === "NO_GROUP") {
          if (sub.mentorGroup) return false;
        } else {
          if (String(sub.mentorGroup?.groupId) !== String(selectedGroupFilter)) {
            return false;
          }
        }
      }

      // 3. Crossword Filter
      if (selectedCrosswordFilter !== "ALL") {
        if (String(sub.crosswordId) !== String(selectedCrosswordFilter)) {
          return false;
        }
      }

      // 4. Status Filter
      if (selectedStatusFilter === "PERFECT") {
        if (sub.score !== 100) return false;
      } else if (selectedStatusFilter === "MISTAKES") {
        const totalMistakes = sub.mistakeAttempts || sub.wrongCount || 0;
        if (totalMistakes === 0) return false;
      } else if (selectedStatusFilter === "REVEALED") {
        const hasRevealed = (sub.answers || []).some(
          (ans) =>
            ans.status === "REVEALED_AFTER_WRONG" ||
            String(ans.userAnswer || "").includes("Kunci Dibuka")
        );
        if (!hasRevealed) return false;
      }

      return true;
    });
  }, [submissions, searchQuery, selectedGroupFilter, selectedCrosswordFilter, selectedStatusFilter]);

  // Mentoring Groups filtered view
  const filteredGroupStats = useMemo(() => {
    return groupStats
      .map((g) => {
        // Filter submissions inside this group based on current active filters
        const groupSubs = filteredSubmissions.filter((s) => s.mentorGroup?.groupId === g.groupId);
        const submittedMemberIds = new Set(groupSubs.map((s) => s.memberId));
        const totalScoreSum = groupSubs.reduce((acc, s) => acc + (s.score || 0), 0);
        const averageScore = groupSubs.length > 0 ? Math.round(totalScoreSum / groupSubs.length) : 0;
        const totalMistakes = groupSubs.reduce((acc, s) => acc + (s.mistakeAttempts || s.wrongCount || 0), 0);

        return {
          ...g,
          filteredSubmissions: groupSubs,
          activeSubmittedCount: submittedMemberIds.size,
          activeAverageScore: averageScore,
          activeTotalMistakes: totalMistakes,
        };
      })
      .filter((g) => {
        if (selectedGroupFilter !== "ALL" && String(g.groupId) !== String(selectedGroupFilter)) {
          return false;
        }
        if (searchQuery.trim() && g.filteredSubmissions.length === 0) {
          const groupNameMatch = g.groupName.toLowerCase().includes(searchQuery.toLowerCase());
          const mentorMatch = (g.mentor?.name || "").toLowerCase().includes(searchQuery.toLowerCase());
          if (!groupNameMatch && !mentorMatch) return false;
        }
        return true;
      });
  }, [groupStats, filteredSubmissions, selectedGroupFilter, searchQuery]);

  // Export to Excel Handler
  const handleExportExcel = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "SRE UPN Veteran Jawa Timur";
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet("Log TTS Member", {
        views: [{ showGridLines: true }],
      });

      // Define Columns
      worksheet.columns = [
        { header: "No", key: "no", width: 6 },
        { header: "Tanggal Submisi", key: "date", width: 20 },
        { header: "Nama Member", key: "name", width: 26 },
        { header: "NPM", key: "npm", width: 16 },
        { header: "Email", key: "email", width: 28 },
        { header: "Departemen / Divisi", key: "dept", width: 22 },
        { header: "Kelompok Mentoring", key: "group", width: 24 },
        { header: "Mentor", key: "mentor", width: 22 },
        { header: "Judul TTS", key: "crossword", width: 28 },
        { header: "Skor (%)", key: "score", width: 12 },
        { header: "Benar", key: "correct", width: 10 },
        { header: "Salah / Terbuka", key: "wrong", width: 15 },
        { header: "Total Kesalahan Input", key: "mistakes", width: 20 },
        { header: "Durasi (Detik)", key: "duration", width: 14 },
        { header: "XP Diperoleh", key: "xp", width: 14 },
        { header: "Ringkasan Riwayat Percobaan Jawaban", key: "details", width: 60 },
      ];

      // Format Header Row
      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF047857" }, // Emerald 700
      };
      headerRow.alignment = { vertical: "middle", horizontal: "center" };
      headerRow.height = 28;

      // Populate Data
      filteredSubmissions.forEach((sub, idx) => {
        const detailStrings = (sub.answers || []).map((ans, aIdx) => {
          const attempts = Array.isArray(ans.attemptHistory) && ans.attemptHistory.length > 0
            ? ` [Percobaan: ${ans.attemptHistory.join(", ")}]`
            : "";
          const statusText = ans.isCorrect
            ? `Benar (${ans.attemptsCount || 1}x)`
            : `Gagal/Kunci Dibuka (${ans.attemptsCount || 2}x salah)`;
          return `#${aIdx + 1} (${ans.clue}): ${statusText} -> Jawab: "${ans.userAnswer || "-"}"${attempts}`;
        });

        const row = worksheet.addRow({
          no: idx + 1,
          date: sub.submittedAt ? new Date(sub.submittedAt).toLocaleString("id-ID") : "-",
          name: sub.member?.name || "-",
          npm: sub.member?.npm || "-",
          email: sub.member?.email || "-",
          dept: sub.member?.department?.name || sub.member?.division?.name || "-",
          group: sub.mentorGroup?.groupName || "Tanpa Kelompok",
          mentor: sub.mentorGroup?.mentorName || "-",
          crossword: sub.crossword?.title || "-",
          score: sub.score,
          correct: sub.correctCount,
          wrong: sub.wrongCount,
          mistakes: sub.mistakeAttempts || sub.wrongCount || 0,
          duration: sub.timeTakenSeconds || 0,
          xp: sub.xpEarned || 0,
          details: detailStrings.join(" | "),
        });

        // Alternate row fill
        if (idx % 2 === 1) {
          row.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF9FAFB" },
          };
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Log-TTS-SRE-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);

      notify("success", "File Excel Log TTS berhasil diekspor.");
    } catch (err) {
      console.error("Export Excel error:", err);
      notify("error", "Gagal mengekspor data ke Excel.");
    }
  };

  const formatSeconds = (sec) => {
    if (!sec && sec !== 0) return "00:00";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="w-full relative">
      {/* ── Notification Toast ── */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-5 right-5 z-[100] px-4 py-3 rounded-2xl border shadow-2xl flex items-center gap-3 backdrop-blur-xl ${
              notification.type === "success"
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                : "bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-400"
            }`}
          >
            {notification.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-500" />
            )}
            <p className="text-sm font-bold">{notification.message}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Header Matching Dashboard Standard ── */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-6">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap mb-2">
            <h1 className="text-3xl md:text-4xl font-display font-black tracking-tighter flex items-center gap-3 text-gray-900 dark:text-white">
              <Grid3X3 className="w-8 h-8 text-primary" />
              Log Submisi TTS
            </h1>
            {isRestrictedMentor ? (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Mode Mentor Kelompok
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Semua Kelompok (Admin)
              </span>
            )}
          </div>
          <p className="text-gray-500 dark:text-white/50 max-w-xl">
            {isRestrictedMentor
              ? "Riwayat rekaman jawaban teka-teki silang, detail percobaan huruf salah, dan evaluasi hasil per modul untuk kelompok mentoring Anda."
              : "Riwayat rekaman jawaban teka-teki silang, transparansi bukti input salah saat peserta dispute, dan rekap evaluasi per modul TTS."}
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-white/30" />
            <input
              type="text"
              placeholder="Cari member / kelompok..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-3 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-gray-600 dark:text-white/70 hover:text-primary transition-all shrink-0 cursor-pointer disabled:opacity-50"
            title="Segarkan Data"
          >
            <RotateCcw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-2 bg-primary text-[#050e0a] px-5 py-3 rounded-xl font-bold tracking-wide hover:bg-primary-focus hover:scale-105 transition-all shrink-0 shadow-[0_0_20px_rgba(16,185,129,0.3)] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* ── Stats Overview Matching Dashboard Standard ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-2xl p-5 backdrop-blur-xl flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Submisi</p>
            <h3 className="text-2xl font-black text-gray-900 dark:text-white">{metrics.totalSubmissions}</h3>
          </div>
        </div>

        <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-2xl p-5 backdrop-blur-xl flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-cyan-500/10 text-cyan-500 flex items-center justify-center font-bold">
            <Target className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider">Rata-rata Skor</p>
            <h3 className="text-2xl font-black text-cyan-600 dark:text-cyan-400">{metrics.averageScore}%</h3>
          </div>
        </div>

        <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-2xl p-5 backdrop-blur-xl flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center font-bold">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Percobaan Gagal</p>
            <h3 className="text-2xl font-black text-rose-600 dark:text-rose-400">{metrics.totalMistakes}x</h3>
          </div>
        </div>

        <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-2xl p-5 backdrop-blur-xl flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Skor Sempurna 100%</p>
            <h3 className="text-2xl font-black text-amber-600 dark:text-amber-400">{metrics.perfectScoresCount}</h3>
          </div>
        </div>
      </div>

      {/* ── Filter Dropdowns & View Mode Tabs ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          {/* Kelompok Mentoring Filter */}
          <div className="flex items-center gap-2 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs">
            <UsersRound className="w-4 h-4 text-gray-400" />
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              className="bg-transparent text-gray-900 dark:text-white font-medium focus:outline-none cursor-pointer"
            >
              <option value="ALL" className="dark:bg-[#0b1712]">Semua Kelompok Mentoring</option>
              {mentorGroups.map((g) => (
                <option key={g.id} value={g.id} className="dark:bg-[#0b1712]">
                  {g.name} {g.mentorName ? `(Mentor: ${g.mentorName})` : ""}
                </option>
              ))}
              <option value="NO_GROUP" className="dark:bg-[#0b1712]">Belum Memiliki Kelompok</option>
            </select>
          </div>

          {/* Crossword Filter */}
          <div className="flex items-center gap-2 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs">
            <Grid3X3 className="w-4 h-4 text-gray-400" />
            <select
              value={selectedCrosswordFilter}
              onChange={(e) => setSelectedCrosswordFilter(e.target.value)}
              className="bg-transparent text-gray-900 dark:text-white font-medium focus:outline-none cursor-pointer"
            >
              <option value="ALL" className="dark:bg-[#0b1712]">Semua Modul TTS ({crosswords.length})</option>
              {crosswords.map((cw) => (
                <option key={cw.id} value={cw.id} className="dark:bg-[#0b1712]">
                  {cw.title}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-2 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="bg-transparent text-gray-900 dark:text-white font-medium focus:outline-none cursor-pointer"
            >
              <option value="ALL" className="dark:bg-[#0b1712]">Semua Hasil Evaluasi</option>
              <option value="PERFECT" className="dark:bg-[#0b1712]">Skor 100% Sempurna</option>
              <option value="MISTAKES" className="dark:bg-[#0b1712]">Terdapat Percobaan Gagal</option>
              <option value="REVEALED" className="dark:bg-[#0b1712]">Terdapat Kunci Terbuka</option>
            </select>
          </div>
        </div>

        {/* View Mode Toggle Pill */}
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl">
          <button
            type="button"
            onClick={() => setViewMode("groups")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === "groups"
                ? "bg-primary text-[#050e0a] shadow-sm"
                : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            <UsersRound className="w-3.5 h-3.5" />
            <span>Per Kelompok</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === "table"
                ? "bg-primary text-[#050e0a] shadow-sm"
                : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            <ListFilter className="w-3.5 h-3.5" />
            <span>Semua Submisi ({filteredSubmissions.length})</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* VIEW MODE 1: KELOMPOK MENTORING ACCORDION CARDS                           */}
      {/* ========================================================================= */}
      {viewMode === "groups" && (
        <div className="space-y-6">
          {filteredGroupStats.length === 0 ? (
            <div className="p-12 text-center bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-3xl backdrop-blur-xl">
              <UsersRound className="w-12 h-12 text-gray-300 dark:text-white/20 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Tidak Ada Data Kelompok Mentoring
              </h3>
              <p className="text-sm text-gray-500 dark:text-white/50 max-w-sm mx-auto mt-1">
                Tidak ada data kelompok yang sesuai dengan pencarian atau opsi filter di atas.
              </p>
            </div>
          ) : (
            filteredGroupStats.map((group) => {
              const isExpanded = Boolean(expandedGroups[group.groupId]);
              const progressPct =
                group.totalMembers > 0
                  ? Math.round((group.activeSubmittedCount / group.totalMembers) * 100)
                  : 0;

              return (
                <div
                  key={group.groupId}
                  className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-3xl overflow-hidden backdrop-blur-xl shadow-sm transition-all"
                >
                  {/* GROUP CARD HEADER */}
                  <div
                    onClick={() => toggleGroupExpand(group.groupId)}
                    className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-gray-50/50 dark:hover:bg-white/[0.02] transition-colors border-b border-gray-100 dark:border-white/5 select-none"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                        <UsersRound className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">
                            {group.groupName}
                          </h3>
                          {group.groupCode && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white/70">
                              {group.groupCode}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-white/50 flex flex-wrap items-center gap-2 mt-0.5">
                          <span>
                            Mentor: <strong className="text-gray-700 dark:text-white/80">{group.mentor?.name || "-"}</strong>
                          </span>
                          {group.coMentor && (
                            <>
                              <span>•</span>
                              <span>
                                Co-Mentor: <strong className="text-gray-700 dark:text-white/80">{group.coMentor.name}</strong>
                              </span>
                            </>
                          )}
                          <span>•</span>
                          <span>{group.totalMembers} Member Terdaftar</span>
                        </p>
                      </div>
                    </div>

                    {/* GROUP STAT PILLS */}
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {/* Partisipasi Progress */}
                      <div className="min-w-[130px] text-right">
                        <div className="flex justify-between items-center text-xs font-semibold text-gray-500 dark:text-white/60 mb-1">
                          <span>Partisipasi</span>
                          <span className="font-bold text-gray-900 dark:text-white">
                            {group.activeSubmittedCount}/{group.totalMembers} ({progressPct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-gray-100 dark:bg-white/10 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              progressPct === 100
                                ? "bg-emerald-500"
                                : progressPct >= 50
                                ? "bg-primary"
                                : "bg-amber-400"
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Average Score Pill */}
                      <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 text-xs font-bold">
                        Rata-rata: {group.activeAverageScore}%
                      </span>

                      {/* Total Mistakes Pill */}
                      <span className="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
                        {group.activeTotalMistakes}x Gagal
                      </span>

                      {/* Expand Chevron */}
                      <div className="p-1 rounded-xl text-gray-400 dark:text-white/40">
                        {isExpanded ? (
                          <ChevronUp className="w-5 h-5" />
                        ) : (
                          <ChevronDown className="w-5 h-5" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* GROUP EXPANDED CONTENT: GROUPED PER MODUL TTS */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="p-5 md:p-6 space-y-6"
                      >
                        {(() => {
                          // Group submissions inside this group by Crossword Module
                          const modulesMap = new Map();

                          // 1. Pre-seed with active crosswords
                          (crosswords || []).forEach((cw) => {
                            if (selectedCrosswordFilter === "ALL" || String(cw.id) === String(selectedCrosswordFilter)) {
                              modulesMap.set(String(cw.id), {
                                crosswordId: cw.id,
                                crosswordTitle: cw.title || "Teka-Teki Silang",
                                taskTitle: null,
                                rewardXp: cw.rewardXp || 0,
                                submissions: [],
                              });
                            }
                          });

                          // 2. Map submissions into their respective crossword module
                          (group.filteredSubmissions || []).forEach((sub) => {
                            const modId = String(sub.crosswordId || sub.crossword?.id || "unknown");
                            if (!modulesMap.has(modId)) {
                              if (selectedCrosswordFilter === "ALL" || String(modId) === String(selectedCrosswordFilter)) {
                                modulesMap.set(modId, {
                                  crosswordId: modId,
                                  crosswordTitle: sub.crossword?.title || "Teka-Teki Silang",
                                  taskTitle: sub.task?.title || null,
                                  rewardXp: sub.crossword?.rewardXp || sub.task?.rewardXp || 0,
                                  submissions: [],
                                });
                              }
                            }
                            if (modulesMap.has(modId)) {
                              const mod = modulesMap.get(modId);
                              if (!mod.taskTitle && sub.task?.title) {
                                mod.taskTitle = sub.task.title;
                              }
                              mod.submissions.push(sub);
                            }
                          });

                          const modulesList = Array.from(modulesMap.values());

                          if (modulesList.length === 0) {
                            return (
                              <div className="p-8 text-center rounded-2xl border border-dashed border-gray-200 dark:border-white/10 text-xs text-gray-400 dark:text-white/40">
                                <Grid3X3 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                <p className="font-semibold text-gray-600 dark:text-white/60">
                                  Belum ada modul TTS atau submisi dari kelompok ini untuk filter yang dipilih.
                                </p>
                              </div>
                            );
                          }

                          return (
                            <div className="space-y-6">
                              {modulesList.map((modBlock) => {
                                const submittedUserIds = new Set(modBlock.submissions.map((s) => s.memberId));
                                const completedCount = submittedUserIds.size;
                                const totalMembers = group.totalMembers || 0;
                                const completionPct = totalMembers > 0 ? Math.round((completedCount / totalMembers) * 100) : 0;
                                const totalScore = modBlock.submissions.reduce((acc, s) => acc + (s.score || 0), 0);
                                const avgScore = modBlock.submissions.length > 0 ? Math.round(totalScore / modBlock.submissions.length) : 0;
                                const totalMistakes = modBlock.submissions.reduce((acc, s) => acc + (s.mistakeAttempts || s.wrongCount || 0), 0);

                                // Members of this group who haven't completed this specific module
                                const uncompletedMembers = (group.members || []).filter((m) => !submittedUserIds.has(m.id));

                                return (
                                  <div
                                    key={modBlock.crosswordId}
                                    className="bg-white/60 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm"
                                  >
                                    {/* MODULE SUB-HEADER */}
                                    <div className="px-5 py-4 bg-gray-50/60 dark:bg-white/[0.02] border-b border-gray-100 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                      <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center font-bold shrink-0">
                                          <Grid3X3 className="w-4 h-4" />
                                        </div>
                                        <div>
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                                              {modBlock.crosswordTitle}
                                            </h4>
                                            {modBlock.taskTitle && (
                                              <span className="px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-600 dark:text-purple-400 text-[10px] font-bold uppercase">
                                                Quest: {modBlock.taskTitle}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      {/* MODULE PILL METRICS */}
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                                          {completedCount}/{totalMembers} Selesai ({completionPct}%)
                                        </span>
                                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                                          Rata-rata: {avgScore}%
                                        </span>
                                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                          {totalMistakes}x Gagal
                                        </span>
                                      </div>
                                    </div>

                                    {/* MODULE MEMBERS SUBMISSION TABLE */}
                                    {modBlock.submissions.length === 0 ? (
                                      <div className="py-8 px-4 text-center text-xs text-gray-400 dark:text-white/40">
                                        <p className="font-semibold text-gray-600 dark:text-white/60">
                                          Belum ada anggota kelompok yang mengumpulkan modul TTS ini.
                                        </p>
                                        <p className="text-[11px] mt-0.5 text-gray-400 dark:text-white/40">
                                          Lihat daftar member yang belum mengerjakan di bawah ini untuk difollow-up.
                                        </p>
                                      </div>
                                    ) : (
                                      <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                          <thead className="bg-gray-50/80 dark:bg-white/[0.02] border-b border-gray-100 dark:border-white/5 text-gray-400 dark:text-white/40 uppercase tracking-wider text-[10px] font-bold">
                                            <tr>
                                              <th className="py-3 px-4 w-12 text-center">No</th>
                                              <th className="py-3 px-4">Member</th>
                                              <th className="py-3 px-4 text-center">Skor & XP</th>
                                              <th className="py-3 px-4 text-center">Terpecahkan</th>
                                              <th className="py-3 px-4 text-center">Percobaan Gagal</th>
                                              <th className="py-3 px-4">Durasi & Waktu</th>
                                              <th className="py-3 px-4 text-center">Aksi</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                                            {modBlock.submissions.map((sub, sIdx) => {
                                              const mistakeCount = sub.mistakeAttempts || sub.wrongCount || 0;
                                              const hasRevealed = (sub.answers || []).some(
                                                (ans) =>
                                                  ans.status === "REVEALED_AFTER_WRONG" ||
                                                  String(ans.userAnswer || "").includes("Kunci Dibuka")
                                              );

                                              return (
                                                <tr
                                                  key={sub.id}
                                                  className="hover:bg-gray-50/50 dark:hover:bg-white/[0.02] transition-colors"
                                                >
                                                  {/* INDEX */}
                                                  <td className="py-3.5 px-4 text-center text-gray-400 dark:text-white/40 font-mono font-semibold">
                                                    {sIdx + 1}
                                                  </td>

                                                  {/* MEMBER INFO */}
                                                  <td className="py-3.5 px-4">
                                                    <div className="flex items-center gap-2.5">
                                                      {sub.member?.profilePictureUrl ? (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img
                                                          src={sub.member.profilePictureUrl}
                                                          alt={sub.member.name}
                                                          className="w-8 h-8 rounded-full object-cover shrink-0 border border-gray-200 dark:border-white/10"
                                                        />
                                                      ) : (
                                                        <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                                                          {(sub.member?.name || "M").charAt(0).toUpperCase()}
                                                        </div>
                                                      )}
                                                      <div>
                                                        <div className="font-bold text-gray-900 dark:text-white">
                                                          {sub.member?.name || "Anonim"}
                                                        </div>
                                                        <div className="text-[11px] text-gray-400 dark:text-white/40">
                                                          NPM: {sub.member?.npm || "-"} • {sub.member?.department?.code || "-"}
                                                        </div>
                                                      </div>
                                                    </div>
                                                  </td>

                                                  {/* SCORE BADGE */}
                                                  <td className="py-3.5 px-4 text-center">
                                                    <div className="inline-flex flex-col items-center">
                                                      <span
                                                        className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                                                          sub.score >= 80
                                                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                                                            : sub.score >= 50
                                                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                                                            : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                                                        }`}
                                                      >
                                                        {sub.score}%
                                                      </span>
                                                      {sub.xpEarned > 0 && (
                                                        <span className="text-[10px] text-amber-500 font-bold mt-0.5">
                                                          +{sub.xpEarned} XP
                                                        </span>
                                                      )}
                                                    </div>
                                                  </td>

                                                  {/* CORRECT COUNT */}
                                                  <td className="py-3.5 px-4 text-center font-semibold text-gray-700 dark:text-white/80">
                                                    {sub.correctCount} / {sub.totalQuestions}
                                                  </td>

                                                  {/* MISTAKES / ATTEMPTS FAILED */}
                                                  <td className="py-3.5 px-4 text-center">
                                                    {mistakeCount > 0 ? (
                                                      <div className="inline-flex flex-col items-center">
                                                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                                                          {mistakeCount}x Gagal
                                                        </span>
                                                        {hasRevealed && (
                                                          <span className="text-[9px] text-rose-400 font-semibold mt-0.5">
                                                            (Kunci Terbuka)
                                                          </span>
                                                        )}
                                                      </div>
                                                    ) : (
                                                      <span className="text-emerald-500 font-semibold text-xs flex items-center justify-center gap-1">
                                                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                                                        <span>Sempurna</span>
                                                      </span>
                                                    )}
                                                  </td>

                                                  {/* DURATION & TIMESTAMP */}
                                                  <td className="py-3.5 px-4 text-[11px] text-gray-500 dark:text-white/50">
                                                    <div className="flex items-center gap-1 font-mono">
                                                      <Clock className="w-3 h-3 text-cyan-400 shrink-0" />
                                                      <span>{formatSeconds(sub.timeTakenSeconds)}</span>
                                                    </div>
                                                    <div className="text-[10px] mt-0.5">
                                                      {sub.submittedAt
                                                        ? new Date(sub.submittedAt).toLocaleDateString("id-ID", {
                                                            day: "numeric",
                                                            month: "short",
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                          })
                                                        : "-"}
                                                    </div>
                                                  </td>

                                                  {/* ACTION */}
                                                  <td className="py-3.5 px-4 text-center">
                                                    <button
                                                      type="button"
                                                      onClick={() => setSelectedSubmission(sub)}
                                                      className="px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 font-bold text-xs flex items-center justify-center gap-1.5 mx-auto transition-all cursor-pointer active:scale-95"
                                                    >
                                                      <Eye className="w-3.5 h-3.5" />
                                                      <span>Detail Log</span>
                                                    </button>
                                                  </td>
                                                </tr>
                                              );
                                            })}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}

                                    {/* UNCOMPLETED MEMBERS IN THIS GROUP */}
                                    {uncompletedMembers.length > 0 && (
                                      <div className="px-5 py-3 bg-gray-50/50 dark:bg-white/[0.01] border-t border-gray-100 dark:border-white/5 flex flex-wrap items-center gap-2 text-xs">
                                        <span className="text-[11px] font-bold text-gray-400 dark:text-white/40">
                                          Belum Mengerjakan ({uncompletedMembers.length}):
                                        </span>
                                        {uncompletedMembers.map((m) => (
                                          <span
                                            key={m.id}
                                            className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-200/60 dark:bg-white/5 text-gray-600 dark:text-white/60 border border-gray-200/50 dark:border-white/5"
                                          >
                                            {m.name} {m.npm ? `(${m.npm})` : ""}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW MODE 2: FLAT TABLE (SEMUA SUBMISI)                                   */}
      {/* ========================================================================= */}
      {viewMode === "table" && (
        <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-3xl overflow-hidden backdrop-blur-xl shadow-sm">
          {filteredSubmissions.length === 0 ? (
            <div className="p-12 text-center text-gray-400 dark:text-white/40">
              <Grid3X3 className="w-12 h-12 text-gray-300 dark:text-white/20 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Tidak Ada Submisi Ditemukan
              </h3>
              <p className="text-sm text-gray-500 dark:text-white/50 max-w-sm mx-auto mt-1">
                Belum ada member yang mengumpulkan TTS atau tidak ada yang sesuai dengan filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 dark:bg-white/[0.02] border-b border-gray-100 dark:border-white/5 text-gray-400 dark:text-white/40 uppercase tracking-wider text-[10px] font-bold">
                  <tr>
                    <th className="py-3 px-4">Member</th>
                    <th className="py-3 px-4">Kelompok Mentoring</th>
                    <th className="py-3 px-4">Modul Teka-Teki Silang</th>
                    <th className="py-3 px-4 text-center">Skor & XP</th>
                    <th className="py-3 px-4 text-center">Percobaan Gagal</th>
                    <th className="py-3 px-4">Waktu Submit</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                  {filteredSubmissions.map((sub) => {
                    const mistakeCount = sub.mistakeAttempts || sub.wrongCount || 0;
                    const hasRevealed = (sub.answers || []).some(
                      (ans) =>
                        ans.status === "REVEALED_AFTER_WRONG" ||
                        String(ans.userAnswer || "").includes("Kunci Dibuka")
                    );

                    return (
                      <tr
                        key={sub.id}
                        className="hover:bg-gray-50/50 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        {/* MEMBER */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            {sub.member?.profilePictureUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={sub.member.profilePictureUrl}
                                alt={sub.member.name}
                                className="w-8 h-8 rounded-full object-cover shrink-0 border border-gray-200 dark:border-white/10"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                                {(sub.member?.name || "M").charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-gray-900 dark:text-white">
                                {sub.member?.name || "Anonim"}
                              </div>
                              <div className="text-[11px] text-gray-400 dark:text-white/40">
                                NPM: {sub.member?.npm || "-"} • {sub.member?.department?.code || "-"}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* MENTORING GROUP */}
                        <td className="py-3.5 px-4">
                          {sub.mentorGroup ? (
                            <div>
                              <div className="font-bold text-gray-800 dark:text-white/90">
                                {sub.mentorGroup.groupName}
                              </div>
                              <div className="text-[11px] text-gray-400 dark:text-white/50">
                                Mentor: {sub.mentorGroup.mentorName}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-gray-400 dark:text-white/40 italic">
                              Tanpa Kelompok
                            </span>
                          )}
                        </td>

                        {/* CROSSWORD */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-gray-800 dark:text-white/90">
                            {sub.crossword?.title || "Teka-Teki Silang"}
                          </div>
                          {sub.task?.title && (
                            <div className="text-[10px] text-primary font-medium mt-0.5">
                              {sub.task.title}
                            </div>
                          )}
                        </td>

                        {/* SCORE & XP */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex flex-col items-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                                sub.score >= 80
                                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                                  : sub.score >= 50
                                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                                  : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                              }`}
                            >
                              {sub.score}%
                            </span>
                            {sub.xpEarned > 0 && (
                              <span className="text-[10px] text-amber-500 font-bold mt-0.5">
                                +{sub.xpEarned} XP
                              </span>
                            )}
                          </div>
                        </td>

                        {/* MISTAKES / FAILED ATTEMPTS */}
                        <td className="py-3.5 px-4 text-center">
                          {mistakeCount > 0 ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                                {mistakeCount}x Percobaan Gagal
                              </span>
                              {hasRevealed && (
                                <span className="text-[9px] text-rose-400 font-semibold mt-0.5">
                                  Kunci Dibuka Otomatis
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-emerald-500 font-semibold text-xs flex items-center justify-center gap-1">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                              <span>Sempurna</span>
                            </span>
                          )}
                        </td>

                        {/* DURATION & TIMESTAMP */}
                        <td className="py-3.5 px-4 text-[11px] text-gray-500 dark:text-white/50">
                          <div className="flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3 text-cyan-400 shrink-0" />
                            <span>{formatSeconds(sub.timeTakenSeconds)}</span>
                          </div>
                          <div className="text-[10px] mt-0.5">
                            {sub.submittedAt
                              ? new Date(sub.submittedAt).toLocaleDateString("id-ID", {
                                  day: "numeric",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "-"}
                          </div>
                        </td>

                        {/* ACTION */}
                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedSubmission(sub)}
                            className="px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 font-bold text-xs flex items-center justify-center gap-1.5 mx-auto transition-all cursor-pointer active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail Log</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* DETAIL MODAL: FORENSIC DISPUTE & ATTEMPT HISTORY INSPECTION               */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedSubmission && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-[#0b1712] border border-gray-200 dark:border-white/10 rounded-3xl p-6 md:p-8 max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* MODAL HEADER */}
              <div className="flex items-center justify-between pb-5 border-b border-gray-100 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                    <History className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                      Detail Forensik Log Jawaban TTS
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-white/50">
                      Rekaman otentik riwayat input yang diketik member per pertanyaan.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedSubmission(null)}
                  className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white transition-colors rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* MODAL BODY */}
              <div className="py-6 overflow-y-auto space-y-6 flex-1 pr-1">
                {/* MEMBER & SUBMISSION SUMMARY HEADER */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-gray-50/60 dark:bg-white/[0.02] border border-gray-100 dark:border-white/10 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-white/40 block">
                      Nama Member
                    </span>
                    <span className="font-bold text-gray-900 dark:text-white text-sm block mt-0.5">
                      {selectedSubmission.member?.name || "Anonim"}
                    </span>
                    <span className="text-gray-500 dark:text-white/50 text-[11px]">
                      NPM: {selectedSubmission.member?.npm || "-"}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-white/40 block">
                      Kelompok Mentoring
                    </span>
                    <span className="font-bold text-gray-800 dark:text-white/90 text-sm block mt-0.5">
                      {selectedSubmission.mentorGroup?.groupName || "Tanpa Kelompok"}
                    </span>
                    <span className="text-gray-500 dark:text-white/50 text-[11px]">
                      Mentor: {selectedSubmission.mentorGroup?.mentorName || "-"}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-white/40 block">
                      Hasil Skor & XP
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span
                        className={`text-base font-black ${
                          selectedSubmission.score >= 80
                            ? "text-emerald-500"
                            : selectedSubmission.score >= 50
                            ? "text-amber-500"
                            : "text-rose-500"
                        }`}
                      >
                        {selectedSubmission.score}%
                      </span>
                      {selectedSubmission.xpEarned > 0 && (
                        <span className="text-xs font-bold text-amber-500">
                          (+{selectedSubmission.xpEarned} XP)
                        </span>
                      )}
                    </div>
                    <span className="text-gray-500 dark:text-white/50 text-[11px]">
                      Benar: {selectedSubmission.correctCount} / {selectedSubmission.totalQuestions}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-white/40 block">
                      Durasi & Tanggal
                    </span>
                    <span className="font-bold text-gray-900 dark:text-white text-sm block mt-0.5 font-mono">
                      {formatSeconds(selectedSubmission.timeTakenSeconds)}
                    </span>
                    <span className="text-gray-500 dark:text-white/50 text-[11px]">
                      {selectedSubmission.submittedAt
                        ? new Date(selectedSubmission.submittedAt).toLocaleString("id-ID")
                        : "-"}
                    </span>
                  </div>
                </div>

                {/* DISPUTE CLARITY BANNER */}
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-300">
                  <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">Bukti Riwayat Percobaan Jawaban:</strong>
                    <p className="mt-0.5 opacity-90 leading-relaxed">
                      Daftar di bawah mencatat setiap susunan huruf yang diketik member sebelum jawaban dianggap keliru atau kunci terbuka otomatis karena mencapai batas percobaan.
                    </p>
                  </div>
                </div>

                {/* QUESTIONS & TRIAL ATTEMPTS BREAKDOWN */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-white/50 flex items-center justify-between">
                    <span>Rincian Evaluasi Jawaban per Soal</span>
                    <span>Total Soal: {(selectedSubmission.answers || []).length}</span>
                  </h4>

                  <div className="space-y-2.5">
                    {(selectedSubmission.answers || []).map((qAns, qIdx) => {
                      const isCorrect = qAns.isCorrect;
                      const isRevealed =
                        qAns.status === "REVEALED_AFTER_WRONG" ||
                        String(qAns.userAnswer || "").includes("Kunci Dibuka");
                      const attemptsList = Array.isArray(qAns.attemptHistory) ? qAns.attemptHistory : [];
                      const attemptsCount = qAns.attemptsCount || attemptsList.length || (isCorrect ? 1 : 2);

                      return (
                        <div
                          key={qIdx}
                          className={`p-4 rounded-2xl border transition-colors ${
                            isCorrect
                              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                              : "bg-rose-500/10 border-rose-500/20 text-rose-800 dark:text-rose-300"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            {/* CLUE & NUMBER */}
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wide ${
                                    isCorrect
                                      ? "bg-emerald-500 text-white"
                                      : "bg-rose-500 text-white"
                                  }`}
                                >
                                  Soal #{qIdx + 1}
                                </span>
                                <span
                                  className={`text-xs font-bold ${
                                    isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {isCorrect
                                    ? `Benar (${attemptsCount}x Percobaan)`
                                    : `Gagal (${attemptsCount}x Salah - Batas Habis)`}
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-gray-800 dark:text-white leading-relaxed">
                                {qAns.clue}
                              </p>
                            </div>

                            {/* OFFICIAL KEY */}
                            <div className="text-right shrink-0">
                              <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-white/40 block">
                                Kunci Jawaban
                              </span>
                              <span className="text-xs font-mono font-black text-gray-900 dark:text-white bg-gray-100 dark:bg-white/10 px-2 py-0.5 rounded inline-block mt-0.5">
                                {qAns.correctAnswer}
                              </span>
                            </div>
                          </div>

                          {/* ATTEMPT HISTORY LIST (FORENSIC PROOF) */}
                          <div className="mt-3 pt-3 border-t border-gray-200/40 dark:border-white/10 text-xs">
                            <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-white/50 block mb-1.5">
                              Riwayat Input yang Diketik Member:
                            </span>

                            {attemptsList.length > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                {attemptsList.map((trial, tIdx) => {
                                  const isTrialCorrect =
                                    String(trial).toUpperCase().trim() ===
                                    String(qAns.correctAnswer).toUpperCase().trim();

                                  return (
                                    <div
                                      key={tIdx}
                                      className={`px-2.5 py-1 rounded-lg border font-mono text-xs flex items-center gap-1.5 ${
                                        isTrialCorrect
                                          ? "bg-emerald-100 dark:bg-emerald-900/40 border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
                                          : "bg-rose-100 dark:bg-rose-900/40 border-rose-500/40 text-rose-800 dark:text-rose-200"
                                      }`}
                                    >
                                      <span className="text-[10px] opacity-70">#{tIdx + 1}:</span>
                                      <span className="font-black tracking-wider">
                                        &quot;{trial}&quot;
                                      </span>
                                      {isTrialCorrect ? (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 ml-0.5 shrink-0" />
                                      ) : (
                                        <XCircle className="w-3.5 h-3.5 text-rose-500 ml-0.5 shrink-0" />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="text-[11px] text-gray-500 dark:text-white/60 italic flex items-center gap-1.5">
                                <span>Input Terakhir:</span>
                                <span className="font-mono font-bold text-gray-800 dark:text-white">
                                  &quot;{qAns.userAnswer || "-"}&quot;
                                </span>
                                {isRevealed && (
                                  <span className="text-rose-500 font-semibold">
                                    (Kunci terbuka setelah gagal menjawab)
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* MODAL FOOTER */}
              <div className="flex items-center justify-between gap-3 pt-5 border-t border-gray-100 dark:border-white/10 mt-auto">
                <div className="text-xs text-gray-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span>
                    ID Submisi: <strong className="font-mono text-gray-600 dark:text-white/70">#{selectedSubmission.id}</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedSubmission(null)}
                  className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-gray-700 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/5 text-xs font-bold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
