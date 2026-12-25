"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Download,
  Edit2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  Search,
  Table2,
  Trophy,
  Users,
  Clock,
  CheckCircle2,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import * as XLSX from "xlsx";
import { formatJakartaDisplay } from "@/lib/dateUtils";
import { getFormAvailability } from "@/lib/publishUtils";

const CHART_COLORS = [
  "#10b981",
  "#0ea5e9",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#6366f1",
  "#84cc16",
  "#ef4444",
];

function extractAnswerValue(sub, questionId) {
  if (!Array.isArray(sub?.answers)) return "";
  const match = sub.answers.find((a) => String(a?.questionId) === String(questionId));
  return match?.value ?? "";
}

function formatAnswerText(val) {
  if (val === undefined || val === null || val === "") return "";
  if (Array.isArray(val)) return val.join(", ");
  return String(val);
}

function isUrl(val) {
  return typeof val === "string" && /^https?:\/\//i.test(val.trim());
}

export default function FormResponsesClient({ form, submissions = [] }) {
  const [activeTab, setActiveTab] = useState("summary"); // "summary" | "table"
  const [search, setSearch] = useState("");
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  const validQuestions = useMemo(
    () =>
      (form?.questions || []).filter(
        (q) => q && q.type !== "page_break" && q.type !== "hidden_user"
      ),
    [form?.questions]
  );

  const availability = useMemo(
    () => getFormAvailability(form, submissions.length),
    [form, submissions.length]
  );

  const quizStats = useMemo(() => {
    if (!form?.isQuiz || submissions.length === 0) return null;
    const scores = submissions
      .map((s) => (typeof s.score === "number" ? s.score : null))
      .filter((n) => n !== null);
    if (scores.length === 0) return null;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const maxPossible = validQuestions.reduce((a, q) => a + (parseInt(q.points, 10) || 0), 0);
    return {
      avg: Math.round(avg * 10) / 10,
      highest: Math.max(...scores),
      lowest: Math.min(...scores),
      maxPossible,
    };
  }, [form?.isQuiz, submissions, validQuestions]);

  // Daily trend chart data
  const dailyTrendData = useMemo(() => {
    const map = new Map();
    const sorted = [...submissions]
      .filter((s) => s.submittedAt)
      .sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt));

    for (const s of sorted) {
      const label = formatJakartaDisplay(
        s.submittedAt,
        { day: "numeric", month: "short" },
        "id-ID"
      );
      map.set(label, (map.get(label) || 0) + 1);
    }
    return Array.from(map.entries()).map(([date, total]) => ({ date, total }));
  }, [submissions]);

  // Per-question analytics
  const questionSummaries = useMemo(() => {
    return validQuestions.map((q) => {
      const rawValues = submissions.map((s) => extractAnswerValue(s, q.id));
      const nonEmptyValues = rawValues.filter((v) => {
        if (v === undefined || v === null) return false;
        if (Array.isArray(v)) return v.length > 0;
        return String(v).trim() !== "";
      });

      if (q.type === "radio" || q.type === "dropdown" || q.type === "checkbox") {
        const counts = new Map();
        (q.options || []).forEach((opt) => {
          const clean = String(opt || "").trim();
          if (clean) counts.set(clean, 0);
        });

        for (const v of nonEmptyValues) {
          const list = Array.isArray(v) ? v : [v];
          for (const item of list) {
            const key = String(item || "").trim();
            if (!key) continue;
            counts.set(key, (counts.get(key) || 0) + 1);
          }
        }

        const totalResponses = nonEmptyValues.length;
        const chartData = Array.from(counts.entries())
          .map(([name, value], idx) => ({
            name,
            value,
            pct: totalResponses > 0 ? Math.round((value / totalResponses) * 100) : 0,
            color: CHART_COLORS[idx % CHART_COLORS.length],
          }))
          .sort((a, b) => b.value - a.value);

        return {
          question: q,
          kind: q.type === "checkbox" ? "bar" : "pie",
          answeredCount: totalResponses,
          chartData,
        };
      }

      if (q.type === "number") {
        const nums = nonEmptyValues
          .map((v) => Number(v))
          .filter((n) => Number.isFinite(n));
        const avg = nums.length > 0 ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : 0;
        return {
          question: q,
          kind: "number",
          answeredCount: nums.length,
          stats: nums.length > 0 ? { avg, min: Math.min(...nums), max: Math.max(...nums) } : null,
          samples: nonEmptyValues.slice(0, 8).map((v) => String(v)),
        };
      }

      if (q.type === "file") {
        const files = submissions
          .map((s) => {
            const val = extractAnswerValue(s, q.id);
            if (!val) return null;
            return {
              id: s.id,
              responderName: s.responderName,
              url: String(val),
              submittedAt: s.submittedAt,
            };
          })
          .filter(Boolean);
        return {
          question: q,
          kind: "file",
          answeredCount: files.length,
          files,
        };
      }

      return {
        question: q,
        kind: "text",
        answeredCount: nonEmptyValues.length,
        samples: submissions
          .map((s) => {
            const text = formatAnswerText(extractAnswerValue(s, q.id));
            if (!text) return null;
            return { id: s.id, responderName: s.responderName, text, submittedAt: s.submittedAt };
          })
          .filter(Boolean)
          .slice(0, 12),
      };
    });
  }, [validQuestions, submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return submissions;
    return submissions.filter((s) => {
      if ((s.responderName || "").toLowerCase().includes(q)) return true;
      if ((s.responderEmail || "").toLowerCase().includes(q)) return true;
      if ((s.responderNpm || "").toLowerCase().includes(q)) return true;
      return validQuestions.some((question) =>
        formatAnswerText(extractAnswerValue(s, question.id)).toLowerCase().includes(q)
      );
    });
  }, [submissions, search, validQuestions]);

  const handleExportExcel = () => {
    if (submissions.length === 0) {
      alert("Belum ada tanggapan untuk diekspor.");
      return;
    }

    const rows = submissions.map((s, idx) => {
      const row = {
        No: idx + 1,
        "ID Respon": `#SRE-${String(s.id).padStart(5, "0")}`,
        "Waktu Submit (WIB)": s.submittedAt ? formatJakartaDisplay(s.submittedAt) : "-",
        Nama: s.responderName || "Anonim",
        Email: s.responderEmail || "-",
        NPM: s.responderNpm || "-",
      };
      if (form.isQuiz) {
        row["Skor"] = s.score ?? 0;
      }
      validQuestions.forEach((q, qIdx) => {
        const header = q.question ? q.question.slice(0, 100) : `Pertanyaan ${qIdx + 1}`;
        row[header] = formatAnswerText(extractAnswerValue(s, q.id));
      });
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Jawaban");

    const safeTitle = (form.title || "form")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    XLSX.writeFile(workbook, `rekap-${safeTitle || "formulir"}.xlsx`);
  };

  const quotaPct =
    form.maxResponses && form.maxResponses > 0
      ? Math.min(100, Math.round((submissions.length / form.maxResponses) * 100))
      : null;

  const statusBadgeMap = {
    OPEN: { label: "Publik (Aktif)", cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25" },
    SCHEDULED: { label: "Terjadwal", cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25" },
    CLOSED: { label: "Ditutup (Berakhir)", cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25" },
    FULL: { label: "Kuota Penuh", cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25" },
    DRAFT: { label: "Draf (Tutup)", cls: "bg-gray-500/10 text-gray-600 dark:text-white/50 border-gray-300 dark:border-white/15" },
  };
  const badgeInfo = statusBadgeMap[availability.state] || statusBadgeMap.DRAFT;

  return (
    <div className="p-4 sm:p-6 w-full pb-20 space-y-6 text-gray-900 dark:text-white">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
        <div className="flex items-start gap-3 sm:gap-4 min-w-0">
          <Link
            href="/forms"
            className="p-2.5 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-white/70 rounded-xl hover:bg-gray-50 dark:hover:bg-white/10 transition-colors shadow-sm shrink-0 mt-1"
            title="Kembali ke Daftar Form"
          >
            <ArrowLeft size={20} />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeInfo.cls}`}>
                {badgeInfo.label}
              </span>
              {form.openAt && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 dark:text-white/50">
                  <Clock className="w-3 h-3" />
                  Buka: {formatJakartaDisplay(form.openAt)} WIB
                </span>
              )}
              {form.closeAt && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 dark:text-white/50">
                  <Clock className="w-3 h-3" />
                  Tutup: {formatJakartaDisplay(form.closeAt)} WIB
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-black tracking-tight flex items-center gap-2.5">
              <BarChart3 className="w-7 h-7 text-primary shrink-0" />
              <span className="truncate">{form.title}</span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-white/50 mt-1">
              Analitik & rekapitulasi tanggapan responden secara langsung dari database.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          {form.spreadsheetUrl && (
            <a
              href={form.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-white/5 border border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Google Sheets</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
          )}
          {form.driveFolderUrl && (
            <a
              href={form.driveFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-white/75 hover:bg-gray-50 dark:hover:bg-white/10 transition-colors shadow-sm"
            >
              <Folder className="w-4 h-4" />
              <span>Drive Berkas</span>
            </a>
          )}
          <Link
            href={`/forms/edit/${form.id}`}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-white/80 hover:border-primary/40 transition-colors shadow-sm"
          >
            <Edit2 className="w-4 h-4" />
            <span>Edit Form</span>
          </Link>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={submissions.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black bg-primary text-[#050e0a] hover:bg-emerald-400 transition-all shadow-sm disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${quizStats ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-4`}>
        <div className="bg-white dark:bg-[#08120e] border border-gray-200 dark:border-white/10 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-white/40">
              Total Respon
            </span>
            <Users className="w-4 h-4 text-primary" />
          </div>
          <div className="text-3xl font-black font-mono text-gray-900 dark:text-white">
            {submissions.length}
            {form.maxResponses ? (
              <span className="text-base font-bold text-gray-400 dark:text-white/40">
                {" "}
                / {form.maxResponses}
              </span>
            ) : null}
          </div>
          {quotaPct !== null && (
            <div className="mt-3">
              <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${quotaPct >= 100 ? "bg-rose-500" : "bg-primary"}`}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
              <p className="text-[11px] font-semibold text-gray-500 dark:text-white/50 mt-1">
                {quotaPct}% kuota terisi
              </p>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#08120e] border border-gray-200 dark:border-white/10 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-white/40">
              Jumlah Pertanyaan
            </span>
            <FileText className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-3xl font-black font-mono text-gray-900 dark:text-white">
            {validQuestions.length}
          </div>
          <p className="text-[11px] font-medium text-gray-500 dark:text-white/45 mt-1">
            Tidak termasuk pembatas halaman
          </p>
        </div>

        <div className="bg-white dark:bg-[#08120e] border border-gray-200 dark:border-white/10 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-white/40">
              Respon Terakhir
            </span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-base sm:text-lg font-black text-gray-900 dark:text-white truncate">
            {submissions[0]?.submittedAt
              ? `${formatJakartaDisplay(submissions[0].submittedAt)} WIB`
              : "Belum ada"}
          </div>
          <p className="text-[11px] font-medium text-gray-500 dark:text-white/45 mt-1">
            {submissions[0]?.responderName || "-"}
          </p>
        </div>

        {quizStats && (
          <div className="bg-white dark:bg-[#08120e] border border-amber-500/25 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Rata-rata Skor
              </span>
              <Trophy className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-3xl font-black font-mono text-amber-600 dark:text-amber-400">
              {quizStats.avg}
              {quizStats.maxPossible > 0 ? (
                <span className="text-sm font-bold text-gray-400 dark:text-white/40">
                  {" "}
                  / {quizStats.maxPossible}
                </span>
              ) : null}
            </div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-white/45 mt-1">
              Tertinggi: {quizStats.highest} • Terendah: {quizStats.lowest}
            </p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("summary")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
            activeTab === "summary"
              ? "bg-white dark:bg-[#0d1f17] text-primary shadow-sm border border-primary/20"
              : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white"
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Ringkasan & Grafik</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("table")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
            activeTab === "table"
              ? "bg-white dark:bg-[#0d1f17] text-primary shadow-sm border border-primary/20"
              : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white"
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>Tabel Responden ({submissions.length})</span>
        </button>
      </div>

      {/* Empty State */}
      {submissions.length === 0 ? (
        <div className="bg-white dark:bg-[#08120e] border border-dashed border-gray-300 dark:border-white/15 rounded-3xl p-14 text-center">
          <CheckCircle2 className="w-12 h-12 text-gray-300 dark:text-white/20 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1">
            Belum ada tanggapan masuk
          </h3>
          <p className="text-sm text-gray-500 dark:text-white/50 mb-5">
            Bagikan tautan publik formulir untuk mulai menerima data dan grafik analitik otomatis.
          </p>
          <a
            href={`/f/${form.uuid || form.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-[#050e0a] font-bold text-xs hover:bg-emerald-400 transition-colors"
          >
            <span>Buka Formulir Publik</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      ) : activeTab === "summary" ? (
        <div className="space-y-6">
          {/* Daily Trend Chart */}
          {dailyTrendData.length > 0 && (
            <div className="bg-white dark:bg-[#08120e] border border-gray-200 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-sm">
              <h2 className="text-base font-black mb-1">Tren Pengisian Harian</h2>
              <p className="text-xs text-gray-500 dark:text-white/45 mb-4">
                Jumlah tanggapan masuk per hari (WIB).
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0a1813",
                        border: "1px solid rgba(16,185,129,0.3)",
                        borderRadius: "12px",
                        color: "#fff",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="total" name="Respon" fill="#10b981" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Per-question cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {questionSummaries.map((item, idx) => (
              <div
                key={item.question.id || idx}
                className="bg-white dark:bg-[#08120e] border border-gray-200 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-gray-100 dark:bg-white/5 text-gray-500 dark:text-white/50">
                      Pertanyaan #{idx + 1} • {item.question.type}
                    </span>
                    <span className="text-[11px] font-bold text-primary">
                      {item.answeredCount} jawaban
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white leading-snug">
                    {item.question.question || "Tanpa judul"}
                  </h3>
                </div>

                {item.kind === "pie" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div className="h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={item.chartData.filter((d) => d.value > 0)}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={42}
                            outerRadius={74}
                            paddingAngle={2}
                          >
                            {item.chartData
                              .filter((d) => d.value > 0)
                              .map((entry, i) => (
                                <Cell key={i} fill={entry.color} />
                              ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0a1813",
                              border: "1px solid rgba(16,185,129,0.3)",
                              borderRadius: "10px",
                              color: "#fff",
                              fontSize: "12px",
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {item.chartData.map((d) => (
                        <div key={d.name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="truncate font-medium text-gray-700 dark:text-white/80 flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: d.color }}
                              />
                              <span className="truncate">{d.name}</span>
                            </span>
                            <span className="font-mono font-bold text-gray-600 dark:text-white/60 shrink-0">
                              {d.value} ({d.pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${d.pct}%`, backgroundColor: d.color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {item.kind === "bar" && (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={item.chartData}
                        layout="vertical"
                        margin={{ left: 8, right: 16 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={110}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0a1813",
                            border: "1px solid rgba(16,185,129,0.3)",
                            borderRadius: "10px",
                            color: "#fff",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="value" name="Pemilih" fill="#10b981" radius={[0, 8, 8, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {item.kind === "number" && (
                  <div className="space-y-3">
                    {item.stats ? (
                      <div className="grid grid-cols-3 gap-2">
                        <div className="p-3 rounded-xl bg-gray-50 dark:bg-white/5 text-center">
                          <div className="text-[10px] font-bold text-gray-400 uppercase">Rata-rata</div>
                          <div className="text-lg font-black font-mono text-primary">{item.stats.avg}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 dark:bg-white/5 text-center">
                          <div className="text-[10px] font-bold text-gray-400 uppercase">Min</div>
                          <div className="text-lg font-black font-mono">{item.stats.min}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 dark:bg-white/5 text-center">
                          <div className="text-[10px] font-bold text-gray-400 uppercase">Max</div>
                          <div className="text-lg font-black font-mono">{item.stats.max}</div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400">Belum ada nilai numerik.</p>
                    )}
                  </div>
                )}

                {item.kind === "file" && (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {item.files.length === 0 ? (
                      <p className="text-xs text-gray-400">Belum ada berkas yang diunggah.</p>
                    ) : (
                      item.files.map((f) => (
                        <a
                          key={`${f.id}-${f.url}`}
                          href={f.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-white/5 hover:bg-emerald-500/10 border border-gray-200 dark:border-white/10 hover:border-emerald-500/30 transition-colors text-xs"
                        >
                          <span className="font-bold truncate">{f.responderName}</span>
                          <span className="inline-flex items-center gap-1 text-primary font-bold shrink-0">
                            Buka Berkas <ExternalLink className="w-3 h-3" />
                          </span>
                        </a>
                      ))
                    )}
                  </div>
                )}

                {item.kind === "text" && (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {item.samples.length === 0 ? (
                      <p className="text-xs text-gray-400">Belum ada jawaban teks.</p>
                    ) : (
                      item.samples.map((sample) => (
                        <div
                          key={sample.id}
                          className="p-3 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 text-xs"
                        >
                          <p className="text-gray-800 dark:text-white/90 whitespace-pre-wrap break-words">
                            {sample.text}
                          </p>
                          <p className="text-[10px] font-semibold text-gray-400 dark:text-white/35 mt-1">
                            {sample.responderName}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Table View */
        <div className="bg-white dark:bg-[#08120e] border border-gray-200 dark:border-white/10 rounded-3xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-gray-100 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, email, NPM, atau isi jawaban..."
                className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <span className="text-xs font-bold text-gray-500 dark:text-white/50">
              Menampilkan {filteredSubmissions.length} dari {submissions.length} respon
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-white/50 uppercase tracking-wider border-b border-gray-200 dark:border-white/10">
                  <th className="p-4 font-bold whitespace-nowrap">#</th>
                  <th className="p-4 font-bold whitespace-nowrap">Waktu (WIB)</th>
                  <th className="p-4 font-bold whitespace-nowrap">Responden</th>
                  {form.isQuiz && <th className="p-4 font-bold whitespace-nowrap text-center">Skor</th>}
                  {validQuestions.map((q, i) => (
                    <th key={q.id || i} className="p-4 font-bold min-w-[160px] max-w-[240px]">
                      <span className="line-clamp-2">{q.question || `Soal ${i + 1}`}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredSubmissions.map((sub, idx) => (
                  <tr
                    key={sub.id}
                    onClick={() => setSelectedSubmission(sub)}
                    className="border-b border-gray-100 dark:border-white/5 hover:bg-emerald-500/[0.04] cursor-pointer transition-colors align-top"
                  >
                    <td className="p-4 font-mono font-bold text-gray-400">{idx + 1}</td>
                    <td className="p-4 whitespace-nowrap text-gray-500 dark:text-white/60">
                      {sub.submittedAt ? formatJakartaDisplay(sub.submittedAt) : "-"}
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <div className="font-bold text-gray-900 dark:text-white">{sub.responderName}</div>
                      <div className="text-[11px] text-gray-500 dark:text-white/45">{sub.responderEmail}</div>
                      {sub.responderNpm && sub.responderNpm !== "-" && (
                        <div className="text-[10px] font-mono text-primary">{sub.responderNpm}</div>
                      )}
                    </td>
                    {form.isQuiz && (
                      <td className="p-4 text-center">
                        <span className="inline-flex px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold">
                          {sub.score ?? 0}
                        </span>
                      </td>
                    )}
                    {validQuestions.map((q) => {
                      const rawVal = extractAnswerValue(sub, q.id);
                      const text = formatAnswerText(rawVal);
                      return (
                        <td key={q.id} className="p-4 max-w-[240px]">
                          {q.type === "file" && isUrl(rawVal) ? (
                            <a
                              href={rawVal}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-primary font-bold hover:underline"
                            >
                              Buka Berkas <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="line-clamp-3 text-gray-700 dark:text-white/80 break-words">
                              {text || "-"}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedSubmission && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedSubmission(null)}
        >
          <div
            className="bg-white dark:bg-[#08120e] border border-gray-200 dark:border-white/10 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 dark:border-white/10 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono font-bold text-primary">
                  #SRE-{String(selectedSubmission.id).padStart(5, "0")}
                </p>
                <h3 className="text-lg font-black text-gray-900 dark:text-white">
                  {selectedSubmission.responderName}
                </h3>
                <p className="text-xs text-gray-500 dark:text-white/50">
                  {selectedSubmission.responderEmail}
                  {selectedSubmission.responderNpm && selectedSubmission.responderNpm !== "-"
                    ? ` • ${selectedSubmission.responderNpm}`
                    : ""}
                  {selectedSubmission.submittedAt
                    ? ` • ${formatJakartaDisplay(selectedSubmission.submittedAt)} WIB`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubmission(null)}
                className="p-2 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {validQuestions.map((q, i) => {
                const rawVal = extractAnswerValue(selectedSubmission, q.id);
                const text = formatAnswerText(rawVal);
                return (
                  <div
                    key={q.id || i}
                    className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5"
                  >
                    <div className="text-[11px] font-bold text-gray-500 dark:text-white/50 mb-1">
                      {i + 1}. {q.question || "Pertanyaan"}
                    </div>
                    {q.type === "file" && isUrl(rawVal) ? (
                      <a
                        href={rawVal}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                      >
                        Lihat Berkas di Google Drive <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <div className="text-sm text-gray-900 dark:text-white whitespace-pre-wrap break-words">
                        {text || "-"}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
