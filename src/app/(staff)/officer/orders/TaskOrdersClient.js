"use client";

import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { 
  ClipboardCheck, Clock, CheckCircle2, AlertCircle, Plus, Search, 
  Filter, ExternalLink, User, Star, ArrowRight, Share2, Eye, 
  Calendar, Sparkles, Send, Trash2, Edit3, X, ChevronRight, 
  Layers, MessageSquare, Check, ArrowUpRight, FolderKanban,
  FileCheck, HelpCircle, Loader2, ArrowLeft, RefreshCw,
  Inbox, Globe, ListFilter, Phone, ShieldCheck
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { 
  createTaskOrder, 
  assignCreativePic, 
  updateCreativeProgress, 
  reviewAccTaskOrder, 
  forwardToSosmed, 
  publishTaskOrder, 
  deleteTaskOrder 
} from "@/app/actions/taskOrderActions";

// Common task types across all departments in SRE
const TASK_TYPES = [
  // Media, Desain & Publikasi
  "SRE Insight",
  "Feed Instagram (Single / Carousel)",
  "Story Instagram / Broadcast",
  "Poster Event / Webinar",
  "Banner & Background Zoom",
  "Video Reels / TikTok",
  "Dokumentasi & Liputan Acara",
  // Administrasi, HR & Legal
  "Pembuatan Sertifikat / SK",
  "Surat Undangan / Permohonan",
  "MoU / Kerjasama Eksternal",
  "Penyusunan Proposal / LPJ",
  // Keuangan & Operasional
  "Pengajuan Anggaran / Dana Kegiatan",
  "Klaim Reimbursement / Nota Bayar",
  "Peminjaman Inventaris / Logistik",
  "Merchandise / Apparel Organisasi",
  // Riset & Akademik
  "Kajian Riset & Analisis Materi",
  "Materi Workshop / Training"
];

// Status badge helper
const STATUS_CONFIG = {
  PENDING_ASSIGN: {
    label: "Menunggu PIC",
    bg: "bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/25",
    dot: "bg-amber-500"
  },
  IN_PROGRESS: {
    label: "Dalam Pengerjaan",
    bg: "bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/25",
    dot: "bg-blue-500"
  },
  WAITING_ACC: {
    label: "Menunggu Review",
    bg: "bg-purple-500/10 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500/25",
    dot: "bg-purple-500"
  },
  REVISION: {
    label: "Perlu Revisi",
    bg: "bg-rose-500/10 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/25",
    dot: "bg-rose-500"
  },
  ACC_COMPLETED: {
    label: "Selesai (Di-ACC)",
    bg: "bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    dot: "bg-emerald-500"
  },
  FORWARDED_TO_SOSMED: {
    label: "Antrean Publikasi",
    bg: "bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border-indigo-500/25",
    dot: "bg-indigo-500"
  },
  PUBLISHED: {
    label: "Selesai Penuh",
    bg: "bg-teal-500/10 dark:bg-teal-500/20 text-teal-600 dark:text-teal-400 border-teal-500/25",
    dot: "bg-teal-500"
  },
  CANCELLED: {
    label: "Dibatalkan",
    bg: "bg-slate-500/10 dark:bg-slate-500/20 text-slate-600 dark:text-slate-400 border-slate-500/25",
    dot: "bg-slate-500"
  }
};

export default function TaskOrdersClient({
  initialOrders = [],
  currentUser = {},
  departments = [],
  staffUsers = [],
  supervisors = [],
}) {
  const { t, language } = useLanguage();
  const [orders, setOrders] = useState(initialOrders);
  const [activeTab, setActiveTab] = useState("inbox"); // 'inbox' | 'outbox' | 'all'
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");

  // Modals & Drawers state
  const [mounted, setMounted] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createTaskType, setCreateTaskType] = useState(TASK_TYPES[0]);
  const [isManualTaskType, setIsManualTaskType] = useState(false);
  const [customTaskTypeText, setCustomTaskTypeText] = useState("");
  const [selectedSupervisorIds, setSelectedSupervisorIds] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [successToast, setSuccessToast] = useState("");

  // Cascading Parent (Department) -> Child (Division) states for Target
  const defaultTargetDept = departments.find(d => d.code === "MNC" || d.name?.toLowerCase().includes("media"))?.id || departments[0]?.id || "";
  const [targetDeptId, setTargetDeptId] = useState(String(defaultTargetDept || ""));
  const [targetDivId, setTargetDivId] = useState("");
  const [createPicUserId, setCreatePicUserId] = useState("");

  // Cascading Parent -> Child for Requester (fallback if user account has no assigned department)
  const [fromDeptId, setFromDeptId] = useState(currentUser?.departmentId ? String(currentUser.departmentId) : (departments[0]?.id ? String(departments[0]?.id) : ""));
  const [fromDivId, setFromDivId] = useState(currentUser?.divisionId ? String(currentUser.divisionId) : "");

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll when modal or drawer is open so the background page NEVER scrolls
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isCreateModalOpen || selectedOrder) {
      const originalStyle = window.getComputedStyle(document.body).overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalStyle;
      };
    }
  }, [isCreateModalOpen, selectedOrder]);

  const openCreateModal = () => {
    setCreateTaskType(TASK_TYPES[0]);
    setIsManualTaskType(false);
    setCustomTaskTypeText("");
    setCreatePicUserId("");
    setSelectedSupervisorIds([]);
    setFormError("");
    const initialTarget = departments.find(d => d.code === "MNC" || d.name?.toLowerCase().includes("media"))?.id || departments[0]?.id || "";
    setTargetDeptId(String(initialTarget || ""));
    setTargetDivId("");
    if (!currentUser?.departmentId) {
      setFromDeptId(departments[0]?.id ? String(departments[0]?.id) : "");
      setFromDivId("");
    }
    setIsCreateModalOpen(true);
  };

  // Helper trigger toast
  const showToast = (msg) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(""), 4000);
  };

  // Find user's department & division
  const userDeptId = currentUser?.departmentId;
  const userDivId = currentUser?.divisionId;

  // Filtered orders according to Tab, Search, and Filters
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // 1. Tab filtering
      if (activeTab === "inbox") {
        // Incoming to my department (and division if specified)
        const matchDept = userDeptId && (order.targetDepartmentId === userDeptId || (order.isForwardedToSosmed && order.targetDepartmentId === userDeptId));
        const matchDiv = !userDivId || !order.targetDivisionId || order.targetDivisionId === userDivId || order.sosmedDivisionId === userDivId;
        if (!matchDept) return false;
      } else if (activeTab === "outbox") {
        // Outgoing from my department or requester is me
        const matchMe = order.requesterId === currentUser?.id;
        const matchDept = userDeptId && order.fromDepartmentId === userDeptId;
        if (!matchMe && !matchDept) return false;
      }

      // 2. Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = order.title?.toLowerCase().includes(query);
        const matchCode = order.ticketCode?.toLowerCase().includes(query);
        const matchType = order.taskType?.toLowerCase().includes(query);
        const matchNote = order.detailNote?.toLowerCase().includes(query);
        if (!matchTitle && !matchCode && !matchType && !matchNote) return false;
      }

      // 3. Task type filter
      if (selectedType !== "ALL" && order.taskType !== selectedType) {
        return false;
      }

      // 4. Status filter
      if (selectedStatus !== "ALL" && order.status !== selectedStatus) {
        return false;
      }

      return true;
    });
  }, [orders, activeTab, searchQuery, selectedType, selectedStatus, userDeptId, userDivId, currentUser?.id]);

  // Counts for summary metrics
  const metrics = useMemo(() => {
    const total = orders.length;
    const inbox = orders.filter(o => userDeptId && (o.targetDepartmentId === userDeptId || o.sosmedDivisionId === userDivId)).length;
    const outbox = orders.filter(o => o.requesterId === currentUser?.id || (userDeptId && o.fromDepartmentId === userDeptId)).length;
    const inProgress = orders.filter(o => o.status === "IN_PROGRESS").length;
    const waitingAcc = orders.filter(o => o.status === "WAITING_ACC").length;
    const readySosmed = orders.filter(o => o.status === "FORWARDED_TO_SOSMED").length;
    const completed = orders.filter(o => o.status === "ACC_COMPLETED" || o.status === "PUBLISHED").length;

    return { total, inbox, outbox, inProgress, waitingAcc, readySosmed, completed };
  }, [orders, userDeptId, userDivId, currentUser?.id]);

  // Localized status label helper
  const getStatusLabel = (statusKey) => {
    return t(`task_orders.status.${statusKey}`) || STATUS_CONFIG[statusKey]?.label || statusKey;
  };

  // Available task types for filter (built-in + any custom manual types in active orders)
  const filterTaskTypes = useMemo(() => {
    const list = [...TASK_TYPES];
    orders.forEach((o) => {
      if (o.taskType && !list.includes(o.taskType)) {
        list.push(o.taskType);
      }
    });
    return list;
  }, [orders]);

  // Dynamic child divisions based on selected Parent Target Department from DB
  const targetChildDivisions = useMemo(() => {
    if (!targetDeptId) return [];
    const found = departments.find(d => String(d.id) === String(targetDeptId));
    return found?.divisions || [];
  }, [departments, targetDeptId]);

  // Dynamic child divisions based on selected Parent Requester Department from DB
  const fromChildDivisions = useMemo(() => {
    if (!fromDeptId) return [];
    const found = departments.find(d => String(d.id) === String(fromDeptId));
    return found?.divisions || [];
  }, [departments, fromDeptId]);

  // Selected Target Department object
  const selectedTargetDept = useMemo(() => {
    return departments.find(d => String(d.id) === String(targetDeptId));
  }, [departments, targetDeptId]);

  // Available staff accounts filtered strictly by the chosen Target Department
  const availablePicUsers = useMemo(() => {
    if (!targetDeptId) return [];
    return staffUsers.filter(u => String(u.departmentId) === String(targetDeptId));
  }, [staffUsers, targetDeptId]);

  // Available supervisors for CC (Leadership e.g. Pres, VP, Director, Secretary, Treasurer)
  const allAvailableSupervisors = useMemo(() => {
    if (supervisors && supervisors.length > 0) return supervisors;
    return staffUsers.filter(u => 
      u.positionName?.toLowerCase().includes("president") || 
      u.positionName?.toLowerCase().includes("director") || 
      u.positionName?.toLowerCase().includes("secretary") ||
      u.positionName?.toLowerCase().includes("treasurer")
    );
  }, [supervisors, staffUsers]);

  // Handle Order Creation
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setFormError("");

    const fd = new FormData(e.currentTarget);
    const finalTaskType = isManualTaskType 
      ? customTaskTypeText.trim() 
      : (createTaskType === "MANUAL" ? customTaskTypeText.trim() : createTaskType);

    if (!finalTaskType) {
      setFormError("Silakan tentukan jenis tugas (pilih template atau ketik manual).");
      setActionLoading(false);
      return;
    }

    const finalTargetDeptId = targetDeptId || fd.get("targetDepartmentId");
    const finalFromDeptId = userDeptId || fromDeptId || fd.get("fromDepartmentId");

    if (!finalTargetDeptId) {
      setFormError("Silakan pilih Departemen Tujuan.");
      setActionLoading(false);
      return;
    }

    if (!finalFromDeptId) {
      setFormError("Silakan tentukan Departemen Asal (Pemohon).");
      setActionLoading(false);
      return;
    }

    const requesterPhone = fd.get("requesterPhone");
    if (!requesterPhone || !requesterPhone.trim()) {
      setFormError("Silakan masukkan Nomor WhatsApp / HP PIC Pemohon untuk koordinasi.");
      setActionLoading(false);
      return;
    }

    const payload = {
      title: fd.get("title"),
      taskType: finalTaskType,
      deadline: fd.get("deadline"),
      referenceUrl: fd.get("referenceUrl"),
      detailNote: fd.get("detailNote"),
      fromDepartmentId: finalFromDeptId,
      fromDivisionId: userDivId || fromDivId || null,
      targetDepartmentId: finalTargetDeptId,
      targetDivisionId: targetDivId || null,
      requesterPhone: requesterPhone.trim(),
      supervisorId: selectedSupervisorIds[0] || null,
      supervisorIds: selectedSupervisorIds,
    };

    const res = await createTaskOrder(payload);
    setActionLoading(false);

    if (res.success) {
      setOrders(prev => [res.data, ...prev]);
      setIsCreateModalOpen(false);
      setIsManualTaskType(false);
      setCustomTaskTypeText("");
      setCreateTaskType(TASK_TYPES[0]);
      setCreatePicUserId("");
      setSelectedSupervisorIds([]);
      showToast(`Order ${res.data.ticketCode} berhasil diajukan!`);
      // Auto open detail
      setSelectedOrder(res.data);
    } else {
      setFormError(res.error || "Gagal membuat order.");
    }
  };

  // Synchronize update back to local state
  const updateOrderInList = (updatedOrder) => {
    setOrders(prev => prev.map(o => o.id === updatedOrder.id ? { ...o, ...updatedOrder } : o));
    setSelectedOrder(prev => prev?.id === updatedOrder.id ? { ...prev, ...updatedOrder } : prev);
  };

  return (
    <div className="w-full relative space-y-8 select-none transition-colors duration-500 pb-20">
      {/* Toast Notification (Officer Style Portal) */}
      {mounted && typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {successToast && (
            <motion.div 
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              className="fixed top-6 right-6 z-[99999] px-4 sm:px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold border backdrop-blur-xl bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#071a12]"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{successToast}</span>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Background Ambience (Officer SRE Glow) */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-emerald-500/10 dark:bg-emerald-500/5 rounded-full blur-[120px] pointer-events-none mix-blend-multiply dark:mix-blend-screen" />
      <div className="absolute top-40 left-10 w-[350px] h-[350px] bg-teal-500/5 dark:bg-teal-500/5 rounded-full blur-[100px] pointer-events-none" />

      {/* Modern Header Section (Officer Standard) */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="bg-white dark:bg-[#08120e] border border-slate-200 dark:border-white/5 rounded-xl p-5 sm:p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between relative overflow-hidden shadow-xl dark:shadow-2xl gap-6"
      >
        <div className="absolute -left-16 -top-16 w-48 h-48 rounded-full bg-emerald-500/20 dark:bg-emerald-500/10 blur-[50px] pointer-events-none" />

        <div className="relative z-10 flex-1">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-emerald-500 uppercase tracking-widest">
              {t("task_orders.badge") || "RE-Task & Delegasi"}
            </span>
            {currentUser?.departmentName && (
              <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300">
                {currentUser.departmentName}{currentUser.divisionName ? ` • Divisi ${currentUser.divisionName}` : ""}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-display font-black tracking-tighter text-slate-900 dark:text-white leading-tight">
            {t("task_orders.title_main") || "Delegasi Tugas & Order Divisi"} <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400">
              {t("task_orders.title_sre") || "SRE UPN Veteran Jawa Timur"}
            </span>
          </h1>
          <p className="text-slate-500 dark:text-white/60 text-xs sm:text-sm md:text-base font-medium mt-3 max-w-xl leading-relaxed">
            {t("task_orders.desc") || "Pusat permohonan kerja, penugasan delegasi antar-departemen, tracking progres pengerjaan, review & persetujuan (ACC), hingga koordinasi lintas divisi organisasi."}
          </p>
        </div>

        <div className="relative z-10 w-full md:w-auto flex items-center gap-3">
          <button
            onClick={openCreateModal}
            className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs md:text-sm tracking-wider uppercase shadow-[0_4px_20px_rgba(16,185,129,0.35)] hover:shadow-[0_6px_25px_rgba(16,185,129,0.5)] hover:scale-[1.02] active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{t("task_orders.btn_create") || "Buat Order Baru"}</span>
          </button>
        </div>
      </motion.div>

      {/* KPI Stats Grid (Officer Card Design) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4">
        {/* Card 1: Tugas Masuk */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white/70 dark:bg-[#08120e]/70 backdrop-blur-xl border border-slate-200/80 dark:border-white/5 rounded-xl p-4 sm:p-5 shadow-sm hover:border-blue-500/30 transition-all flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">
              {t("task_orders.kpi_inbox") || "Tugas Masuk"}
            </span>
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-blue-500/10 text-blue-500 border border-blue-500/20 flex items-center justify-center shrink-0">
              <Inbox className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white">
              {metrics.inbox}
            </span>
            <span className="text-[11px] md:text-xs text-blue-500 font-bold">{t("task_orders.unit_tickets") || "Tiket"}</span>
          </div>
        </motion.div>

        {/* Card 2: Permintaan Saya */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white/70 dark:bg-[#08120e]/70 backdrop-blur-xl border border-slate-200/80 dark:border-white/5 rounded-xl p-4 sm:p-5 shadow-sm hover:border-emerald-500/30 transition-all flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">
              {t("task_orders.kpi_outbox") || "Pengajuan Saya"}
            </span>
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <Send className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white">
              {metrics.outbox}
            </span>
            <span className="text-[11px] md:text-xs text-emerald-500 font-bold">{t("task_orders.unit_tickets") || "Tiket"}</span>
          </div>
        </motion.div>

        {/* Card 3: Pengerjaan */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="bg-white/70 dark:bg-[#08120e]/70 backdrop-blur-xl border border-slate-200/80 dark:border-white/5 rounded-xl p-4 sm:p-5 shadow-sm hover:border-amber-500/30 transition-all flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">
              {t("task_orders.kpi_in_progress") || "Sedang Dikerjakan"}
            </span>
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white">
              {metrics.inProgress}
            </span>
            <span className="text-[11px] md:text-xs text-amber-500 font-bold">{t("task_orders.unit_tickets") || "Tiket"}</span>
          </div>
        </motion.div>

        {/* Card 4: Menunggu ACC */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white/70 dark:bg-[#08120e]/70 backdrop-blur-xl border border-slate-200/80 dark:border-white/5 rounded-xl p-4 sm:p-5 shadow-sm hover:border-purple-500/30 transition-all flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">
              {t("task_orders.kpi_waiting_acc") || "Menunggu ACC"}
            </span>
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-purple-500/10 text-purple-500 border border-purple-500/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white">
              {metrics.waitingAcc}
            </span>
            <span className="text-[11px] md:text-xs text-purple-500 font-bold">{t("task_orders.unit_tickets") || "Tiket"}</span>
          </div>
        </motion.div>

        {/* Card 5: Siap / Tayang */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="col-span-2 sm:col-span-1 bg-white/70 dark:bg-[#08120e]/70 backdrop-blur-xl border border-slate-200/80 dark:border-white/5 rounded-xl p-4 sm:p-5 shadow-sm hover:border-teal-500/30 transition-all flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40">
              {t("task_orders.kpi_completed") || "Selesai Penuh"}
            </span>
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-teal-500/10 text-teal-500 border border-teal-500/20 flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white">
              {metrics.readySosmed + metrics.completed}
            </span>
            <span className="text-[11px] md:text-xs text-teal-500 font-bold">{t("task_orders.unit_tickets") || "Tiket"}</span>
          </div>
        </motion.div>
      </div>

      {/* Tabs & Filters Bar (Officer Pill Carousel Format) */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.3 }}
        className="w-full bg-white/60 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 rounded-xl p-2.5 md:p-3 backdrop-blur-xl shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        {/* Main Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
          <button
            type="button"
            onClick={() => setActiveTab("inbox")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs md:text-sm font-bold transition-all shrink-0 cursor-pointer ${
              activeTab === "inbox"
                ? "bg-emerald-500 text-slate-950 font-black shadow-[0_0_15px_rgba(16,185,129,0.35)] scale-[1.02]"
                : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-white/70 hover:bg-slate-200 dark:hover:bg-white/10 border border-transparent dark:border-white/5"
            }`}
          >
            <Inbox className="w-3.5 h-3.5 shrink-0" />
            <span>{t("task_orders.tab_inbox") || "Tugas Masuk Divisi"}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              activeTab === "inbox" ? "bg-black/20 text-slate-950" : "bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-white/40"
            }`}>
              {metrics.inbox}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("outbox")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs md:text-sm font-bold transition-all shrink-0 cursor-pointer ${
              activeTab === "outbox"
                ? "bg-emerald-500 text-slate-950 font-black shadow-[0_0_15px_rgba(16,185,129,0.35)] scale-[1.02]"
                : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-white/70 hover:bg-slate-200 dark:hover:bg-white/10 border border-transparent dark:border-white/5"
            }`}
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>{t("task_orders.tab_outbox") || "Pengajuan Keluar"}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              activeTab === "outbox" ? "bg-black/20 text-slate-950" : "bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-white/40"
            }`}>
              {metrics.outbox}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs md:text-sm font-bold transition-all shrink-0 cursor-pointer ${
              activeTab === "all"
                ? "bg-emerald-500 text-slate-950 font-black shadow-[0_0_15px_rgba(16,185,129,0.35)] scale-[1.02]"
                : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-white/70 hover:bg-slate-200 dark:hover:bg-white/10 border border-transparent dark:border-white/5"
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>{t("task_orders.tab_all") || "Semua Tiket Organisasi"}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              activeTab === "all" ? "bg-black/20 text-slate-950" : "bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-white/40"
            }`}>
              {metrics.total}
            </span>
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-white/30" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("task_orders.search_ph") || "Cari kode tiket / judul..."}
              className="w-full bg-slate-50 dark:bg-[#0a1610] border border-slate-200 dark:border-white/10 rounded-lg pl-10 pr-4 py-2 text-xs md:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all shadow-sm"
            />
          </div>

          {/* Type Filter */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="bg-slate-50 dark:bg-[#0a1610] border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 shadow-sm font-medium"
          >
            <option value="ALL">{t("task_orders.filter_all_types") || "Semua Jenis Tugas"}</option>
            {filterTaskTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-slate-50 dark:bg-[#0a1610] border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 shadow-sm font-medium"
          >
            <option value="ALL">{t("task_orders.filter_all_status") || "Semua Status"}</option>
            {Object.entries(STATUS_CONFIG).map(([k, cfg]) => (
              <option key={k} value={k}>{getStatusLabel(k)}</option>
            ))}
          </select>
        </div>
      </motion.div>

      {/* Orders List / Cards */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white/70 dark:bg-[#08120e]/70 backdrop-blur-xl rounded-xl border border-dashed border-slate-300 dark:border-white/10 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
            <FolderKanban className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800 dark:text-white">
            {activeTab === "inbox"
              ? (t("task_orders.empty.no_inbox_title") || "Tidak ada tugas masuk untuk departemen Anda")
              : activeTab === "outbox"
              ? (t("task_orders.empty.no_outbox_title") || "Belum ada tiket pengajuan dari Anda")
              : (t("task_orders.empty.no_match_title") || "Tiket tidak ditemukan")}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {activeTab === "inbox" 
              ? (t("task_orders.empty.no_inbox_desc") || "Departemen Anda belum menerima permohonan tugas dari divisi atau departemen lain saat ini.") 
              : activeTab === "outbox"
              ? (t("task_orders.empty.no_outbox_desc") || "Anda belum pernah mengajukan work order ke departemen lain. Klik tombol di bawah untuk membuat baru.")
              : (t("task_orders.empty.no_match_desc") || "Coba sesuaikan kata kunci pencarian atau ubah filter jenis tugas dan status yang dipilih.")}
          </p>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer shadow-[0_4px_15px_rgba(16,185,129,0.3)] transition-all mt-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("task_orders.btn_create") || "Buat Order Baru"}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filteredOrders.map((order) => {
            const stCfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING_ASSIGN;
            const isDeadlineNear = new Date(order.deadline) - new Date() < 2 * 24 * 60 * 60 * 1000 && order.status !== "PUBLISHED" && order.status !== "ACC_COMPLETED";

            return (
              <motion.div
                key={order.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white/70 dark:bg-[#08120e]/70 backdrop-blur-xl rounded-xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/5 shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all cursor-pointer group"
                onClick={() => setSelectedOrder(order)}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Info */}
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 font-mono">
                        {order.ticketCode}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        {order.taskType}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1.5 ${stCfg.bg}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${stCfg.dot}`} />
                        {getStatusLabel(order.status)}
                      </span>
                      {order.isAcc && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                          <Check className="w-3 h-3" /> {t("task_orders.card.acc_badge") || "ACC Pemohon"}
                        </span>
                      )}
                      {order.isForwardedToSosmed && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center gap-1">
                          <Share2 className="w-3 h-3" /> {t("task_orders.card.forward_badge") || "Estafet Sosmed"}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-emerald-500 transition-colors truncate">
                      {order.title}
                    </h3>

                    {/* Meta flow summary: Pemohon ➔ Target Pelaksana */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{t("task_orders.card.from") || "Dari"}: <strong className="text-slate-700 dark:text-slate-300">{order.fromDepartment?.name || "Pemohon"}{order.fromDivision?.name ? ` (${order.fromDivision.name})` : ""}</strong></span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{t("task_orders.card.target") || "Target"}: <strong className="text-slate-700 dark:text-slate-300">{order.targetDepartment?.name || "Pelaksana"}{order.targetDivision?.name ? ` (${order.targetDivision.name})` : ""}</strong></span>
                      <span>•</span>
                      <span className={isDeadlineNear ? "text-rose-500 font-bold" : ""}>
                        {t("task_orders.card.deadline") || "Deadline"}: {new Date(order.deadline).toLocaleDateString(language === "en" ? "en-US" : "id-ID", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    </div>
                  </div>

                  {/* Right: Progress & PIC Status */}
                  <div className="flex items-center gap-4 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-white/5">
                    {/* PIC Media Creative */}
                    <div className="text-right hidden sm:block">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">{t("task_orders.card.pic_handler") || "PIC Pelaksana"}</div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {order.creativePic?.name || <span className="text-amber-500 italic">{t("task_orders.card.not_assigned") || "Belum Ditunjuk"}</span>}
                      </div>
                    </div>

                    {/* Progress Bar Widget */}
                    <div className="w-24 sm:w-28 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                        <span>{t("task_orders.card.progress") || "Progres"}</span>
                        <span>{order.progressPercent}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div 
                          className="h-full bg-linear-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500" 
                          style={{ width: `${order.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* View Button */}
                    <div className="w-9 h-9 rounded-xl bg-slate-100 group-hover:bg-emerald-500/20 text-slate-600 dark:text-slate-300 group-hover:text-emerald-500 flex items-center justify-center transition-all">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ── CREATE ORDER MODAL (Centered Viewport Screen via Portal) ───────── */}
      {mounted && typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {isCreateModalOpen && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-hidden">
              {/* Screen Backdrop - Fixed Full Viewport */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsCreateModalOpen(false)}
                className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-md"
              />

              {/* Centered Modal Card - Fixed to Center of Viewport Screen */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.2 }}
                className="relative z-10 w-full max-w-2xl my-auto bg-white dark:bg-[#08120e] rounded-xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
              >
              {/* Modal Header */}
              <div className="flex items-center justify-between p-5 sm:p-6 border-b border-slate-200 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-yellow-400/20 text-yellow-500 flex items-center justify-center">
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{t("task_orders.modal_create.title") || "Buat Pengajuan Order Tugas Baru"}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("task_orders.modal_create.subtitle") || "Tiket tugas akan diteruskan ke departemen dan divisi tujuan untuk penugasan PIC."}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form Content */}
              <form onSubmit={handleCreateOrder} className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Task Type */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.modal_create.task_type") || "Jenis Tugas *"}</label>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isManualTaskType;
                          setIsManualTaskType(next);
                          if (next) {
                            setCreateTaskType("MANUAL");
                          } else {
                            setCreateTaskType(TASK_TYPES[0]);
                          }
                        }}
                        className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                      >
                        {isManualTaskType ? (
                          <>
                            <ListFilter className="w-3 h-3" />
                            <span>{t("task_orders.modal_create.btn_template") || "Pilih Template"}</span>
                          </>
                        ) : (
                          <>
                            <Edit3 className="w-3 h-3" />
                            <span>{t("task_orders.modal_create.btn_manual") || "Input Manual"}</span>
                          </>
                        )}
                      </button>
                    </div>

                    {!isManualTaskType ? (
                      <select
                        name="taskType"
                        value={createTaskType}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCreateTaskType(val);
                          if (val === "MANUAL") {
                            setIsManualTaskType(true);
                          }
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                      >
                        {TASK_TYPES.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                        <option value="MANUAL">Lainnya (Ketik Manual)...</option>
                      </select>
                    ) : (
                      <div className="space-y-1.5 animate-in fade-in duration-200">
                        <input
                          type="text"
                          value={customTaskTypeText}
                          onChange={(e) => setCustomTaskTypeText(e.target.value)}
                          placeholder={t("task_orders.modal_create.manual_ph") || "Ketik jenis tugas manual (misal: Booklet, Proposal Sponsorship, Teaser...)"}
                          required
                          autoFocus
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-emerald-500/50 dark:border-emerald-500/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 font-medium"
                        />
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{t("task_orders.modal_create.manual_active") || "Mode input manual aktif"}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setIsManualTaskType(false);
                              setCreateTaskType(TASK_TYPES[0]);
                            }}
                            className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                          >
                            {t("task_orders.modal_create.back_to_template") || "Kembali ke pilihan template"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Target Deadline */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.modal_create.deadline") || "Target Deadline *"}</label>
                    <input
                      type="date"
                      name="deadline"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                    />
                  </div>
                </div>

                {/* Title */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.modal_create.title_label") || "Judul Proyek / Kebutuhan *"}</label>
                  <input
                    type="text"
                    name="title"
                    required
                    placeholder={t("task_orders.modal_create.title_ph") || "Contoh: Pengajuan Anggaran Webinar, Desain Feed SRE Insight..."}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 font-medium"
                  />
                </div>

                {/* Pemohon (Otomatis dari Akun Login) & Kontak PIC Pemohon */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-bold">
                        <User className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{t("task_orders.modal_create.requester_label") || "PIC Pemohon (Akun Anda)"}</div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{currentUser?.name || "Akun Anda"}</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                            {currentUser?.departmentName || "Organisasi"}{currentUser?.divisionName ? ` • Divisi ${currentUser.divisionName}` : ""}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400 font-medium hidden sm:block">
                      Otomatis dari profil akun
                    </div>
                  </div>

                  {/* No WhatsApp / Telepon PIC Pemohon */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-white/5">
                    <label className="font-bold text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t("task_orders.modal_create.requester_phone") || "Nomor WhatsApp / HP PIC Pemohon *"}</span>
                    </label>
                    <input
                      type="tel"
                      name="requesterPhone"
                      required
                      placeholder={t("task_orders.modal_create.requester_phone_ph") || "Contoh: 081234567890 (Untuk koordinasi dengan departemen tujuan)"}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#0a1610] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 font-medium text-xs md:text-sm"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {t("task_orders.modal_create.requester_phone_hint") || "Nomor kontak aktif pemohon agar tim departemen pelaksana dapat menghubungi Anda secara langsung."}
                    </p>
                  </div>
                </div>

                {/* Destination Dept & Division (Cascading Parent -> Child from DB) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        {t("task_orders.modal_create.target_dept") || "Departemen Tujuan *"}
                      </label>
                      {targetChildDivisions.length > 0 && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          {targetChildDivisions.length} sub-divisi
                        </span>
                      )}
                    </div>
                    <select
                      name="targetDepartmentId"
                      required
                      value={targetDeptId}
                      onChange={(e) => {
                        const newDeptId = e.target.value;
                        setTargetDeptId(newDeptId);
                        setTargetDivId("");
                      }}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0a1610] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 font-medium"
                    >
                      <option value="">{t("task_orders.modal_create.target_dept_ph") || "Pilih Departemen Pelaksana"}</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name.includes(`(${d.code})`) ? d.name : `${d.name} (${d.code})`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Child: Divisi Spesifik (Filtered by Parent Department) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        {t("task_orders.modal_create.target_div") || "Divisi Spesifik (Opsional)"}
                      </label>
                      {targetDeptId && targetChildDivisions.length === 0 && (
                        <span className="text-[10px] text-slate-400 font-normal">
                          {t("task_orders.modal_create.target_div_none") || "Tanpa sub-divisi"}
                        </span>
                      )}
                    </div>
                    <select
                      name="targetDivisionId"
                      value={targetDivId}
                      onChange={(e) => {
                        setTargetDivId(e.target.value);
                      }}
                      disabled={!targetDeptId || targetChildDivisions.length === 0}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0a1610] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                    >
                      <option value="">
                        {!targetDeptId 
                          ? (t("task_orders.modal_create.target_div_select_dept_first") || "Pilih Departemen Terlebih Dahulu") 
                          : targetChildDivisions.length === 0 
                            ? (t("task_orders.modal_create.target_div_none") || "Semua / Tanpa Sub-Divisi") 
                            : (t("task_orders.modal_create.target_div_all") || "Semua Divisi / Belum Ditentukan")}
                      </option>
                      {targetChildDivisions.map((div) => (
                        <option key={div.id} value={div.id}>
                          {div.name}
                        </option>
                      ))}
                    </select>
                    {targetDeptId && targetChildDivisions.length === 0 && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {t("task_orders.modal_create.target_div_hint") || "Departemen ini menangani tugas terpusat tanpa pembagian sub-divisi."}
                      </p>
                    )}
                  </div>
                </div>

                {/* Tembusan / Laporan Pemantauan ke Atasan (Bisa Lebih dari 1) */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t("task_orders.modal_create.supervisor_label") || "Tembusan / Laporan Pemantauan ke Atasan (Bisa Lebih dari 1)"}</span>
                    </label>
                    {selectedSupervisorIds.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          {selectedSupervisorIds.length} {t("task_orders.modal_create.supervisor_selected") || "Dipilih"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedSupervisorIds([])}
                          className="text-[10px] text-rose-500 hover:underline cursor-pointer"
                        >
                          {t("task_orders.modal_create.supervisor_clear_all") || "Hapus Semua"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Selected Supervisors Chips */}
                  {selectedSupervisorIds.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedSupervisorIds.map((id) => {
                        const found = allAvailableSupervisors.find(s => String(s.id) === String(id)) || staffUsers.find(s => String(s.id) === String(id));
                        if (!found) return null;
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-500/25 animate-in fade-in zoom-in-95 duration-150"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                            <span>{found.name} ({found.positionName || "Pimpinan"})</span>
                            <button
                              type="button"
                              onClick={() => setSelectedSupervisorIds(prev => prev.filter(x => String(x) !== String(id)))}
                              className="p-0.5 rounded hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 hover:text-rose-500 transition-colors cursor-pointer"
                              title="Hapus tembusan"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic">
                      {t("task_orders.modal_create.supervisor_none_selected") || "Belum ada tembusan dipilih (opsional). Anda dapat memilih satu atau beberapa pimpinan untuk menerima tembusan email dan memantau tiket ini."}
                    </p>
                  )}

                  {/* Dropdown to add another supervisor */}
                  <div className="flex items-center gap-2">
                    <select
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val && !selectedSupervisorIds.includes(val)) {
                          setSelectedSupervisorIds(prev => [...prev, val]);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0a1610] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 font-medium text-xs cursor-pointer"
                    >
                      <option value="">
                        {t("task_orders.modal_create.supervisor_select_ph") || "+ Tambah Tembusan Pimpinan (Wakil Presiden / BPH)..."}
                      </option>
                      {allAvailableSupervisors
                        .filter(s => !selectedSupervisorIds.includes(String(s.id)))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            + {s.name} ({s.positionName || "Pimpinan"})
                          </option>
                        ))}
                    </select>
                  </div>

                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {t("task_orders.modal_create.supervisor_hint") || "Pimpinan yang dipilih akan menerima tembusan email (CC) dan dapat memantau status order ini secara langsung."}
                  </p>
                </div>

                {/* Reference Link */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.modal_create.ref_label") || "Link Referensi / Bahan (GDrive / Dokumen / Acuan)"}</label>
                  <input
                    type="url"
                    name="referenceUrl"
                    placeholder="https://drive.google.com/... atau https://pinterest.com/..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>

                {/* Detail Brief */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.modal_create.brief_label") || "Note / Detail Brief Pengerjaan *"}</label>
                  <textarea
                    name="detailNote"
                    required
                    rows={4}
                    placeholder={t("task_orders.modal_create.brief_ph") || "Tuliskan instruksi, spesifikasi, rincian kebutuhan..."}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-y leading-relaxed"
                  />
                </div>

                {/* Modal Footer */}
                <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-200 cursor-pointer"
                  >
                    {t("task_orders.modal_create.btn_cancel") || "Batal"}
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                  >
                    {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{t("task_orders.modal_create.btn_submit") || "Ajukan Order Tiket"}</span>
                  </button>
                </div>
              </form>
            </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* ── DETAIL & ACTION DRAWER (Rendered via Portal to document.body) ──── */}
      {mounted && typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {selectedOrder && (
            <OrderDetailModal
              order={selectedOrder}
              currentUser={currentUser}
              staffUsers={staffUsers}
              departments={departments}
              onClose={() => setSelectedOrder(null)}
              onUpdated={(updated) => updateOrderInList(updated)}
              onDeleted={(orderId) => {
                setOrders(prev => prev.filter(o => o.id !== orderId));
                setSelectedOrder(null);
                showToast("Order berhasil dihapus.");
              }}
              showToast={showToast}
              t={t}
              language={language}
            />
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ORDER DETAIL DRAWER MODAL (With the 4 Spreadsheet-Mapped Blocks)
 * ─────────────────────────────────────────────────────────────────────────────
 */
function OrderDetailModal({
  order,
  currentUser,
  staffUsers = [],
  departments = [],
  onClose,
  onUpdated,
  onDeleted,
  showToast,
  t,
  language = "id"
}) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Relational Labels
  const requesterDeptCode = order.fromDepartment?.code || order.fromDepartment?.name || "Pemohon";
  const requesterDeptName = order.fromDepartment?.name || requesterDeptCode;
  const requesterDivName = order.fromDivision?.name || "";
  const targetDeptCode = order.targetDepartment?.code || order.targetDepartment?.name || "Pelaksana";
  const targetDeptName = order.targetDepartment?.name || targetDeptCode;
  const targetDivName = order.targetDivision?.name || "";

  const relevantPicStaff = useMemo(() => {
    const targetStaff = staffUsers.filter(u => String(u.departmentId) === String(order.targetDepartmentId));
    const otherStaff = staffUsers.filter(u => String(u.departmentId) !== String(order.targetDepartmentId));
    return { target: targetStaff, others: otherStaff };
  }, [staffUsers, order.targetDepartmentId]);

  const relevantSosmedStaff = useMemo(() => {
    const mncDept = departments.find(d => d.code === "MNC" || d.name?.includes("Media"));
    const divStaff = staffUsers.filter(u => u.divisionName?.toLowerCase().includes("sosial") || u.divisionName?.toLowerCase().includes("social"));
    const deptStaff = staffUsers.filter(u => mncDept && String(u.departmentId) === String(mncDept.id) && !divStaff.some(s => s.id === u.id));
    const otherStaff = staffUsers.filter(u => !divStaff.some(s => s.id === u.id) && !deptStaff.some(s => s.id === u.id));
    return { divStaff, deptStaff, otherStaff };
  }, [staffUsers, departments]);

  // Form states for Block 2 (Pengerjaan Tim Pelaksana)
  const [picUserId, setPicUserId] = useState(order.creativePicId || "");
  const [picPhoneInput, setPicPhoneInput] = useState(order.creativePicPhone || "");
  const [progressPercent, setProgressPercent] = useState(order.progressPercent || 0);
  const [resultUrl, setResultUrl] = useState(order.resultUrl || "");
  const [creativeNote, setCreativeNote] = useState(order.creativeNote || "");

  // Form states for Block 3 (Review & Persetujuan Pemohon)
  const [revisionNote, setRevisionNote] = useState("");
  const [rating, setRating] = useState(order.satisfactionRating || 5);
  const [feedbackNote, setFeedbackNote] = useState(order.feedbackNote || "");
  const [showRevisionInput, setShowRevisionInput] = useState(false);

  // Form states for Block 4 (Forward to Sosmed)
  const [isForwarding, setIsForwarding] = useState(false);
  const [sosmedPicId, setSosmedPicId] = useState(order.sosmedPicId || "");
  const [postingSchedule, setPostingSchedule] = useState(order.postingSchedule ? new Date(order.postingSchedule).toISOString().split("T")[0] : "");
  const [finalCaption, setFinalCaption] = useState(order.finalCaption || "");

  // Publish state
  const [publishedUrlInput, setPublishedUrlInput] = useState(order.publishedUrl || "");

  // Sync internal state when order updates
  useEffect(() => {
    setPicUserId(order.creativePicId || "");
    setPicPhoneInput(order.creativePicPhone || "");
    setProgressPercent(order.progressPercent || 0);
    setResultUrl(order.resultUrl || "");
    setCreativeNote(order.creativeNote || "");
    setPublishedUrlInput(order.publishedUrl || "");
  }, [order]);

  // Role permissions check
  const isRequester = order.requesterId === currentUser?.id || (currentUser?.departmentId && order.fromDepartmentId === currentUser.departmentId);
  const isTargetHandler = currentUser?.departmentId && (order.targetDepartmentId === currentUser.departmentId || order.targetDivisionId === currentUser.divisionId);
  const isSosmedHandler = order.isForwardedToSosmed && (currentUser?.divisionName?.toLowerCase().includes("sosial") || currentUser?.departmentCode === "MNC");

  // 1. Assign PIC
  const handleAssignPic = async () => {
    if (!picUserId) return;
    setLoading(true);
    setErrorMsg("");
    const res = await assignCreativePic(order.id, picUserId, {
      phone: picPhoneInput.trim(),
    });
    setLoading(false);
    if (res.success) {
      onUpdated(res.data);
      showToast("PIC Pelaksana berhasil ditetapkan!");
    } else {
      setErrorMsg(res.error);
    }
  };

  // 2. Save Progress
  const handleSaveProgress = async (submitForReview = false) => {
    setLoading(true);
    setErrorMsg("");
    const res = await updateCreativeProgress(order.id, {
      progressPercent,
      resultUrl,
      creativeNote,
      submitForReview,
    });
    setLoading(false);
    if (res.success) {
      onUpdated(res.data);
      showToast(submitForReview ? "Draft hasil pengerjaan diajukan untuk review!" : "Progres pengerjaan disimpan.");
    } else {
      setErrorMsg(res.error);
    }
  };

  // 3. Review / ACC
  const handleReview = async (isApproved) => {
    setLoading(true);
    setErrorMsg("");
    const res = await reviewAccTaskOrder(order.id, {
      isApproved,
      revisionNote,
      satisfactionRating: rating,
      feedbackNote,
    });
    setLoading(false);
    if (res.success) {
      onUpdated(res.data);
      setShowRevisionInput(false);
      showToast(isApproved ? `Hasil pengerjaan disetujui (ACC) oleh ${requesterDeptCode}!` : `Catatan revisi telah dikirim ke tim pelaksana (${targetDeptCode}).`);
    } else {
      setErrorMsg(res.error);
    }
  };

  // 4. Forward to Sosmed
  const handleForwardToSosmed = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    // Find social media division under MNC
    const mncDept = departments.find(d => d.code === "MNC" || d.name?.includes("Media"));
    const sosmedDiv = mncDept?.divisions?.find(div => div.name?.toLowerCase().includes("sosial") || div.name?.toLowerCase().includes("social"));

    const res = await forwardToSosmed(order.id, {
      sosmedDivisionId: sosmedDiv?.id || null,
      sosmedPicId: sosmedPicId || null,
      postingSchedule,
      finalCaption,
    });
    setLoading(false);
    if (res.success) {
      onUpdated(res.data);
      setIsForwarding(false);
      showToast("Proyek berhasil diteruskan ke Divisi Sosial Media!");
    } else {
      setErrorMsg(res.error);
    }
  };

  // 5. Publish
  const handlePublish = async () => {
    if (!publishedUrlInput.trim()) {
      setErrorMsg("Tautan bukti postingan wajib diisi.");
      return;
    }
    setLoading(true);
    const res = await publishTaskOrder(order.id, { publishedUrl: publishedUrlInput });
    setLoading(false);
    if (res.success) {
      onUpdated(res.data);
      showToast("Konten telah berhasil ditayangkan / selesai!");
    } else {
      setErrorMsg(res.error);
    }
  };

  // 6. Delete
  const handleDelete = async () => {
    if (!confirm(t("task_orders.drawer.delete_confirm") || "Apakah Anda yakin ingin membatalkan/menghapus order ini?")) return;
    setLoading(true);
    const res = await deleteTaskOrder(order.id);
    setLoading(false);
    if (res.success) {
      onDeleted(order.id);
    } else {
      setErrorMsg(res.error);
    }
  };

  const stCfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING_ASSIGN;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-end overflow-hidden">
      {/* Screen Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm"
      />

      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="relative z-10 w-full max-w-3xl h-full bg-white dark:bg-[#08120e] border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col"
      >
        {/* Top Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-4 bg-slate-50 dark:bg-white/[0.02]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="px-3 py-1 rounded-xl text-xs font-black font-mono bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-white">
              {order.ticketCode}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border flex items-center gap-1.5 ${stCfg.bg}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${stCfg.dot}`} />
              {stCfg.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {(isRequester || currentUser?.roleName === "Super Admin") && (
              <button
                onClick={handleDelete}
                className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                title={t("task_orders.drawer.delete_title") || "Batalkan / Hapus Order"}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs text-slate-700 dark:text-slate-300">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Stepper Pipeline Tracker */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/8 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t("task_orders.drawer.timeline_title") || "Timeline Pipeline Estafet"}</div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className={order.status ? "text-emerald-500" : "text-slate-400"}>1. {t("task_orders.drawer.pipeline_brief") || "Brief"} ({requesterDeptCode})</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className={order.progressPercent > 0 ? "text-emerald-500" : "text-slate-400"}>2. {t("task_orders.drawer.pipeline_execution") || "Pengerjaan"} ({targetDeptCode})</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className={order.isAcc ? "text-emerald-500" : "text-slate-400"}>3. {t("task_orders.drawer.pipeline_review") || "Review & ACC"}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className={order.isForwardedToSosmed || order.status === "PUBLISHED" ? "text-emerald-500" : "text-slate-400"}>4. {t("task_orders.drawer.pipeline_handoff") || "Handoff / Publikasi"}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className={order.status === "PUBLISHED" ? "text-teal-400" : "text-slate-400"}>5. {t("task_orders.drawer.pipeline_done") || "Selesai"}</span>
            </div>
          </div>

          {/* ── BLOK 1: PENGANJUAN & BRIEF (Oleh Pemohon) ───────────────────── */}
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-500 flex items-center justify-center font-bold text-xs">1</span>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{t("task_orders.drawer.block1_title") || "Brief & Kebutuhan"} ({requesterDeptCode})</h4>
              </div>
              <span className="text-[11px] text-slate-400">
                {t("task_orders.drawer.block1_requested_by") || "Diajukan oleh"} {order.requester?.name} ({requesterDeptCode}{requesterDivName ? ` • Divisi ${requesterDivName}` : ""})
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-base font-black text-slate-900 dark:text-white">{order.title}</div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                  {order.taskType}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-white/10 font-bold text-slate-700 dark:text-slate-300">
                  {t("task_orders.drawer.block1_target_deadline") || "Target Deadline:"} {new Date(order.deadline).toLocaleDateString(language === "en" ? "en-US" : "id-ID", { day: "numeric", month: "long", year: "numeric" })}
                </span>
                {order.referenceUrl && (
                  <a
                    href={order.referenceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold flex items-center gap-1 transition-all"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>{t("task_orders.drawer.block1_ref_link") || "Buka Link Referensi"}</span>
                  </a>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/5 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t("task_orders.drawer.block1_note_title") || "Note / Detail Brief:"}</div>
              <p className="whitespace-pre-line leading-relaxed text-slate-800 dark:text-slate-200">
                {order.detailNote}
              </p>

              {/* PIC Pemohon Contact Info */}
              {order.requesterPhone && (
                <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400 font-medium">{t("task_orders.drawer.block1_contact") || "Kontak WhatsApp PIC Pemohon:"}</span>
                  <a
                    href={`https://wa.me/${order.requesterPhone.replace(/^0/, '62').replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs transition-colors"
                    title="Hubungi PIC Pemohon via WhatsApp"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{order.requesterPhone}</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                </div>
              )}

              {/* Tembusan Pemantauan Atasan (Bisa Lebih dari 1) */}
              {(order.supervisors?.length > 0 || order.supervisor) && (
                <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-1.5">
                  <span className="text-[11px] text-slate-400 font-medium">
                    {t("task_orders.drawer.block1_supervisor") || "Tembusan Pemantau:"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(order.supervisors?.length > 0 ? order.supervisors : [order.supervisor]).map((sup) => (
                      <span
                        key={sup.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold text-xs border border-amber-500/20"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                        <span>{sup.name} ({sup.positionName || "Pimpinan"})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── BLOK 2: TINDAK LANJUT & HASIL (Departemen Pelaksana) ────────── */}
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-blue-500/20 text-blue-500 flex items-center justify-center font-bold text-xs">2</span>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{t("task_orders.drawer.block2_title") || "Eksekusi & Pengerjaan"} ({targetDeptCode})</h4>
              </div>
              <span className="text-[11px] text-slate-400">{t("task_orders.drawer.block2_executor") || "Pelaksana:"} {targetDeptName}{targetDivName ? ` • Divisi ${targetDivName}` : ""}</span>
            </div>

            {/* CP Pelaksana Assignment */}
            <div className="p-4 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t("task_orders.drawer.block2_pic_label") || "PIC Pelaksana"} ({targetDeptCode})
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {order.creativePic ? (
                      <div className="space-y-1">
                        <span className="flex items-center gap-2">
                          <User className="w-4 h-4 text-blue-500" />
                          <span>{order.creativePic.name}</span>
                          <span className="text-xs text-slate-400 font-normal">
                            ({order.creativePic.positionName || `Staf ${targetDeptCode}`})
                          </span>
                        </span>
                        {order.creativePicPhone && (
                          <div className="flex items-center gap-2 pt-0.5">
                            <a
                              href={`https://wa.me/${order.creativePicPhone.replace(/^0/, '62').replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs transition-colors"
                              title="Hubungi PIC Pelaksana via WhatsApp"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{order.creativePicPhone}</span>
                              <ExternalLink className="w-3 h-3 opacity-60" />
                            </a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-amber-500 italic text-xs">{t("task_orders.drawer.block2_no_pic") || "Belum ada PIC ditunjuk"}</span>
                    )}
                  </div>
                </div>

                {/* Form to assign PIC if authorized */}
                {(isTargetHandler || currentUser?.roleName === "Super Admin") && (
                  <div className="w-full sm:w-auto p-3 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {order.creativePic ? (t("task_orders.drawer.block2_reassign_title") || "Perbarui PIC / No. HP") : (t("task_orders.drawer.block2_assign_title") || "Tunjuk PIC Departemen Anda")}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <select
                        value={picUserId}
                        onChange={(e) => setPicUserId(e.target.value)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white"
                      >
                        <option value="">{t("task_orders.drawer.block2_select_staff") || "Pilih Staf PIC"}</option>
                        {relevantPicStaff.target.length > 0 && (
                          <optgroup label={`Staf ${order.targetDepartment?.code || targetDeptCode}`}>
                            {relevantPicStaff.target.map((u) => (
                              <option key={u.id} value={u.id}>{u.name} ({u.positionName || "Staf"})</option>
                            ))}
                          </optgroup>
                        )}
                        {relevantPicStaff.others.length > 0 && (
                          <optgroup label="Staf Departemen Lainnya">
                            {relevantPicStaff.others.map((u) => (
                              <option key={u.id} value={u.id}>{u.name} ({u.positionName || "Staf"})</option>
                            ))}
                          </optgroup>
                        )}
                      </select>

                      <input
                        type="tel"
                        value={picPhoneInput}
                        onChange={(e) => setPicPhoneInput(e.target.value)}
                        placeholder={t("task_orders.drawer.block2_phone_ph") || "No. WA PIC"}
                        className="w-full sm:w-32 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-white placeholder:text-slate-400"
                      />

                      <button
                        onClick={handleAssignPic}
                        disabled={loading || !picUserId}
                        className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        {order.creativePic ? (t("task_orders.drawer.block2_btn_update") || "Perbarui") : (t("task_orders.drawer.block2_btn_assign") || "Tetapkan")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Progress & Result Drive/Canva */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-bold">
                  <span>{t("task_orders.drawer.block2_progress") || "Progres Pengerjaan"} ({targetDeptCode}): {progressPercent}%</span>
                  <span className="text-slate-400 text-[11px]">
                    {progressPercent === 100 ? (t("task_orders.drawer.block2_status_done") || "Selesai / Draft Ready") : progressPercent >= 50 ? (t("task_orders.drawer.block2_status_progress") || "Sedang Dikerjakan") : (t("task_orders.drawer.block2_status_concept") || "Konsepting")}
                  </span>
                </div>
                {isTargetHandler ? (
                  <div className="flex items-center gap-2">
                    {[0, 25, 50, 75, 100].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setProgressPercent(val)}
                        className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          progressPercent === val 
                            ? "bg-blue-600 text-white shadow-xs font-black" 
                            : "bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-300"
                        }`}
                      >
                        {val}%
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${progressPercent}%` }} />
                  </div>
                )}
              </div>

              {/* Link Hasil Drive / Canva */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.drawer.block2_result_label") || "Hasil Pengerjaan (Tautan Drive / Dokumen / File)"}</label>
                {isTargetHandler ? (
                  <input
                    type="url"
                    value={resultUrl}
                    onChange={(e) => setResultUrl(e.target.value)}
                    placeholder={t("task_orders.drawer.block2_result_ph") || "https://canva.com/design/... atau https://drive.google.com/..."}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                ) : order.resultUrl ? (
                  <div className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/5 flex items-center justify-between">
                    <span className="truncate text-blue-500 font-medium">{order.resultUrl}</span>
                    <a
                      href={order.resultUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1 rounded-lg bg-blue-500 hover:bg-blue-600 text-white font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <span>{t("task_orders.drawer.block2_open_result") || "Buka Hasil Pengerjaan"}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : (
                  <div className="text-slate-400 italic">{t("task_orders.drawer.block2_no_result") || "Belum ada tautan hasil diunggah."}</div>
                )}
              </div>

              {/* Catatan dari Tim Pelaksana */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.drawer.block2_note_label") || "Catatan dari Tim Pelaksana"} ({targetDeptCode})</label>
                {isTargetHandler ? (
                  <textarea
                    rows={2}
                    value={creativeNote}
                    onChange={(e) => setCreativeNote(e.target.value)}
                    placeholder={t("task_orders.drawer.block2_note_ph") || "Catatan untuk pemohon..."}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                ) : order.creativeNote ? (
                  <p className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/5 italic">
                    "{order.creativeNote}"
                  </p>
                ) : (
                  <div className="text-slate-400 italic">{t("task_orders.drawer.block2_no_note") || "Tidak ada catatan dari tim pelaksana."}</div>
                )}
              </div>

              {/* Action buttons for Tim Pelaksana */}
              {isTargetHandler && (
                <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                  <button
                    onClick={() => handleSaveProgress(false)}
                    disabled={loading}
                    className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-white/10 hover:bg-slate-300 text-slate-800 dark:text-white font-bold cursor-pointer"
                  >
                    {t("task_orders.drawer.block2_btn_save_progress") || "Simpan Progres"}
                  </button>
                  <button
                    onClick={() => handleSaveProgress(true)}
                    disabled={loading || !resultUrl}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black cursor-pointer shadow-md disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t("task_orders.drawer.block2_btn_submit_review") || "Ajukan untuk Review"} ({requesterDeptCode})</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ── BLOK 3: REVIEW & PERSETUJUAN (Pemohon) ──────────────────────────── */}
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-purple-500/20 text-purple-500 flex items-center justify-center font-bold text-xs">3</span>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{t("task_orders.drawer.block3_title") || "Review & Persetujuan"} ({requesterDeptCode})</h4>
              </div>
              <div className="flex items-center gap-2">
                {order.isAcc ? (
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> {t("task_orders.drawer.block3_approved_badge") || "Persetujuan: SUDAH"}
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-500 border border-amber-500/25">
                    {t("task_orders.drawer.block3_pending_badge") || "Persetujuan: BELUM"}
                  </span>
                )}
              </div>
            </div>

            {/* Revision Note Banner if exists */}
            {order.revisionNote && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" /> {t("task_orders.drawer.block3_revision_note_title") || "Catatan Permintaan Revisi:"}
                </div>
                <p className="whitespace-pre-line pl-5">{order.revisionNote}</p>
              </div>
            )}

            {/* ACC Action Buttons (For Requester) */}
            {isRequester && !order.isAcc && (
              <div className="p-4 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/5 space-y-3">
                <div className="font-bold text-slate-800 dark:text-white">{t("task_orders.drawer.block3_review_heading") || "Pemeriksaan Hasil Pengerjaan oleh Pemohon:"}</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => handleReview(true)}
                    disabled={loading || !order.resultUrl}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>{t("task_orders.drawer.block3_btn_approve") || "ACC / Setujui Hasil"}</span>
                  </button>

                  <button
                    onClick={() => setShowRevisionInput(!showRevisionInput)}
                    className="px-4 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30 cursor-pointer"
                  >
                    {t("task_orders.drawer.block3_btn_request_revision") || "Minta Revisi"}
                  </button>
                </div>

                {showRevisionInput && (
                  <div className="pt-2 space-y-2">
                    <textarea
                      rows={3}
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      placeholder={t("task_orders.drawer.block3_revision_ph") || "Tuliskan detail perbaikan yang diinginkan..."}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                    />
                    <button
                      onClick={() => handleReview(false)}
                      disabled={loading || !revisionNote.trim()}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {t("task_orders.drawer.block3_btn_send_revision") || "Kirim Catatan Revisi"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Tingkat Kepuasan & Saran/Masukan (Setelah di-ACC) */}
            {order.isAcc && (
              <div className="p-4 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-800 dark:text-white">{t("task_orders.drawer.block3_satisfaction") || "Tingkat Kepuasan Pemohon:"}</div>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        disabled={!isRequester}
                        onClick={() => {
                          setRating(star);
                          handleReview(true);
                        }}
                        className="cursor-pointer text-yellow-400 transition-all hover:scale-110"
                      >
                        <Star className={`w-5 h-5 ${star <= (order.satisfactionRating || rating) ? "fill-yellow-400" : "opacity-30"}`} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t("task_orders.drawer.block3_feedback_heading") || "Saran / Masukan Pemohon:"}</div>
                  {isRequester ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={feedbackNote}
                        onChange={(e) => setFeedbackNote(e.target.value)}
                        placeholder={t("task_orders.drawer.block3_feedback_ph") || "Berikan saran atau catatan evaluasi untuk tim pelaksana..."}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                      />
                      <button
                        onClick={() => handleReview(true)}
                        className="px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold"
                      >
                        {t("task_orders.drawer.block3_btn_save_feedback") || "Simpan"}
                      </button>
                    </div>
                  ) : order.feedbackNote ? (
                    <p className="italic text-slate-700 dark:text-slate-300">"{order.feedbackNote}"</p>
                  ) : (
                    <span className="text-slate-400 italic">{t("task_orders.drawer.block3_no_feedback") || "Belum ada saran/masukan."}</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ── BLOK 4: ESTAFET KE SOSIAL MEDIA (Publikasi) ────────────────── */}
          {order.isAcc && (
            <div className="p-5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-500/20 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs">4</span>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{t("task_orders.drawer.block4_title") || "Estafet Publikasi (Sosial Media)"}</h4>
                </div>
                {order.isForwardedToSosmed ? (
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                    {t("task_orders.drawer.block4_queue_badge") || "STATUS: ANTREAN SOSMED"}
                  </span>
                ) : (
                  <button
                    onClick={() => setIsForwarding(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{t("task_orders.drawer.block4_btn_forward_toggle") || "Teruskan ke Divisi Sosmed"}</span>
                  </button>
                )}
              </div>

              {/* Forward Form Popup / Section */}
              {isForwarding && !order.isForwardedToSosmed && (
                <form onSubmit={handleForwardToSosmed} className="p-4 rounded-xl bg-white dark:bg-black/40 border border-indigo-500/20 space-y-3">
                  <div className="font-bold text-slate-900 dark:text-white">{t("task_orders.drawer.block4_forward_heading") || "Jadwal & Detail Publikasi Sosmed:"}</div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.drawer.block4_schedule_label") || "Target Tanggal Tayang *"}</label>
                      <input
                        type="date"
                        required
                        value={postingSchedule}
                        onChange={(e) => setPostingSchedule(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.drawer.block4_pic_label") || "Tunjuk PIC Sosmed (Opsional)"}</label>
                      <select
                        value={sosmedPicId}
                        onChange={(e) => setSosmedPicId(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                      >
                        <option value="">{t("task_orders.drawer.block4_select_pic") || "Pilih Staf Sosmed"}</option>
                        {relevantSosmedStaff.divStaff.length > 0 && (
                          <optgroup label="Divisi Sosial Media (MNC)">
                            {relevantSosmedStaff.divStaff.map((u) => (
                              <option key={u.id} value={u.id}>{u.name} ({u.positionName || "Staff"})</option>
                            ))}
                          </optgroup>
                        )}
                        {relevantSosmedStaff.deptStaff.length > 0 && (
                          <optgroup label="Staf MNC Lainnya">
                            {relevantSosmedStaff.deptStaff.map((u) => (
                              <option key={u.id} value={u.id}>{u.name} ({u.positionName || "Staff"})</option>
                            ))}
                          </optgroup>
                        )}
                        {relevantSosmedStaff.otherStaff.length > 0 && (
                          <optgroup label="Seluruh Staf">
                            {relevantSosmedStaff.otherStaff.map((u) => (
                              <option key={u.id} value={u.id}>{u.name} ({u.positionName || "Staff"})</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300">{t("task_orders.drawer.block4_caption_label") || "Caption / Copywriting Final"}</label>
                    <textarea
                      rows={3}
                      value={finalCaption}
                      onChange={(e) => setFinalCaption(e.target.value)}
                      placeholder={t("task_orders.drawer.block4_caption_ph") || "Sematkan draft caption Instagram / LinkedIn yang sudah siap di-copy paste..."}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsForwarding(false)}
                      className="px-3 py-1.5 rounded-xl text-slate-500 font-bold"
                    >
                      {t("task_orders.drawer.block4_btn_cancel") || "Batal"}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                    >
                      {t("task_orders.drawer.block4_btn_send_forward") || "Kirimkan ke Antrean Sosmed"}
                    </button>
                  </div>
                </form>
              )}

              {/* Sosmed Execution Details */}
              {order.isForwardedToSosmed && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-white dark:bg-white/5 border border-indigo-500/15 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span>{t("task_orders.drawer.block4_schedule_summary") || "Jadwal Tayang:"} <strong>{order.postingSchedule ? new Date(order.postingSchedule).toLocaleDateString(language === "en" ? "en-US" : "id-ID") : (t("task_orders.drawer.block4_soon") || "Segera")}</strong></span>
                      <span>{t("task_orders.drawer.block4_pic_summary") || "PIC Sosmed:"} <strong>{order.sosmedPic?.name || (t("task_orders.drawer.block2_no_pic") || "Belum Ditunjuk")}</strong></span>
                    </div>
                    {order.finalCaption && (
                      <div className="pt-2 border-t border-slate-100 dark:border-white/5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t("task_orders.drawer.block4_caption_summary") || "Caption Final:"}</div>
                        <p className="whitespace-pre-line text-slate-800 dark:text-slate-200 mt-1">{order.finalCaption}</p>
                      </div>
                    )}
                  </div>

                  {/* Input link postingan live */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-800 dark:text-white">{t("task_orders.drawer.block4_publish_label") || "Hasil Link Postingan (Instagram / LinkedIn)"}</label>
                    {order.publishedUrl ? (
                      <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-bold truncate">
                          <CheckCircle2 className="w-5 h-5 shrink-0" />
                          <span className="truncate">{order.publishedUrl}</span>
                        </div>
                        <a
                          href={order.publishedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-bold flex items-center gap-1 shrink-0"
                        >
                          <span>{t("task_orders.drawer.block4_open_post") || "Buka Post"}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={publishedUrlInput}
                          onChange={(e) => setPublishedUrlInput(e.target.value)}
                          placeholder={t("task_orders.drawer.block4_publish_ph") || "https://instagram.com/p/... atau https://linkedin.com/posts/..."}
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10"
                        />
                        <button
                          onClick={handlePublish}
                          disabled={loading || !publishedUrlInput.trim()}
                          className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black cursor-pointer shadow-md disabled:opacity-50"
                        >
                          {t("task_orders.drawer.block4_btn_publish") || "Publish & Selesai"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── AUDIT LOG TIMELINE ────────────────────────────────────────── */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-white/10">
            <h5 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400" />
              <span>{t("task_orders.drawer.history_title") || "Riwayat Aktivitas & Perubahan"}</span>
            </h5>
            <div className="space-y-2">
              {(order.logs || []).map((log) => (
                <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5 flex items-start gap-3 text-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-800 dark:text-slate-200">{log.note}</p>
                    <span className="text-[10px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString(language === "en" ? "en-US" : "id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

