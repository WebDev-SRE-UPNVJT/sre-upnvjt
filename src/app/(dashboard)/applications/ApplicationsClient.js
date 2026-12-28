"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, Search, X, CheckCircle2, XCircle, Plus, Edit2, Trash2,
  Calendar, Users, Copy, ExternalLink, Download, ArrowUp, ArrowDown,
  FileText, UploadCloud, Sparkles, Clock, Lock, Layers
} from "lucide-react";
import * as XLSX from "xlsx";
import DateTimePicker24 from "@/components/ui/DateTimePicker24";
import { formatJakartaISO, formatJakartaDisplay, parseJakartaDate } from "@/lib/dateUtils";
import { FILE_TYPE_CONFIG, MAX_VERCEL_UPLOAD_MB, clampMaxUploadMb } from "@/lib/fileValidation";
import { hasAccess } from "@/lib/permissions";

const TARGET_PRESETS = ["Member", "Staff", "Director", "Volunteer / Panitia"];

const QUESTION_TYPES = [
  { value: "text", label: "Teks Singkat" },
  { value: "textarea", label: "Paragraf / Esai" },
  { value: "radio", label: "Pilihan Ganda" },
  { value: "checkbox", label: "Kotak Centang (Banyak)" },
  { value: "select", label: "Dropdown" },
  { value: "file", label: "Upload Berkas (Drive)" },
];

const EMPTY_PERIOD = {
  title: "",
  slug: "",
  targetLabel: "Member",
  description: "",
  isPublished: true,
  isDefault: false,
  allowDepartmentChoice: false,
  openAt: "",
  closeAt: "",
  maxApplicants: "",
  questions: [
    {
      id: "q-motivation",
      type: "textarea",
      question: "Ceritakan motivasi Anda bergabung dan kontribusi yang ingin diberikan",
      options: [],
      required: true,
      allowedTypes: ["all"],
      maxSizeMb: MAX_VERCEL_UPLOAD_MB,
    },
  ],
};

function getAvailabilityBadge(state) {
  switch (state) {
    case "OPEN":
      return { label: "Dibuka", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25" };
    case "SCHEDULED":
      return { label: "Terjadwal", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25" };
    case "FULL":
      return { label: "Kuota Penuh", cls: "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/25" };
    case "CLOSED":
      return { label: "Ditutup", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25" };
    case "DRAFT":
    default:
      return { label: "Draf", cls: "bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/25" };
  }
}

export default function ApplicationsClient({ initialApplications, initialPeriods, currentUser }) {
  const [activeTab, setActiveTab] = useState("applicants"); // "applicants" | "periods"
  const [applications, setApplications] = useState(initialApplications || []);
  const [periods, setPeriods] = useState(initialPeriods || []);

  // Filters for Applicants tab
  const [searchQuery, setSearchQuery] = useState("");
  const [periodFilter, setPeriodFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [isLoading, setIsLoading] = useState(false);
  const [notification, setNotification] = useState(null);

  // Review Modal state
  const [reviewModal, setReviewModal] = useState(false);
  const [targetApp, setTargetApp] = useState(null);
  const [reviewNotes, setReviewNotes] = useState("");

  // Period Builder Modal state
  const [periodModal, setPeriodModal] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState(null);
  const [periodForm, setPeriodForm] = useState(EMPTY_PERIOD);
  const [deletePeriodTarget, setDeletePeriodTarget] = useState(null);

  const canCreate = hasAccess(currentUser, "applications", "create") || hasAccess(currentUser, "applications", "update");
  const canUpdate = hasAccess(currentUser, "applications", "update") || hasAccess(currentUser, "users", "update");
  const canDelete = hasAccess(currentUser, "applications", "delete");

  const notify = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3500);
  };

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((a) => {
      if (periodFilter === "LEGACY") {
        if (a.periodId) return false;
      } else if (periodFilter !== "ALL") {
        if (String(a.periodId) !== String(periodFilter)) return false;
      }
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (q) {
        const hit =
          (a.fullName || "").toLowerCase().includes(q) ||
          (a.email || "").toLowerCase().includes(q) ||
          (a.npm || "").toLowerCase().includes(q) ||
          (a.faculty || "").toLowerCase().includes(q) ||
          (a.period?.title || "").toLowerCase().includes(q) ||
          (a.period?.targetLabel || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [applications, periodFilter, statusFilter, searchQuery]);

  const handleOpenReview = (app) => {
    setTargetApp(app);
    setReviewNotes(app.reviewNotes || "");
    setReviewModal(true);
  };

  const handleReview = async (appId, status) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/applications/${appId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reviewNotes }),
      });

      const data = await res.json();
      if (res.ok) {
        setApplications((prev) => prev.map((a) => (a.id === appId ? data.application : a)));
        notify("success", `Status pendaftar diperbarui menjadi ${status}`);
        setReviewModal(false);
      } else {
        notify("error", data.error || "Gagal memperbarui status");
      }
    } catch {
      notify("error", "Terjadi kesalahan koneksi");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (filteredApplications.length === 0) {
      notify("error", "Tidak ada data pendaftar untuk diexport.");
      return;
    }

    const dynamicHeadersSet = new Set();
    filteredApplications.forEach((app) => {
      if (Array.isArray(app.answers)) {
        app.answers.forEach((ans) => {
          if (ans?.questionText) dynamicHeadersSet.add(ans.questionText);
        });
      }
    });
    const dynamicHeaders = Array.from(dynamicHeadersSet);

    const rows = filteredApplications.map((app) => {
      const base = {
        "Periode": app.period?.title || "Pendaftaran Awal (Legacy)",
        "Target Posisi": app.period?.targetLabel || "Member",
        "Nama Lengkap": app.fullName,
        "Email": app.email,
        "NPM": app.npm,
        "Fakultas / Prodi": app.faculty,
        "Pilihan Dept 1": app.departmentChoice1 || "-",
        "Pilihan Dept 2": app.departmentChoice2 || "-",
        "Motivasi": app.motivation || "-",
        "Status": app.status,
        "Catatan Reviewer": app.reviewNotes || "-",
        "Tanggal Daftar": new Date(app.appliedAt).toLocaleString("id-ID"),
      };

      dynamicHeaders.forEach((qText) => {
        const found = Array.isArray(app.answers)
          ? app.answers.find((a) => a?.questionText === qText)
          : null;
        let val = found?.answer;
        if (Array.isArray(val)) {
          val = val.map((item) => (typeof item === "object" && item?.url ? `${item.name || "File"} (${item.url})` : String(item))).join(", ");
        } else if (val && typeof val === "object" && val.url) {
          val = `${val.name || "File"} (${val.url})`;
        }
        base[qText] = val !== undefined && val !== null && val !== "" ? String(val) : "-";
      });

      return base;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Pendaftar");
    XLSX.writeFile(workbook, `Pendaftar_Oprec_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify("success", `${filteredApplications.length} data pendaftar berhasil diexport!`);
  };

  // Period Builder Handlers
  const handleOpenPeriodModal = (period = null) => {
    if (period) {
      setEditingPeriod(period);
      setPeriodForm({
        title: period.title || "",
        slug: period.slug || "",
        targetLabel: period.targetLabel || "Member",
        description: period.description || "",
        isPublished: period.isPublished ?? true,
        isDefault: Boolean(period.isDefault),
        allowDepartmentChoice: Boolean(period.allowDepartmentChoice),
        openAt: period.openAt ? formatJakartaISO(period.openAt) : "",
        closeAt: period.closeAt ? formatJakartaISO(period.closeAt) : "",
        maxApplicants: period.maxApplicants ? String(period.maxApplicants) : "",
        questions: Array.isArray(period.questions)
          ? period.questions.map((q, idx) => ({
              id: String(q.id || `q-${idx}`),
              type: q.type || "text",
              question: q.question || "",
              options: Array.isArray(q.options) ? q.options : [],
              required: Boolean(q.required),
              allowedTypes: Array.isArray(q.allowedTypes) && q.allowedTypes.length > 0 ? q.allowedTypes : ["all"],
              maxSizeMb: clampMaxUploadMb(q.maxSizeMb),
            }))
          : [],
      });
    } else {
      setEditingPeriod(null);
      setPeriodForm({
        ...EMPTY_PERIOD,
        isDefault: periods.length === 0,
        questions: EMPTY_PERIOD.questions.map((q) => ({ ...q, id: `q-${Date.now()}` })),
      });
    }
    setPeriodModal(true);
  };

  const addQuestion = () => {
    setPeriodForm((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "text",
          question: "",
          options: ["Opsi 1"],
          required: false,
          allowedTypes: ["all"],
          maxSizeMb: MAX_VERCEL_UPLOAD_MB,
        },
      ],
    }));
  };

  const updateQuestion = (idx, patch) => {
    setPeriodForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => (i === idx ? { ...q, ...patch } : q)),
    }));
  };

  const moveQuestion = (idx, dir) => {
    setPeriodForm((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.questions.length) return prev;
      const copy = [...prev.questions];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return { ...prev, questions: copy };
    });
  };

  const removeQuestion = (idx) => {
    setPeriodForm((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== idx),
    }));
  };

  const handleSavePeriod = async (e) => {
    e.preventDefault();
    if (!periodForm.title.trim()) {
      notify("error", "Judul periode wajib diisi.");
      return;
    }

    if (periodForm.openAt && periodForm.closeAt) {
      const op = parseJakartaDate(periodForm.openAt);
      const cl = parseJakartaDate(periodForm.closeAt);
      if (op && cl && op >= cl) {
        notify("error", "Jadwal tutup harus lebih lambat dari jadwal buka.");
        return;
      }
    }

    setIsLoading(true);
    const isEdit = Boolean(editingPeriod?.id);
    const url = isEdit ? `/api/recruitment-periods/${editingPeriod.id}` : "/api/recruitment-periods";
    const method = isEdit ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...periodForm,
          openAt: periodForm.openAt || null,
          closeAt: periodForm.closeAt || null,
          maxApplicants: periodForm.maxApplicants ? parseInt(periodForm.maxApplicants, 10) : null,
        }),
      });

      const data = await res.json();
      if (res.ok && data.period) {
        setPeriods((prev) => {
          const resetDefaults = data.period.isDefault
            ? prev.map((p) => (p.id === data.period.id ? p : { ...p, isDefault: false }))
            : prev;
          if (isEdit) {
            return resetDefaults.map((p) => (p.id === data.period.id ? data.period : p));
          }
          return [data.period, ...resetDefaults];
        });
        notify("success", isEdit ? "Periode pendaftaran diperbarui!" : "Periode pendaftaran baru dibuat!");
        setPeriodModal(false);
      } else {
        notify("error", data.error || "Gagal menyimpan periode");
      }
    } catch {
      notify("error", "Terjadi kesalahan koneksi");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeletePeriod = async () => {
    if (!deletePeriodTarget?.id) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/recruitment-periods/${deletePeriodTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setPeriods((prev) => prev.filter((p) => p.id !== deletePeriodTarget.id));
        setApplications((prev) =>
          prev.map((a) => (a.periodId === deletePeriodTarget.id ? { ...a, periodId: null, period: null } : a))
        );
        notify("success", "Periode dihapus. Data pendaftar lama tetap tersimpan.");
        setDeletePeriodTarget(null);
      } else {
        const data = await res.json().catch(() => ({}));
        notify("error", data.error || "Gagal menghapus periode");
      }
    } catch {
      notify("error", "Terjadi kesalahan koneksi");
    } finally {
      setIsLoading(false);
    }
  };

  const copyJoinLink = (slug) => {
    const url = `${window.location.origin}/join/${slug}`;
    navigator.clipboard.writeText(url);
    notify("success", `Link /join/${slug} disalin ke clipboard!`);
  };

  return (
    <div className="w-full relative space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-display font-black tracking-tighter mb-2 flex items-center gap-3 text-gray-900 dark:text-white">
            <ShieldCheck className="w-8 h-8 text-primary" />
            Pendaftaran & Seleksi (Oprec)
          </h1>
          <p className="text-gray-500 dark:text-white/50 max-w-2xl text-sm">
            Atur periode pendaftaran (Member, Staff, Director, Panitia), jadwal buka/tutup otomatis, dan pertanyaan dinamis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <a
            href="/join"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-white/80 hover:border-primary/40 transition-all"
          >
            <ExternalLink className="w-4 h-4 text-primary" />
            <span>Lihat Halaman /join</span>
          </a>

          {canCreate && (
            <button
              type="button"
              onClick={() => handleOpenPeriodModal()}
              className="inline-flex items-center gap-2 bg-primary text-[#050e0a] px-5 py-2.5 rounded-xl font-bold text-xs hover:bg-primary-focus transition-all shadow-[0_0_20px_rgba(16,185,129,0.25)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Periode Oprec</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1 bg-gray-100 dark:bg-white/[0.03] p-1 rounded-2xl border border-gray-200 dark:border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab("applicants")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === "applicants"
                ? "bg-white dark:bg-white/10 text-gray-900 dark:text-white shadow-sm"
                : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Daftar Pendaftar ({applications.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("periods")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === "periods"
                ? "bg-white dark:bg-white/10 text-gray-900 dark:text-white shadow-sm"
                : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Periode & Pertanyaan ({periods.length})</span>
          </button>
        </div>

        {activeTab === "applicants" && (
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 text-xs font-bold transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel ({filteredApplications.length})</span>
          </button>
        )}
      </div>

      {/* TAB 1: APPLICANTS */}
      {activeTab === "applicants" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white/50 dark:bg-white/[0.02] p-4 rounded-2xl border border-gray-200/60 dark:border-white/10">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-white/30" />
              <input
                type="text"
                placeholder="Cari nama, email, NPM, fakultas, atau posisi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl pl-9 pr-4 text-xs sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary/50"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white dark:bg-[#0d1c16] border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-900 dark:text-white focus:outline-none"
              >
                <option value="ALL">Semua Periode</option>
                {periods.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    [{p.targetLabel}] {p.title}
                  </option>
                ))}
                {applications.some((a) => !a.periodId) && (
                  <option value="LEGACY">Pendaftaran Awal (Tanpa Periode)</option>
                )}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white dark:bg-[#0d1c16] border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-900 dark:text-white focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="PENDING">PENDING</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>
          </div>

          {/* Applicants Table */}
          <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-3xl overflow-hidden shadow-lg">
            <div className="overflow-x-auto w-full">
              <table className="w-full min-w-[920px] text-left">
                <thead className="border-b border-gray-200/50 dark:border-white/10 bg-gray-50/50 dark:bg-white/[0.02]">
                  <tr>
                    {["Pendaftar", "Jalur / Periode", "NPM & Fakultas", "Tanggal", "Status", "Aksi"].map((h) => (
                      <th key={h} className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                  {filteredApplications.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-16 text-center">
                        <div className="flex flex-col items-center gap-3 text-gray-500 dark:text-white/40">
                          <ShieldCheck className="w-10 h-10" />
                          <p className="font-medium text-sm">Belum ada data pendaftar yang cocok</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredApplications.map((app) => (
                      <tr key={app.id} className="hover:bg-white/60 dark:hover:bg-white/[0.03] transition-all">
                        <td className="px-6 py-4">
                          <div className="text-sm font-bold text-gray-900 dark:text-white">{app.fullName}</div>
                          <div className="text-xs text-gray-500 dark:text-white/50">{app.email}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-black uppercase tracking-wider">
                              {app.period?.targetLabel || "Member"}
                            </span>
                            <span className="text-xs font-semibold text-gray-700 dark:text-white/80 line-clamp-1 max-w-[200px]">
                              {app.period?.title || "Pendaftaran Awal"}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-xs font-bold text-gray-700 dark:text-white/80">{app.npm}</div>
                          <div className="text-xs text-gray-500 dark:text-white/50">{app.faculty}</div>
                          {app.departmentChoice1 && (
                            <div className="text-[11px] text-primary font-semibold mt-0.5">
                              Minat: {app.departmentChoice1}
                              {app.departmentChoice2 ? ` / ${app.departmentChoice2}` : ""}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 text-xs text-gray-500 dark:text-white/50">
                          {new Date(app.appliedAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold border ${
                              app.status === "APPROVED"
                                ? "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/25"
                                : app.status === "REJECTED"
                                ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
                            }`}
                          >
                            {app.status}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <button
                            type="button"
                            onClick={() => handleOpenReview(app)}
                            className="h-8 px-3 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 text-xs font-bold transition-all cursor-pointer"
                          >
                            Detail & Tinjau
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RECRUITMENT PERIODS */}
      {activeTab === "periods" && (
        <div className="space-y-4">
          {periods.length === 0 ? (
            <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/60 dark:border-white/10 rounded-3xl p-12 text-center space-y-3">
              <Sparkles className="w-10 h-10 text-primary mx-auto" />
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Belum Ada Periode Oprec</h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-white/50 max-w-md mx-auto">
                Buat periode pendaftaran pertama (misal untuk Member, Staff, atau Director) dengan jadwal buka/tutup otomatis dan pertanyaan dinamis.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => handleOpenPeriodModal()}
                  className="mt-2 inline-flex items-center gap-2 bg-primary text-[#050e0a] px-5 py-2.5 rounded-xl font-bold text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Buat Periode Sekarang
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {periods.map((period) => {
                const badge = getAvailabilityBadge(period.availability?.state);
                return (
                  <div
                    key={period.id}
                    className="bg-white/60 dark:bg-white/[0.02] border border-gray-200/70 dark:border-white/10 rounded-3xl p-6 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px] font-black uppercase tracking-wider">
                            {period.targetLabel}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-md border text-[10px] font-bold uppercase ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {period.isDefault && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 text-[10px] font-bold">
                              Utama (/join)
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold text-gray-500 dark:text-white/50">
                          {period.applicantCount}
                          {period.maxApplicants ? ` / ${period.maxApplicants}` : ""} pendaftar
                        </span>
                      </div>

                      <div>
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{period.title}</h3>
                        {period.description && (
                          <p className="text-xs text-gray-500 dark:text-white/60 mt-1 line-clamp-2">{period.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-3 text-[11px] text-gray-500 dark:text-white/55 pt-1">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-primary" />
                          Buka: {period.openAt ? `${formatJakartaDisplay(period.openAt)} WIB` : "Langsung"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-primary" />
                          Tutup: {period.closeAt ? `${formatJakartaDisplay(period.closeAt)} WIB` : "Tanpa batas"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-gray-600 dark:text-white/70">
                        <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-white/5">
                          {(period.questions || []).length} pertanyaan dinamis
                        </span>
                        {period.allowDepartmentChoice && (
                          <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400">
                            Pilihan Dept/Divisi aktif
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-gray-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyJoinLink(period.slug)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-xs font-bold text-gray-700 dark:text-white/80 transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin /join/{period.slug}</span>
                        </button>
                        <a
                          href={`/join/${period.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-primary/15 text-gray-600 dark:text-white/70 hover:text-primary transition-colors"
                          title="Buka formulir"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>

                      <div className="flex items-center gap-2">
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => handleOpenPeriodModal(period)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeletePeriodTarget(period)}
                            className="p-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 transition-colors cursor-pointer"
                            title="Hapus periode"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* REVIEW APPLICANT MODAL */}
      <AnimatePresence>
        {reviewModal && targetApp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setReviewModal(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-white dark:bg-[#0a1612] border border-gray-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-gray-200 dark:border-white/10 flex items-center justify-between bg-gray-50/50 dark:bg-white/[0.02]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase">
                      {targetApp.period?.targetLabel || "Member"}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-white/50">
                      {targetApp.period?.title || "Pendaftaran Awal"}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white mt-1">{targetApp.fullName}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewModal(false)}
                  className="text-gray-400 hover:text-gray-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1 space-y-5">
                <div className="p-4 bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-gray-400 font-bold">Email</div>
                    <div className="font-semibold text-gray-900 dark:text-white">{targetApp.email}</div>
                  </div>
                  <div>
                    <div className="text-gray-400 font-bold">NPM / NIM</div>
                    <div className="font-semibold text-gray-900 dark:text-white">{targetApp.npm}</div>
                  </div>
                  <div>
                    <div className="text-gray-400 font-bold">Fakultas / Prodi</div>
                    <div className="font-semibold text-gray-900 dark:text-white">{targetApp.faculty}</div>
                  </div>
                  <div>
                    <div className="text-gray-400 font-bold">Tanggal Daftar</div>
                    <div className="font-semibold text-gray-900 dark:text-white">
                      {new Date(targetApp.appliedAt).toLocaleString("id-ID")}
                    </div>
                  </div>
                  {targetApp.departmentChoice1 && (
                    <div className="sm:col-span-2 pt-2 border-t border-gray-200 dark:border-white/10">
                      <div className="text-gray-400 font-bold">Pilihan Departemen / Divisi</div>
                      <div className="font-semibold text-primary mt-0.5">
                        1. {targetApp.departmentChoice1}
                        {targetApp.departmentChoice2 ? `   |   2. ${targetApp.departmentChoice2}` : ""}
                      </div>
                    </div>
                  )}
                </div>

                {targetApp.motivation && (
                  <div>
                    <h4 className="text-[10px] font-black tracking-widest text-gray-400 uppercase mb-1.5">Motivasi</h4>
                    <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-white whitespace-pre-wrap">
                      {targetApp.motivation}
                    </div>
                  </div>
                )}

                {Array.isArray(targetApp.answers) && targetApp.answers.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-black tracking-widest text-gray-400 uppercase">Jawaban Pertanyaan</h4>
                    {targetApp.answers.map((ans, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 space-y-1.5"
                      >
                        <div className="text-xs font-bold text-gray-500 dark:text-white/60">
                          {ans.questionText || `Pertanyaan #${idx + 1}`}
                        </div>
                        <div className="text-sm text-gray-900 dark:text-white whitespace-pre-wrap">
                          {ans.type === "file" && ans.answer?.url ? (
                            <a
                              href={ans.answer.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary font-bold text-xs hover:bg-primary/20"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>{ans.answer.name || "Lihat Berkas"}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : Array.isArray(ans.answer) ? (
                            ans.answer.join(", ") || "-"
                          ) : (
                            String(ans.answer || "-")
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {canUpdate && (
                  <div>
                    <label className="block text-[10px] font-black tracking-widest text-gray-400 uppercase mb-1.5">
                      Catatan Reviewer (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Misal: cocok di Divisi R&D, jadwalkan wawancara..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary/50"
                    />
                  </div>
                )}
              </div>

              <div className="p-5 border-t border-gray-200 dark:border-white/10 flex flex-wrap justify-between gap-2 bg-gray-50/50 dark:bg-white/[0.02] shrink-0">
                <button
                  type="button"
                  onClick={() => setReviewModal(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-gray-500 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/10 text-xs cursor-pointer"
                >
                  Tutup
                </button>
                {canUpdate && (
                  <div className="flex flex-wrap gap-2">
                    {targetApp.status !== "PENDING" && (
                      <button
                        type="button"
                        onClick={() => handleReview(targetApp.id, "PENDING")}
                        disabled={isLoading}
                        className="px-4 py-2 rounded-xl font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 text-xs cursor-pointer"
                      >
                        Reset Pending
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleReview(targetApp.id, "REJECTED")}
                      disabled={isLoading}
                      className="px-4 py-2 rounded-xl font-bold bg-red-500 text-white hover:bg-red-600 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" /> Tolak
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(targetApp.id, "APPROVED")}
                      disabled={isLoading}
                      className="px-4 py-2 rounded-xl font-bold bg-primary text-[#050e0a] hover:bg-primary-focus text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Terima
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PERIOD BUILDER MODAL */}
      <AnimatePresence>
        {periodModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPeriodModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              className="relative w-full max-w-3xl bg-white dark:bg-[#0a1612] border border-gray-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              <div className="px-6 py-5 border-b border-gray-200 dark:border-white/10 flex items-center justify-between bg-gray-50/50 dark:bg-white/[0.02]">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  {editingPeriod ? "Edit Periode Pendaftaran" : "Buat Periode Pendaftaran Baru"}
                </h2>
                <button
                  type="button"
                  onClick={() => setPeriodModal(false)}
                  className="text-gray-400 hover:text-gray-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSavePeriod} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-6 overflow-y-auto space-y-6 flex-1">
                  {/* Basic Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-gray-700 dark:text-white/80 mb-1.5">
                        Nama Periode / Jalur Pendaftaran *
                      </label>
                      <input
                        type="text"
                        required
                        value={periodForm.title}
                        onChange={(e) => setPeriodForm((prev) => ({ ...prev, title: e.target.value }))}
                        placeholder="Misal: Open Recruitment Staff 2026/2027"
                        className="w-full h-11 px-4 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-white/80 mb-1.5">
                        Target Posisi / Role *
                      </label>
                      <input
                        type="text"
                        required
                        value={periodForm.targetLabel}
                        onChange={(e) => setPeriodForm((prev) => ({ ...prev, targetLabel: e.target.value }))}
                        placeholder="Member / Staff / Director"
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary"
                      />
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {TARGET_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setPeriodForm((prev) => ({ ...prev, targetLabel: preset }))}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                              periodForm.targetLabel === preset
                                ? "bg-primary/15 border-primary/40 text-primary"
                                : "bg-gray-100 dark:bg-white/5 border-transparent text-gray-500 dark:text-white/60"
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-white/80 mb-1.5">
                        Slug URL (/join/...)
                      </label>
                      <input
                        type="text"
                        value={periodForm.slug}
                        onChange={(e) => setPeriodForm((prev) => ({ ...prev, slug: e.target.value }))}
                        placeholder="Otomatis dari judul jika kosong"
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-sm font-mono text-gray-900 dark:text-white focus:outline-none focus:border-primary"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-gray-700 dark:text-white/80 mb-1.5">
                        Deskripsi Singkat
                      </label>
                      <textarea
                        rows={2}
                        value={periodForm.description}
                        onChange={(e) => setPeriodForm((prev) => ({ ...prev, description: e.target.value }))}
                        placeholder="Jelaskan syarat umum, manfaat, atau info jalur pendaftaran ini..."
                        className="w-full p-3 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  {/* Schedule & Quota */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 space-y-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-white/60 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-primary" />
                      <span>Jadwal Buka/Tutup Otomatis (WIB) & Kuota</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-white/70 mb-1">
                          Jadwal Dibuka (Opsional)
                        </label>
                        <DateTimePicker24
                          value={periodForm.openAt}
                          onChange={(val) => setPeriodForm((prev) => ({ ...prev, openAt: val }))}
                          placeholder="Langsung buka"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-white/70 mb-1">
                          Jadwal Ditutup (Opsional)
                        </label>
                        <DateTimePicker24
                          value={periodForm.closeAt}
                          onChange={(val) => setPeriodForm((prev) => ({ ...prev, closeAt: val }))}
                          placeholder="Tanpa batas tutup"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-white/70 mb-1">
                          Kuota Maksimal (Opsional)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={periodForm.maxApplicants}
                          onChange={(e) => setPeriodForm((prev) => ({ ...prev, maxApplicants: e.target.value }))}
                          placeholder="Tidak dibatasi"
                          className="w-full h-11 px-3 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-gray-700 dark:text-white/80">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={periodForm.isPublished}
                          onChange={(e) => setPeriodForm((prev) => ({ ...prev, isPublished: e.target.checked }))}
                          className="rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <span>Publikasikan (Nonaktifkan untuk simpan sebagai Draf)</span>
                      </label>

                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={periodForm.isDefault}
                          onChange={(e) => setPeriodForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
                          className="rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <span>Jadikan Utama di /join</span>
                      </label>

                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={periodForm.allowDepartmentChoice}
                          onChange={(e) => setPeriodForm((prev) => ({ ...prev, allowDepartmentChoice: e.target.checked }))}
                          className="rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <span>Aktifkan Pilihan Departemen & Divisi (Cocok untuk Staff/Director)</span>
                      </label>
                    </div>
                  </div>

                  {/* Dynamic Questions Builder */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                          Pertanyaan Tambahan ({periodForm.questions.length})
                        </h3>
                        <p className="text-[11px] text-gray-500 dark:text-white/50">
                          Nama Lengkap, Email, NPM, dan Fakultas selalu tampil otomatis di awal formulir.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={addQuestion}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/15 hover:bg-primary/25 text-primary text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> Tambah Pertanyaan
                      </button>
                    </div>

                    {periodForm.questions.length === 0 ? (
                      <div className="p-6 rounded-2xl border border-dashed border-gray-300 dark:border-white/15 text-center text-xs text-gray-500 dark:text-white/40">
                        Belum ada pertanyaan tambahan. Klik &quot;Tambah Pertanyaan&quot; untuk menambahkan esai, pilihan, atau upload berkas.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {periodForm.questions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-black uppercase tracking-wider text-primary">
                                Pertanyaan #{idx + 1}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => moveQuestion(idx, -1)}
                                  disabled={idx === 0}
                                  className="p-1.5 rounded-lg bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 disabled:opacity-30 cursor-pointer"
                                  title="Geser naik"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveQuestion(idx, 1)}
                                  disabled={idx === periodForm.questions.length - 1}
                                  className="p-1.5 rounded-lg bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 disabled:opacity-30 cursor-pointer"
                                  title="Geser turun"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeQuestion(idx)}
                                  className="p-1.5 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                                  title="Hapus pertanyaan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="sm:col-span-2">
                                <input
                                  type="text"
                                  required
                                  value={q.question}
                                  onChange={(e) => updateQuestion(idx, { question: e.target.value })}
                                  placeholder="Tulis pertanyaan..."
                                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-primary"
                                />
                              </div>
                              <div>
                                <select
                                  value={q.type}
                                  onChange={(e) => {
                                    const nextType = e.target.value;
                                    updateQuestion(idx, {
                                      type: nextType,
                                      options: ["radio", "checkbox", "select"].includes(nextType) && q.options.length === 0
                                        ? ["Opsi 1", "Opsi 2"]
                                        : q.options,
                                    });
                                  }}
                                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#0d1c16] border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-900 dark:text-white"
                                >
                                  {QUESTION_TYPES.map((t) => (
                                    <option key={t.value} value={t.value}>
                                      {t.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {["radio", "checkbox", "select"].includes(q.type) && (
                              <div className="space-y-2 pl-2 border-l-2 border-primary/30">
                                <div className="text-[11px] font-bold text-gray-500 dark:text-white/60">Pilihan Jawaban:</div>
                                {(q.options || []).map((opt, optIdx) => (
                                  <div key={optIdx} className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={(e) => {
                                        const next = [...q.options];
                                        next[optIdx] = e.target.value;
                                        updateQuestion(idx, { options: next });
                                      }}
                                      placeholder={`Opsi ${optIdx + 1}`}
                                      className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-xs text-gray-900 dark:text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => updateQuestion(idx, { options: q.options.filter((_, i) => i !== optIdx) })}
                                      disabled={q.options.length <= 1}
                                      className="p-1.5 text-red-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => updateQuestion(idx, { options: [...(q.options || []), `Opsi ${(q.options?.length || 0) + 1}`] })}
                                  className="text-xs font-bold text-primary hover:underline cursor-pointer"
                                >
                                  + Tambah Opsi
                                </button>
                              </div>
                            )}

                            {q.type === "file" && (
                              <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex flex-wrap items-center gap-3 text-xs">
                                <UploadCloud className="w-4 h-4 text-primary shrink-0" />
                                <select
                                  value={q.allowedTypes?.[0] || "all"}
                                  onChange={(e) => updateQuestion(idx, { allowedTypes: [e.target.value] })}
                                  className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#0d1c16] border border-gray-200 dark:border-white/15 text-xs font-semibold text-gray-900 dark:text-white"
                                >
                                  <option value="all">Semua Format</option>
                                  {Object.values(FILE_TYPE_CONFIG).map((cfg) => (
                                    <option key={cfg.id} value={cfg.id}>
                                      {cfg.label}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={q.maxSizeMb || MAX_VERCEL_UPLOAD_MB}
                                  onChange={(e) => updateQuestion(idx, { maxSizeMb: clampMaxUploadMb(e.target.value) })}
                                  className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#0d1c16] border border-gray-200 dark:border-white/15 text-xs font-semibold text-gray-900 dark:text-white"
                                >
                                  {[1, 2, 3, 4].map((mb) => (
                                    <option key={mb} value={mb}>
                                      Maks. {mb} MB
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <div className="flex justify-end">
                              <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-white/70 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(q.required)}
                                  onChange={(e) => updateQuestion(idx, { required: e.target.checked })}
                                  className="rounded border-gray-300 text-primary focus:ring-primary"
                                />
                                <span>Wajib Diisi</span>
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-gray-200 dark:border-white/10 flex justify-end gap-3 bg-gray-50/50 dark:bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => setPeriodModal(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-gray-600 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-focus text-[#050e0a] text-xs font-bold cursor-pointer"
                  >
                    {isLoading ? "Menyimpan..." : editingPeriod ? "Simpan Perubahan" : "Terbitkan Periode"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE PERIOD CONFIRM */}
      <AnimatePresence>
        {deletePeriodTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeletePeriodTarget(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-md bg-white dark:bg-[#0a1612] border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Hapus Periode Pendaftaran?</h3>
              <p className="text-xs text-gray-500 dark:text-white/60 leading-relaxed">
                Periode <strong>{deletePeriodTarget.title}</strong> akan dihapus. Data pendaftar yang sudah masuk sebelumnya tetap aman tersimpan di tab Daftar Pendaftar.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletePeriodTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleDeletePeriod}
                  disabled={isLoading}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-red-500 hover:bg-red-600 text-white cursor-pointer"
                >
                  {isLoading ? "Menghapus..." : "Hapus"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Toast */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className={`fixed bottom-6 right-6 z-[70] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl border backdrop-blur-md ${
              notification.type === "success"
                ? "bg-green-500/15 border-green-500/30 text-green-600 dark:text-green-400"
                : "bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400"
            }`}
          >
            {notification.type === "success" ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
            <span className="font-semibold text-xs">{notification.message}</span>
            <button type="button" onClick={() => setNotification(null)} className="ml-2 opacity-60 hover:opacity-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
