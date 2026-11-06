"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, Edit2, Trash2, X, Search, CheckCircle2, XCircle,
  AlertTriangle, Calendar, MapPin, Tag, Users, Filter,
  Link2, UploadCloud, Check, Activity, Copy, ExternalLink,
  CreditCard, Eye, Download, GraduationCap, Building2,
  ShieldCheck, MessageSquare, Phone, FileSpreadsheet,
  FolderSync, HelpCircle, FileText
} from "lucide-react";
import { useSession } from "next-auth/react";
import { hasAccess } from "@/lib/permissions";
import { resolveImageUrl } from "@/lib/imageUrl";
import { compressImageToWebP } from "@/lib/imageCompressor";
import DateTimePicker24 from "@/components/ui/DateTimePicker24";
import { formatJakartaISO, formatJakartaDisplay } from "@/lib/dateUtils";
import { slugify } from "@/lib/slugify";

const PRESET_TIERS_KAMPUS = [
  {
    id: "sre_member",
    name: "SRE SC UPN “Veteran” Jawa Timur Members",
    price: 8000,
    type: "sre",
    description: "Khusus pengurus dan anggota aktif SRE SC UPNVJT",
  },
  {
    id: "upn_student",
    name: "UPN “Veteran” Jawa Timur Students",
    price: 10000,
    type: "upn",
    description: "Khusus mahasiswa aktif UPN “Veteran” Jawa Timur",
  },
  {
    id: "general_public",
    name: "General Public",
    price: 12000,
    type: "general",
    description: "Peserta umum, mahasiswa luar kampus, atau profesional",
  },
];

const EMPTY_EVENT = {
  title: "",
  slug: "",
  description: "",
  bannerUrl: "",
  eventDate: "",
  location: "",
  category: "SEMINAR",
  registrationDeadline: "",
  isPaid: false,
  pricingTiers: [],
  paymentInstructions: "",
  paymentQrUrl: "",
  customQuestions: [],
  spreadsheetId: "",
  spreadsheetUrl: "",
  driveFolderId: "",
  driveFolderUrl: "",
};

const POPULAR_CATEGORIES = ["WEBINAR", "SEMINAR", "WORKSHOP", "LOMBA", "SHARING_SESSION", "BOOTCAMP", "TALKSHOW", "GATHERING", "EXPO", "COMPANY_VISIT"];

export default function EventsAdminClient({ initialEvents, initialRegistrations, currentUser }) {
  const { data: session } = useSession();
  const user = session?.user ?? currentUser;

  const [activeTab, setActiveTab] = useState("events"); // "events" | "registrations"
  const [events, setEvents] = useState(initialEvents || []);
  const [registrations, setRegistrations] = useState(initialRegistrations || []);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterEvent, setFilterEvent] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [isLoading, setIsLoading] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [notification, setNotification] = useState(null);

  // Event Modal State
  const [eventModal, setEventModal] = useState(false);
  const [eventForm, setEventForm] = useState(EMPTY_EVENT);
  const [targetEvent, setTargetEvent] = useState(null);
  const [eventDelModal, setEventDelModal] = useState(false);

  // Detail Modal for Registration
  const [selectedReg, setSelectedReg] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  const canCreate = hasAccess(user, "events", "create");
  const canUpdate = hasAccess(user, "events", "update");
  const canDelete = hasAccess(user, "events", "delete");

  const notify = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleCopyRsvpLink = (ev) => {
    const slugOrId = ev?.slug || ev?.id || ev;
    const url = `${window.location.origin}/rsvp/${slugOrId}`;
    navigator.clipboard.writeText(url);
    notify("success", "Link RSVP berhasil disalin ke clipboard!");
  };

  const handleFileUpload = async (e, field) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsLoading(true);
    try {
      const processedFile = await compressImageToWebP(file, { quality: 0.82, maxWidth: 1920 });
      const fd = new FormData();
      fd.append("file", processedFile);
      fd.append("folder", "events");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok && data.url) {
        setEventForm(p => ({ ...p, [field]: data.url }));
        notify("success", `${field === "paymentQrUrl" ? "QRIS" : "Banner"} berhasil diunggah!`);
      } else {
        notify("error", data.error || "Gagal mengunggah file");
      }
    } catch {
      notify("error", "Terjadi kesalahan saat upload");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenEventModal = (ev = null) => {
    if (ev) {
      const localISOTime = formatJakartaISO(ev.eventDate);

      setEventForm({
        title: ev.title,
        slug: ev.slug || slugify(ev.title),
        description: ev.description || "",
        bannerUrl: ev.bannerUrl || "",
        eventDate: localISOTime,
        location: ev.location || "",
        category: ev.category || "SEMINAR",
        registrationDeadline: ev.registrationDeadline ? formatJakartaISO(ev.registrationDeadline) : "",
        isPaid: Boolean(ev.isPaid),
        pricingTiers: Array.isArray(ev.pricingTiers) ? ev.pricingTiers : [],
        paymentInstructions: ev.paymentInstructions || "",
        paymentQrUrl: ev.paymentQrUrl || "",
        customQuestions: Array.isArray(ev.customQuestions) ? ev.customQuestions : [],
        spreadsheetId: ev.spreadsheetId || "",
        spreadsheetUrl: ev.spreadsheetUrl || "",
        driveFolderId: ev.driveFolderId || "",
        driveFolderUrl: ev.driveFolderUrl || "",
      });
    } else {
      setEventForm({ ...EMPTY_EVENT });
    }
    setTargetEvent(ev);
    setEventModal(true);
  };

  const handleCloseEventModal = () => {
    setEventModal(false);
    setTimeout(() => { setEventForm(EMPTY_EVENT); setTargetEvent(null); }, 300);
  };

  // Connect Google Sheets & Drive Folder
  const handleConnectGoogle = async () => {
    if (!targetEvent?.id) {
      notify("error", "Silakan simpan event terlebih dahulu sebelum menghubungkan Google Sheets & Drive.");
      return;
    }

    setIsConnectingGoogle(true);
    try {
      const res = await fetch(`/api/events/${targetEvent.id}/connect-google`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok && data.event) {
        setEventForm(p => ({
          ...p,
          spreadsheetId: data.event.spreadsheetId,
          spreadsheetUrl: data.event.spreadsheetUrl,
          driveFolderId: data.event.driveFolderId,
          driveFolderUrl: data.event.driveFolderUrl,
        }));
        setEvents(events.map(e => e.id === targetEvent.id ? data.event : e));
        notify("success", "Google Spreadsheet dan Google Drive Folder berhasil dibuat!");
      } else {
        notify("error", data.error || "Gagal menghubungkan ke Google API");
      }
    } catch {
      notify("error", "Terjadi kesalahan saat memproses Google API");
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  // Pricing Tiers Manipulation
  const handleApplyKampusPreset = () => {
    setEventForm(p => ({
      ...p,
      isPaid: true,
      pricingTiers: [...PRESET_TIERS_KAMPUS],
      paymentInstructions: p.paymentInstructions || "Pembayaran via transfer:\n• Bank BCA: 0184918231 a.n. Bendahara SRE UPNVJT\n• DANA / GoPay / ShopeePay: 081234567890\n\nCantumkan Nama Lengkap pada berita transfer.",
    }));
    notify("success", "Preset tarif kampus & verifikasi berhasil diterapkan!");
  };

  const handleAddTier = () => {
    const newTier = {
      id: `tier_${Date.now()}`,
      name: "Kategori Baru",
      price: 10000,
      type: "general",
      description: "Persyaratan untuk kategori ini",
    };
    setEventForm(p => ({
      ...p,
      pricingTiers: [...p.pricingTiers, newTier],
    }));
  };

  const handleUpdateTier = (index, key, val) => {
    const updated = [...eventForm.pricingTiers];
    updated[index] = { ...updated[index], [key]: val };
    setEventForm(p => ({ ...p, pricingTiers: updated }));
  };

  const handleRemoveTier = (index) => {
    const updated = eventForm.pricingTiers.filter((_, i) => i !== index);
    setEventForm(p => ({ ...p, pricingTiers: updated }));
  };

  // Custom Questions Manipulation (Google Form Builder Style)
  const handleAddQuestion = () => {
    const newQ = {
      id: `q_${Date.now()}`,
      label: "",
      type: "text", // 'text' | 'textarea' | 'select' | 'file'
      required: false,
      options: "",
      description: "",
      targetTier: "all",
    };
    setEventForm(p => ({
      ...p,
      customQuestions: [...p.customQuestions, newQ],
    }));
  };

  const handleUpdateQuestion = (index, key, val) => {
    const updated = [...eventForm.customQuestions];
    updated[index] = { ...updated[index], [key]: val };
    setEventForm(p => ({ ...p, customQuestions: updated }));
  };

  const handleRemoveQuestion = (index) => {
    const updated = eventForm.customQuestions.filter((_, i) => i !== index);
    setEventForm(p => ({ ...p, customQuestions: updated }));
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    const isEditing = Boolean(targetEvent?.id);

    const url = isEditing ? `/api/events/${targetEvent.id}` : "/api/events";
    const method = isEditing ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: eventForm.title,
          slug: eventForm.slug || slugify(eventForm.title),
          description: eventForm.description,
          bannerUrl: eventForm.bannerUrl,
          eventDate: eventForm.eventDate,
          location: eventForm.location,
          category: eventForm.category ? eventForm.category.trim().toUpperCase() : "OTHER",
          registrationDeadline: eventForm.registrationDeadline || null,
          isPaid: eventForm.isPaid,
          pricingTiers: eventForm.pricingTiers,
          paymentInstructions: eventForm.paymentInstructions,
          paymentQrUrl: eventForm.paymentQrUrl,
          customQuestions: eventForm.customQuestions,
          spreadsheetId: eventForm.spreadsheetId,
          spreadsheetUrl: eventForm.spreadsheetUrl,
          driveFolderId: eventForm.driveFolderId,
          driveFolderUrl: eventForm.driveFolderUrl,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        if (isEditing) {
          setEvents(events.map(ev => ev.id === targetEvent.id ? data.event : ev));
        } else {
          setEvents([data.event, ...events]);
        }
        notify("success", isEditing ? "Event berhasil diperbarui!" : "Event baru berhasil dibuat!");
        handleCloseEventModal();
      } else {
        notify("error", data.error || "Gagal menyimpan event");
      }
    } catch {
      notify("error", "Terjadi kesalahan koneksi");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!targetEvent?.id) return;
    setIsLoading(true);

    try {
      const res = await fetch(`/api/events/${targetEvent.id}`, { method: "DELETE" });
      if (res.ok) {
        setEvents(events.filter(ev => ev.id !== targetEvent.id));
        setRegistrations(registrations.filter(r => r.eventId !== targetEvent.id));
        notify("success", "Event berhasil dihapus!");
        setEventDelModal(false);
      } else {
        const data = await res.json();
        notify("error", data.error || "Gagal menghapus event");
      }
    } catch {
      notify("error", "Terjadi kesalahan koneksi");
    } finally {
      setIsLoading(false);
    }
  };

  const handleReviewRegistration = async (regId, eventId, status) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/events/${eventId}/registrations`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: regId, status }),
      });

      const data = await res.json();
      if (res.ok) {
        setRegistrations(registrations.map(r => r.id === regId ? data.registration : r));
        if (selectedReg && selectedReg.id === regId) {
          setSelectedReg(data.registration);
        }
        notify("success", `Registrasi berhasil di-${status === "CONFIRMED" ? "konfirmasi (ACC)" : "tolak"}!`);
      } else {
        notify("error", data.error || "Gagal memperbarui status");
      }
    } catch {
      notify("error", "Terjadi kesalahan koneksi");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportCSV = () => {
    if (filteredRegistrations.length === 0) {
      notify("error", "Tidak ada data untuk diekspor");
      return;
    }

    const headers = [
      "ID",
      "Event",
      "Nama Lengkap",
      "Email",
      "WhatsApp",
      "Kategori Tiket",
      "Biaya (IDR)",
      "NPM",
      "Jurusan / Major",
      "Instansi / Kampus",
      "Status",
      "Waktu Submit",
    ];

    const rows = filteredRegistrations.map(r => {
      const v = r.verificationData || {};
      return [
        r.id,
        `"${(r.event?.title || "").replace(/"/g, '""')}"`,
        `"${(r.fullName || "").replace(/"/g, '""')}"`,
        `"${(r.email || "").replace(/"/g, '""')}"`,
        `"${(r.phone || "").replace(/"/g, '""')}"`,
        `"${(r.ticketTierName || r.registrationType || "").replace(/"/g, '""')}"`,
        r.ticketPrice || 0,
        `"${(v.npm || "").replace(/"/g, '""')}"`,
        `"${(v.major || "").replace(/"/g, '""')}"`,
        `"${(r.institution || v.institution || "").replace(/"/g, '""')}"`,
        r.status,
        `"${new Date(r.submittedAt).toLocaleString("id-ID")}"`,
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `RSVP_Participants_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    notify("success", "Berkas CSV berhasil diunduh!");
  };

  const filteredEvents = events.filter(ev =>
    (ev.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (ev.description || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (ev.location || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredRegistrations = registrations.filter(r => {
    const query = searchQuery.toLowerCase();
    const v = r.verificationData || {};
    const matchSearch =
      (r.fullName || "").toLowerCase().includes(query) ||
      (r.email || "").toLowerCase().includes(query) ||
      (r.phone || "").toLowerCase().includes(query) ||
      (r.institution || "").toLowerCase().includes(query) ||
      (v.npm || "").toLowerCase().includes(query) ||
      (v.major || "").toLowerCase().includes(query);

    const matchEvent = filterEvent === "all" || r.eventId?.toString() === filterEvent;
    const matchStatus = filterStatus === "all" || r.status === filterStatus;
    return matchSearch && matchEvent && matchStatus;
  });

  return (
    <div className="w-full relative">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-6">
        <div>
          <h1 className="text-3xl md:text-4xl font-display font-black tracking-tighter mb-2 flex items-center gap-3 text-gray-900 dark:text-white">
            <Activity className="w-8 h-8 text-primary" />
            Events & RSVP Management
          </h1>
          <p className="text-gray-500 dark:text-white/50 max-w-xl text-xs sm:text-sm">
            Kelola kegiatan, buat formulir RSVP publik dengan kategori biaya dinamis (SRE Member, Mahasiswa UPN, Umum), form kustom mirip Google Form, dan sinkronisasi Google Sheets & Drive.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-white/30" />
            <input
              type="text"
              placeholder={activeTab === "events" ? "Cari event..." : "Cari nama, email, NPM..."}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs text-gray-900 dark:text-white focus:outline-none"
            />
          </div>
          {activeTab === "events" && canCreate && (
            <button
              onClick={() => handleOpenEventModal()}
              className="flex items-center gap-2 bg-primary text-[#050e0a] px-5 py-2.5 rounded-xl font-bold tracking-wide hover:bg-primary-focus transition-all shrink-0 text-xs shadow-[0_0_15px_rgba(16,185,129,0.3)]"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Event RSVP</span>
            </button>
          )}
          {activeTab === "registrations" && (
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 dark:text-emerald-400 px-4 py-2.5 rounded-xl font-bold tracking-wide hover:bg-emerald-500 hover:text-slate-950 transition-all shrink-0 text-xs"
            >
              <Download className="w-4 h-4" />
              <span>Ekspor CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-8 bg-gray-100 dark:bg-white/[0.03] p-1 rounded-2xl w-fit border border-gray-200 dark:border-white/10">
        {[
          { key: "events", label: "Daftar Event & Link RSVP", icon: Activity },
          { key: "registrations", label: `Pendaftar / RSVP (${registrations.length})`, icon: Users },
        ].map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => { setActiveTab(tab.key); setSearchQuery(""); }}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                activeTab === tab.key
                  ? "bg-white dark:bg-white/10 text-gray-900 dark:text-white shadow-sm"
                  : "text-gray-500 dark:text-white/40 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab: Events */}
      {activeTab === "events" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          <AnimatePresence>
            {filteredEvents.length === 0 ? (
              <div className="col-span-full py-24 flex flex-col items-center justify-center text-center bg-white/40 dark:bg-white/[0.02] border border-dashed border-gray-200/50 dark:border-white/10 rounded-3xl">
                <Activity className="w-12 h-12 text-gray-400 dark:text-white/20 mb-4" />
                <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Belum ada event</h3>
                <p className="text-gray-500 dark:text-white/40 text-sm">Buat event pertama untuk mulai menerima RSVP pendaftar.</p>
              </div>
            ) : filteredEvents.map(ev => {
              const regCount = registrations.filter(r => r.eventId === ev.id).length;

              return (
                <motion.div
                  key={ev.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-white/60 dark:bg-[#08120e]/80 border border-gray-200/80 dark:border-white/10 shadow-lg rounded-3xl overflow-hidden backdrop-blur-xl group hover:border-emerald-500/40 transition-all duration-300 flex flex-col justify-between"
                >
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider">
                            {ev.category || "SEMINAR"}
                          </span>
                          {ev.registrationDeadline ? (
                            new Date() > new Date(ev.registrationDeadline) ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-500 border border-red-500/20">
                                Ditutup (Deadline)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                Buka s/d {formatJakartaDisplay(ev.registrationDeadline, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                              </span>
                            )
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              Buka (Tanpa DL)
                            </span>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ev.isPaid ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" : "bg-teal-500/10 text-teal-500 border border-teal-500/20"
                        }`}>
                          {ev.isPaid ? "Berbayar" : "Gratis"}
                        </span>
                      </div>

                      {/* Title */}
                      <h3 className="font-bold text-gray-900 dark:text-white text-base line-clamp-2 mb-2 group-hover:text-primary transition-colors leading-snug">
                        {ev.title}
                      </h3>

                      {/* Description */}
                      <p className="text-xs text-gray-500 dark:text-white/40 line-clamp-2 mb-4">
                        {ev.description || "Tidak ada deskripsi acara."}
                      </p>

                      {/* Info Date & Location */}
                      <div className="space-y-2 mb-4 p-3 rounded-2xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5 text-xs text-gray-600 dark:text-white/60">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="font-semibold text-gray-800 dark:text-white">
                            {formatJakartaDisplay(ev.eventDate)} WIB
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="truncate">{ev.location || "Online"}</span>
                        </div>
                        <div className="flex items-center gap-2 text-primary font-bold pt-1 border-t border-gray-200/50 dark:border-white/5">
                          <Users className="w-3.5 h-3.5 shrink-0" />
                          <span>{regCount} Peserta Terdaftar</span>
                        </div>
                      </div>

                      {/* Google Sheets / Drive Quick Links if connected */}
                      {(ev.spreadsheetUrl || ev.driveFolderUrl) && (
                        <div className="flex gap-2 mb-4">
                          {ev.spreadsheetUrl && (
                            <a
                              href={ev.spreadsheetUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span>Sheet ↗</span>
                            </a>
                          )}
                          {ev.driveFolderUrl && (
                            <a
                              href={ev.driveFolderUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 px-2.5 py-1.5 rounded-xl bg-blue-500/10 border border-blue-500/25 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <FolderSync className="w-3.5 h-3.5" />
                              <span>Drive ↗</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Bar (Copy Link RSVP, Edit, Delete) */}
                    <div className="space-y-2 pt-3 border-t border-gray-200 dark:border-white/5">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleCopyRsvpLink(ev)}
                          title="Salin Link Publik RSVP"
                          className="flex-1 h-9 rounded-xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-600 hover:text-slate-950 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center gap-1.5 text-xs font-bold transition-all"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Link RSVP</span>
                        </button>
                        <Link
                          href={`/rsvp/${ev.slug || ev.id}`}
                          target="_blank"
                          title="Buka Halaman RSVP"
                          className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-600 dark:text-white flex items-center justify-center border border-gray-200 dark:border-white/10 transition-all shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="flex gap-2">
                        {canUpdate && (
                          <button
                            onClick={() => handleOpenEventModal(ev)}
                            className="flex-1 h-8 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-white/70 hover:text-gray-900 dark:hover:text-white flex items-center justify-center gap-1.5 text-xs font-semibold"
                          >
                            <Edit2 className="w-3 h-3" /> Edit & Form
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => { setTargetEvent(ev); setEventDelModal(true); }}
                            className="h-8 w-8 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 flex items-center justify-center border border-transparent hover:border-red-500/20 transition-all shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Tab: Registrations */}
      {activeTab === "registrations" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-wrap gap-4 bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-2xl p-4 backdrop-blur-md items-center justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                <Filter className="w-4 h-4 text-primary" />
                <span>Event:</span>
              </div>
              <select
                value={filterEvent}
                onChange={e => setFilterEvent(e.target.value)}
                className="h-9 px-3 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none"
              >
                <option value="all">Semua Event</option>
                {events.map(ev => (
                  <option key={ev.id} value={ev.id.toString()}>{ev.title}</option>
                ))}
              </select>

              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400 ml-2">
                <span>Status:</span>
              </div>
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className="h-9 px-3 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="PENDING">Pending</option>
                <option value="CONFIRMED">Confirmed / ACC</option>
                <option value="REJECTED">Ditolak</option>
              </select>
            </div>

            <span className="text-xs font-bold text-gray-500 dark:text-white/40">
              Menampilkan {filteredRegistrations.length} pendaftar
            </span>
          </div>

          {/* Table */}
          <div className="bg-white/60 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-3xl overflow-hidden backdrop-blur-xl shadow-lg">
            <div className="overflow-x-auto w-full">
              <table className="w-full min-w-[980px] text-left">
                <thead className="border-b border-gray-200/50 dark:border-white/10 bg-gray-50/50 dark:bg-white/[0.02]">
                  <tr>
                    {["Peserta & Kontak", "Event", "Kategori & Biaya", "Verifikasi & Dokumen", "Status", "Aksi"].map(h => (
                      <th key={h} className="px-5 py-3.5 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                  <AnimatePresence>
                    {filteredRegistrations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-20 text-center">
                          <div className="flex flex-col items-center gap-3 text-gray-500 dark:text-white/30">
                            <Users className="w-10 h-10" />
                            <p className="font-medium text-sm">Belum ada registrasi RSVP masuk</p>
                          </div>
                        </td>
                      </tr>
                    ) : filteredRegistrations.map(reg => {
                      const v = reg.verificationData || {};
                      const hasKtm = Boolean(v.ktmUrl);
                      const hasPayment = Boolean(reg.paymentProofUrl);

                      return (
                        <tr key={reg.id} className="hover:bg-white/60 dark:hover:bg-white/[0.03] transition-all">
                          {/* Nama & Kontak */}
                          <td className="px-5 py-4">
                            <div className="font-bold text-gray-900 dark:text-white text-sm">
                              {reg.fullName}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-white/50 flex flex-col gap-0.5 mt-0.5">
                              <span>{reg.email}</span>
                              {reg.phone && (
                                <a
                                  href={`https://wa.me/${reg.phone.replace(/[^0-9]/g, "")}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-mono text-[11px]"
                                >
                                  <Phone className="w-3 h-3" />
                                  <span>{reg.phone}</span>
                                </a>
                              )}
                            </div>
                          </td>

                          {/* Event */}
                          <td className="px-5 py-4 text-xs text-gray-700 dark:text-white/80 max-w-[200px]">
                            <div className="font-semibold line-clamp-1">
                              {reg.event?.title || `Event #${reg.eventId}`}
                            </div>
                            <span className="text-[10px] text-gray-400 block mt-0.5">
                              {new Date(reg.submittedAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </td>

                          {/* Kategori & Biaya */}
                          <td className="px-5 py-4 text-xs">
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400 block">
                              {reg.ticketTierName || reg.registrationType || "General"}
                            </span>
                            <span className="font-mono text-gray-500 dark:text-white/50 text-[11px]">
                              {reg.ticketPrice > 0 ? `IDR ${reg.ticketPrice.toLocaleString("id-ID")}` : "FREE"}
                            </span>
                          </td>

                          {/* Verifikasi & Dokumen */}
                          <td className="px-5 py-4 text-xs">
                            <div className="space-y-1">
                              {v.npm && (
                                <div className="text-[11px]">
                                  <span className="text-gray-400">NPM: </span>
                                  <strong className="text-gray-800 dark:text-white font-mono">{v.npm}</strong>
                                </div>
                              )}
                              {v.major && (
                                <div className="text-[11px] text-gray-500 dark:text-white/60 truncate max-w-[150px]">
                                  {v.major}
                                </div>
                              )}
                              {reg.institution && (
                                <div className="text-[11px] text-gray-500 dark:text-white/60 truncate max-w-[150px]">
                                  {reg.institution}
                                </div>
                              )}

                              {/* Document Badges */}
                              <div className="flex gap-1.5 pt-1">
                                {hasKtm && (
                                  <button
                                    onClick={() => setPreviewImage({ title: `KTM - ${reg.fullName}`, url: v.ktmUrl })}
                                    className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 text-[10px] font-bold hover:bg-emerald-500 hover:text-slate-950 transition-colors"
                                  >
                                    Lihat KTM
                                  </button>
                                )}
                                {hasPayment && (
                                  <button
                                    onClick={() => setPreviewImage({ title: `Bukti Transfer - ${reg.fullName}`, url: reg.paymentProofUrl })}
                                    className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 text-[10px] font-bold hover:bg-amber-500 hover:text-slate-950 transition-colors"
                                  >
                                    Bukti Bayar
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Status */}
                          <td className="px-5 py-4">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              reg.status === "CONFIRMED"
                                ? "bg-green-500/10 text-green-500 border-green-500/25"
                                : reg.status === "REJECTED"
                                ? "bg-red-500/10 text-red-500 border-red-500/25"
                                : "bg-amber-500/10 text-amber-500 border-amber-500/25"
                            }`}>
                              {reg.status === "CONFIRMED" ? "ACC / Verified" : reg.status === "REJECTED" ? "Ditolak" : "Pending Review"}
                            </span>
                          </td>

                          {/* Aksi */}
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setSelectedReg(reg)}
                                title="Lihat Detail Lengkap"
                                className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-white flex items-center justify-center transition-all border border-gray-200 dark:border-white/10"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {canUpdate && reg.status === "PENDING" && (
                                <>
                                  <button
                                    onClick={() => handleReviewRegistration(reg.id, reg.eventId, "CONFIRMED")}
                                    title="Konfirmasi / ACC"
                                    className="w-8 h-8 rounded-lg bg-green-500/10 hover:bg-green-500/20 text-green-500 flex items-center justify-center transition-all border border-green-500/20"
                                  >
                                    <Check className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleReviewRegistration(reg.id, reg.eventId, "REJECTED")}
                                    title="Tolak Pendaftaran"
                                    className="w-8 h-8 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 flex items-center justify-center transition-all border border-red-500/20"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* EVENT ADD / EDIT MODAL */}
      <AnimatePresence>
        {eventModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={handleCloseEventModal} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-3xl bg-white dark:bg-[#0a1612] border border-gray-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              <div className="p-6 border-b border-gray-200 dark:border-white/10 flex items-center justify-between bg-gray-50/50 dark:bg-white/[0.02]">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <Activity className="w-5 h-5 text-primary" />
                    {targetEvent ? "Edit Event RSVP" : "Buat Event & RSVP Baru"}
                  </h2>
                  <span className="text-xs text-gray-500 dark:text-white/40">
                    Konfigurasikan judul, tanggal, skema biaya, form isian Google Form, dan Google Sheets/Drive.
                  </span>
                </div>
                <button onClick={handleCloseEventModal} className="text-gray-400 hover:text-gray-900 dark:hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1 space-y-6">
                <form id="eventForm" onSubmit={handleSaveEvent} className="space-y-6">
                  {/* Judul & Deskripsi */}
                  <InputField label="Judul Event *">
                    <input
                      type="text"
                      required
                      value={eventForm.title}
                      onChange={e => {
                        const val = e.target.value;
                        setEventForm(p => ({
                          ...p,
                          title: val,
                          slug: (!targetEvent && (!p.slug || p.slug === slugify(p.title))) ? slugify(val) : p.slug,
                        }));
                      }}
                      className={inputCls}
                      placeholder="e.g. RE-VOLT #2: Powering the AI Era"
                    />
                  </InputField>

                  <InputField label="Custom Slug URL RSVP (domain/rsvp/slug) *">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500 font-mono select-none px-3 py-2.5 rounded-xl bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 shrink-0">
                        /rsvp/
                      </span>
                      <input
                        type="text"
                        required
                        value={eventForm.slug}
                        onChange={e => setEventForm(p => ({ ...p, slug: slugify(e.target.value) }))}
                        className={inputCls}
                        placeholder="re-volt-2"
                      />
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1 flex items-center gap-1">
                      <span>Link RSVP publik:</span>
                      <span className="font-mono text-emerald-500 font-semibold">
                        {typeof window !== 'undefined' ? window.location.origin : ''}/rsvp/{eventForm.slug || 'slug-event'}
                      </span>
                    </p>
                  </InputField>

                  <InputField label="Deskripsi / Informasi Agenda">
                    <textarea
                      rows={3}
                      value={eventForm.description}
                      onChange={e => setEventForm(p => ({ ...p, description: e.target.value }))}
                      className={`${textareaCls} h-24`}
                      placeholder="Tuliskan latar belakang acara, pembicara, dan benefit kegiatan..."
                    />
                  </InputField>

                  {/* Tanggal & Lokasi */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <InputField label="Tanggal & Waktu Acara * (24 Jam WIB • Jakarta)">
                      <DateTimePicker24
                        required
                        value={eventForm.eventDate}
                        onChange={e => setEventForm(p => ({ ...p, eventDate: e.target.value }))}
                        placeholder="Pilih Tanggal & Jam Acara 24 Jam..."
                      />
                    </InputField>

                    <InputField label="Lokasi / Platform">
                      <input
                        type="text"
                        value={eventForm.location}
                        onChange={e => setEventForm(p => ({ ...p, location: e.target.value }))}
                        className={inputCls}
                        placeholder="e.g. Zoom Meeting / Gedung Giri Loka"
                      />
                    </InputField>
                  </div>

                  {/* Kategori Event (Custom) & Deadline Pendaftaran (Auto Close) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <InputField label="Kategori Event (Kustom / Bebas)">
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          list="popular-category-list"
                          value={eventForm.category}
                          onChange={e => setEventForm(p => ({ ...p, category: e.target.value.toUpperCase() }))}
                          className={inputCls}
                          placeholder="Pilih atau ketik kategori kustom..."
                        />
                        <datalist id="popular-category-list">
                          {POPULAR_CATEGORIES.map(cat => (
                            <option key={cat} value={cat} />
                          ))}
                        </datalist>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {["WEBINAR", "SEMINAR", "WORKSHOP", "LOMBA", "BOOTCAMP"].map(tag => (
                            <button
                              type="button"
                              key={tag}
                              onClick={() => setEventForm(p => ({ ...p, category: tag }))}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase transition-all ${
                                eventForm.category === tag
                                  ? "bg-primary text-slate-950 font-black"
                                  : "bg-gray-100 dark:bg-white/5 text-gray-500 hover:text-gray-900 dark:hover:text-white"
                              }`}
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      </div>
                    </InputField>

                    <InputField label="Batas Akhir / Deadline Pendaftaran (WIB)">
                      <DateTimePicker24
                        value={eventForm.registrationDeadline}
                        onChange={e => setEventForm(p => ({ ...p, registrationDeadline: e.target.value }))}
                        placeholder="Pilih tanggal & jam batas penutupan..."
                      />
                      <p className="text-[10px] text-gray-400 dark:text-white/40 mt-1">
                        Form RSVP otomatis ditutup ketika melewati waktu ini. Kosongkan jika tanpa deadline.
                      </p>
                    </InputField>
                  </div>

                  {/* GOOGLE SHEETS & GOOGLE DRIVE INTEGRATION WIDGET */}
                  <div className="p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                          <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                          <span>Integrasi Google Spreadsheet & Google Drive</span>
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-white/40">
                          Respon pendaftar otomatis tercatat di Google Sheet & berkas upload otomatis tersimpan di Google Drive.
                        </p>
                      </div>

                      {targetEvent?.id ? (
                        <button
                          type="button"
                          onClick={handleConnectGoogle}
                          disabled={isConnectingGoogle}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 transition-all flex items-center gap-1.5 shrink-0"
                        >
                          {isConnectingGoogle ? (
                            <div className="w-3.5 h-3.5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                          ) : (
                            <FolderSync className="w-3.5 h-3.5" />
                          )}
                          <span>{eventForm.spreadsheetUrl ? "Perbarui / Hubungkan Ulang" : "Hubungkan Google Sheets & Drive"}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-gray-400 italic">
                          (Tersedia setelah event disimpan)
                        </span>
                      )}
                    </div>

                    {eventForm.spreadsheetUrl && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-emerald-500/10">
                        <a
                          href={eventForm.spreadsheetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Buka Google Spreadsheet Respon ↗</span>
                        </a>

                        {eventForm.driveFolderUrl && (
                          <a
                            href={eventForm.driveFolderUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/25 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <FolderSync className="w-3.5 h-3.5" />
                            <span>Buka Folder Google Drive Berkas ↗</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* FORM ISIAN DINAMIS MIRIP GOOGLE FORM */}
                  <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200 dark:border-white/10 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-white/5">
                      <div>
                        <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                          <HelpCircle className="w-4 h-4 text-primary" />
                          <span>Form Pertanyaan / Syarat Khusus (Google Form Style)</span>
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-white/40">
                          Tambahkan pertanyaan kustom tambahan yang wajib atau opsional diisi peserta saat RSVP.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddQuestion}
                        className="px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary hover:bg-primary hover:text-slate-950 text-xs font-bold transition-all"
                      >
                        + Tambah Pertanyaan
                      </button>
                    </div>

                    {eventForm.customQuestions.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-gray-300 dark:border-white/10 text-center text-xs text-gray-500 dark:text-white/40">
                        Belum ada pertanyaan kustom tambahan. Klik "+ Tambah Pertanyaan" jika ingin meminta data lain (misal: Bukti Follow IG, Twibbon, Alasan Mengikuti).
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {eventForm.customQuestions.map((q, qIdx) => (
                          <div key={qIdx} className="p-4 rounded-xl bg-white dark:bg-black/30 border border-gray-200 dark:border-white/5 space-y-3">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-xs font-bold text-primary font-mono">
                                #{qIdx + 1}
                              </span>
                              <div className="flex items-center gap-3">
                                <label className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-white/70 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(q.required)}
                                    onChange={e => handleUpdateQuestion(qIdx, "required", e.target.checked)}
                                    className="rounded border-gray-300 text-primary focus:ring-primary"
                                  />
                                  <span>Wajib Diisi</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveQuestion(qIdx)}
                                  className="w-7 h-7 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 flex items-center justify-center"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Pertanyaan / Label *</label>
                                <input
                                  type="text"
                                  required
                                  value={q.label}
                                  onChange={e => handleUpdateQuestion(qIdx, "label", e.target.value)}
                                  placeholder="e.g. Unggah Bukti Follow IG / Akun Instagram Anda"
                                  className="w-full h-9 px-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-xs font-medium text-gray-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Tipe Input</label>
                                <select
                                  value={q.type || "text"}
                                  onChange={e => handleUpdateQuestion(qIdx, "type", e.target.value)}
                                  className="w-full h-9 px-2 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-xs font-medium text-gray-900 dark:text-white"
                                >
                                  <option value="text">Teks Singkat</option>
                                  <option value="textarea">Paragraf Panjang</option>
                                  <option value="select">Pilihan Dropdown</option>
                                  <option value="file">Upload Berkas / File</option>
                                </select>
                              </div>
                            </div>

                            {q.type === "select" && (
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                                  Opsi Pilihan (Pisahkan dengan tanda koma)
                                </label>
                                <input
                                  type="text"
                                  value={q.options || ""}
                                  onChange={e => handleUpdateQuestion(qIdx, "options", e.target.value)}
                                  placeholder="e.g. Instagram, WhatsApp, Teman, Website SRE"
                                  className="w-full h-8 px-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-xs text-gray-900 dark:text-white"
                                />
                              </div>
                            )}

                            {/* Target Persyaratan per Kategori */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-gray-100 dark:border-white/5">
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                                  Persyaratan Untuk Kategori Peserta
                                </label>
                                <select
                                  value={q.targetTier || "all"}
                                  onChange={e => handleUpdateQuestion(qIdx, "targetTier", e.target.value)}
                                  className="w-full h-8 px-2 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-xs font-semibold text-emerald-600 dark:text-emerald-400"
                                >
                                  <option value="all">Semua Kategori (Global)</option>
                                  {eventForm.pricingTiers.map((tier, tIdx) => (
                                    <option key={tIdx} value={tier.id || tier.type || ("tier_" + tIdx)}>
                                      Khusus: {tier.name || ("Kategori " + (tIdx + 1))}
                                    </option>
                                  ))}
                                  <option value="upn">Khusus Mahasiswa UPN (Preset UPN)</option>
                                  <option value="general">Khusus Peserta Umum (Preset Umum)</option>
                                  <option value="sre">Khusus Member SRE (Preset SRE)</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                                  Keterangan / Panduan Persyaratan
                                </label>
                                <input
                                  type="text"
                                  value={q.description || ""}
                                  onChange={e => handleUpdateQuestion(qIdx, "description", e.target.value)}
                                  placeholder="e.g. Unggah format PDF/JPG maks 5MB"
                                  className="w-full h-8 px-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-xs text-gray-900 dark:text-white"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SKEMA PEMBAYARAN & KATEGORI TARIF DINAMIS */}
                  <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200 dark:border-white/10 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200 dark:border-white/5">
                      <div>
                        <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-primary" />
                          <span>Tipe Registrasi & Biaya Pendaftaran</span>
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-white/40">
                          Pilih apakah RSVP bersifat gratis atau memiliki biaya pendaftaran berbasis kategori.
                        </p>
                      </div>

                      {/* Toggle Gratis vs Berbayar */}
                      <div className="flex items-center gap-2 bg-gray-200 dark:bg-black/40 p-1 rounded-xl w-fit">
                        <button
                          type="button"
                          onClick={() => setEventForm(p => ({ ...p, isPaid: false }))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            !eventForm.isPaid
                              ? "bg-white dark:bg-white/15 text-gray-900 dark:text-white shadow-sm"
                              : "text-gray-500 dark:text-white/40"
                          }`}
                        >
                          Gratis / Free RSVP
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventForm(p => ({ ...p, isPaid: true }))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            eventForm.isPaid
                              ? "bg-emerald-500 text-slate-950 shadow-sm"
                              : "text-gray-500 dark:text-white/40"
                          }`}
                        >
                          Berbayar / Multi-Tier
                        </button>
                      </div>
                    </div>

                    {/* Editor Kategori Tiket & Biaya */}
                    {eventForm.isPaid && (
                      <div className="space-y-4 pt-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-white/70">
                            Daftar Kategori Pendaftar & Biaya
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={handleApplyKampusPreset}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-[11px] font-bold hover:bg-emerald-500 hover:text-slate-950 transition-all"
                            >
                              Terapkan Preset Kampus RE-VOLT
                            </button>
                            <button
                              type="button"
                              onClick={handleAddTier}
                              className="px-2.5 py-1 rounded-lg bg-gray-200 dark:bg-white/10 text-gray-800 dark:text-white text-[11px] font-bold hover:bg-gray-300 transition-all"
                            >
                              + Tambah Kategori
                            </button>
                          </div>
                        </div>

                        {eventForm.pricingTiers.length === 0 ? (
                          <div className="p-4 rounded-xl border border-dashed border-gray-300 dark:border-white/10 text-center text-xs text-gray-500 dark:text-white/40">
                            Belum ada kategori tarif. Klik "Terapkan Preset Kampus RE-VOLT" atau "+ Tambah Kategori".
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {eventForm.pricingTiers.map((tier, idx) => (
                              <div key={idx} className="p-3.5 rounded-xl bg-white dark:bg-black/30 border border-gray-200 dark:border-white/5 space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                  <div className="sm:col-span-5">
                                    <input
                                      type="text"
                                      value={tier.name}
                                      onChange={e => handleUpdateTier(idx, "name", e.target.value)}
                                      placeholder="Nama Kategori (e.g. Mahasiswa UPN)"
                                      className="w-full h-9 px-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-xs font-semibold text-gray-900 dark:text-white"
                                    />
                                  </div>
                                  <div className="sm:col-span-3">
                                    <div className="relative">
                                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 font-bold">Rp</span>
                                      <input
                                        type="number"
                                        value={tier.price}
                                        onChange={e => handleUpdateTier(idx, "price", parseInt(e.target.value) || 0)}
                                        placeholder="10000"
                                        className="w-full h-9 pl-7 pr-2 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-xs font-mono font-bold text-gray-900 dark:text-white"
                                      />
                                    </div>
                                  </div>
                                  <div className="sm:col-span-3">
                                    <select
                                      value={tier.type || "general"}
                                      onChange={e => handleUpdateTier(idx, "type", e.target.value)}
                                      className="w-full h-9 px-2 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-[11px] font-medium text-gray-900 dark:text-white"
                                    >
                                      <option value="upn">Preset: Mahasiswa UPN (NPM, Jurusan, KTM)</option>
                                      <option value="general">Preset: Umum (Instansi / Kampus)</option>
                                      <option value="sre">Preset: Member SRE (Batch & Bukti)</option>
                                      <option value="custom">Kustom Penuh (Persyaratan Dokumen Diatur di Bawah)</option>
                                      <option value="none">Tanpa Syarat Verifikasi Tambahan</option>
                                    </select>
                                  </div>
                                  <div className="sm:col-span-1 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveTier(idx)}
                                      className="w-7 h-7 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 flex items-center justify-center"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Payment Instructions & QRIS */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                          <InputField label="Instruksi Pembayaran & No. Rekening">
                            <textarea
                              rows={3}
                              value={eventForm.paymentInstructions}
                              onChange={e => setEventForm(p => ({ ...p, paymentInstructions: e.target.value }))}
                              placeholder="e.g. Bank BCA: 0184918231 a.n. Bendahara SRE UPNVJT..."
                              className={`${textareaCls} h-24`}
                            />
                          </InputField>

                          <InputField label="Scan QRIS Pembayaran (Opsional)">
                            <div className="flex gap-3 items-center">
                              {eventForm.paymentQrUrl && (
                                <div className="w-16 h-16 rounded-xl overflow-hidden border border-gray-200 dark:border-white/10 shrink-0 bg-white p-1">
                                  <img src={resolveImageUrl(eventForm.paymentQrUrl)} alt="QRIS" className="w-full h-full object-contain" />
                                </div>
                              )}
                              <label className="flex-1 h-12 px-3 rounded-xl border border-dashed border-gray-300 dark:border-white/10 hover:border-primary flex items-center justify-center gap-2 cursor-pointer text-xs text-gray-500 dark:text-white/60">
                                <input type="file" accept="image/*" onChange={e => handleFileUpload(e, "paymentQrUrl")} className="hidden" />
                                <UploadCloud className="w-4 h-4 text-primary" />
                                <span>Upload Gambar QRIS</span>
                              </label>
                            </div>
                          </InputField>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Banner Poster (Opsional) */}
                  <InputField label="Banner Poster (Opsional - Tidak Diwajibkan)">
                    <div className="flex gap-3 items-center">
                      {eventForm.bannerUrl && (
                        <div className="w-16 h-10 rounded-lg overflow-hidden shrink-0 border border-gray-200 dark:border-white/10">
                          <img src={resolveImageUrl(eventForm.bannerUrl)} alt="Preview" className="w-full h-full object-cover" />
                        </div>
                      )}
                      <input
                        type="text"
                        value={eventForm.bannerUrl}
                        onChange={e => setEventForm(p => ({ ...p, bannerUrl: e.target.value }))}
                        className={inputCls}
                        placeholder="URL Banner (Opsional, kosongkan jika acara clean RSVP)"
                      />
                    </div>
                  </InputField>
                </form>
              </div>

              <div className="p-6 border-t border-gray-200 dark:border-white/10 flex justify-end gap-3 bg-gray-50/50 dark:bg-white/[0.02]">
                <button type="button" onClick={handleCloseEventModal} className="px-5 py-2.5 rounded-xl text-xs font-semibold text-gray-500 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/10">
                  Batal
                </button>
                <button
                  type="submit"
                  form="eventForm"
                  disabled={isLoading}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold bg-primary text-[#050e0a] hover:bg-primary-focus flex items-center gap-2 shadow-[0_0_15px_rgba(16,185,129,0.3)]"
                >
                  {isLoading ? <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> : "Simpan Event"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DETAIL REGISTRASI MODAL */}
      <AnimatePresence>
        {selectedReg && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setSelectedReg(null)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-lg bg-white dark:bg-[#0a1612] border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-white/10">
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-white text-base">
                    Rincian Pendaftar RSVP
                  </h3>
                  <span className="text-[11px] text-gray-500 dark:text-white/40">
                    ID #{selectedReg.id} • {new Date(selectedReg.submittedAt).toLocaleString("id-ID")}
                  </span>
                </div>
                <button onClick={() => setSelectedReg(null)} className="text-gray-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5">
                  <div>
                    <span className="text-gray-400 text-[10px] uppercase block">Nama Lengkap</span>
                    <strong className="text-gray-900 dark:text-white text-sm">{selectedReg.fullName}</strong>
                  </div>
                  <div>
                    <span className="text-gray-400 text-[10px] uppercase block">Email</span>
                    <span className="text-gray-700 dark:text-white/80">{selectedReg.email}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 text-[10px] uppercase block">WhatsApp</span>
                    <span className="font-mono text-emerald-500 font-bold">{selectedReg.phone || "—"}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 text-[10px] uppercase block">Kategori Tiket</span>
                    <span className="font-semibold text-primary">{selectedReg.ticketTierName || "Umum"}</span>
                  </div>
                </div>

                {/* Verifikasi details */}
                {selectedReg.verificationData && (
                  <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase text-gray-400 block mb-1">Data Verifikasi Persyaratan:</span>
                    {selectedReg.verificationData.npm && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">NPM Mahasiswa:</span>
                        <strong className="font-mono text-gray-900 dark:text-white">{selectedReg.verificationData.npm}</strong>
                      </div>
                    )}
                    {selectedReg.verificationData.major && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Program Studi:</span>
                        <span className="text-gray-900 dark:text-white">{selectedReg.verificationData.major}</span>
                      </div>
                    )}
                    {selectedReg.institution && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Instansi / Asal:</span>
                        <span className="text-gray-900 dark:text-white">{selectedReg.institution}</span>
                      </div>
                    )}
                    {selectedReg.verificationData.sreBatch && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Batch SRE:</span>
                        <span className="text-gray-900 dark:text-white">{selectedReg.verificationData.sreBatch}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Custom Answers (Google Form Style Answers) */}
                {selectedReg.customAnswers && Object.keys(selectedReg.customAnswers).length > 0 && (
                  <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5 space-y-2">
                    <span className="text-[10px] font-bold uppercase text-emerald-500 block">Jawaban Form Tambahan:</span>
                    {Object.entries(selectedReg.customAnswers).map(([k, val], aIdx) => {
                      const isFile = typeof val === "string" && (val.startsWith("http://") || val.startsWith("https://"));
                      return (
                        <div key={aIdx} className="border-b border-gray-200/50 dark:border-white/5 pb-1.5 last:border-0">
                          <span className="text-gray-400 text-[11px] block">{k}:</span>
                          {isFile ? (
                            <a
                              href={resolveImageUrl(val)}
                              target="_blank"
                              rel="noreferrer"
                              className="text-emerald-500 font-bold underline text-[11px] inline-flex items-center gap-1"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Lihat Berkas Terunggah ↗</span>
                            </a>
                          ) : (
                            <span className="text-gray-800 dark:text-white font-medium">{String(val)}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Dokumen lampiran */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  {selectedReg.verificationData?.ktmUrl && (
                    <button
                      onClick={() => setPreviewImage({ title: "Foto Kartu Tanda Mahasiswa (KTM)", url: selectedReg.verificationData.ktmUrl })}
                      className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-bold hover:bg-emerald-500 hover:text-slate-950 transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lihat Foto KTM</span>
                    </button>
                  )}

                  {selectedReg.paymentProofUrl && (
                    <button
                      onClick={() => setPreviewImage({ title: "Bukti Transfer Pembayaran", url: selectedReg.paymentProofUrl })}
                      className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs font-bold hover:bg-amber-500 hover:text-slate-950 transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lihat Bukti Bayar</span>
                    </button>
                  )}
                </div>

                {/* Notes */}
                {selectedReg.notes && (
                  <div className="p-3 rounded-xl bg-black/20 border border-white/5 text-xs text-slate-300">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">Catatan Peserta:</span>
                    {selectedReg.notes}
                  </div>
                )}
              </div>

              {/* Status Update Buttons */}
              <div className="flex gap-2 pt-3 border-t border-gray-200 dark:border-white/10">
                <button
                  onClick={() => handleReviewRegistration(selectedReg.id, selectedReg.eventId, "CONFIRMED")}
                  className="flex-1 py-2.5 rounded-xl bg-green-500 text-slate-950 font-bold text-xs hover:bg-green-400 transition-all"
                >
                  Konfirmasi / ACC
                </button>
                <button
                  onClick={() => handleReviewRegistration(selectedReg.id, selectedReg.eventId, "REJECTED")}
                  className="flex-1 py-2.5 rounded-xl bg-red-500/20 text-red-400 font-bold text-xs hover:bg-red-500/30 transition-all border border-red-500/20"
                >
                  Tolak Pendaftaran
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* IMAGE PREVIEW MODAL */}
      <AnimatePresence>
        {previewImage && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center px-4 bg-black/80 backdrop-blur-md">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative max-w-2xl w-full bg-[#0a1612] border border-white/10 rounded-3xl p-4 shadow-2xl flex flex-col max-h-[85vh]"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h4 className="text-sm font-bold text-white">{previewImage.title}</h4>
                <button onClick={() => setPreviewImage(null)} className="text-gray-400 hover:text-white p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="overflow-auto flex-1 p-2 flex items-center justify-center">
                <img src={resolveImageUrl(previewImage.url)} alt="Preview" className="max-w-full max-h-[65vh] object-contain rounded-xl" />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE EVENT MODAL */}
      <AnimatePresence>
        {eventDelModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEventDelModal(false)} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-sm bg-white dark:bg-[#0a1612] border border-gray-200 dark:border-white/10 rounded-3xl p-6 text-center">
              <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4 border border-red-500/25">
                <AlertTriangle className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Hapus Event RSVP?</h3>
              <p className="text-xs text-gray-500 dark:text-white/40 mb-6">Seluruh data registrasi peserta untuk event ini juga akan terhapus secara permanen.</p>
              <div className="flex gap-3">
                <button onClick={() => setEventDelModal(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-semibold text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5">Batal</button>
                <button onClick={handleDeleteEvent} className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-xs font-bold hover:bg-red-600">Hapus</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Toast */}
      <Toast notification={notification} onClose={() => setNotification(null)} />
    </div>
  );
}

function Toast({ notification, onClose }) {
  return (
    <AnimatePresence>
      {notification && (
        <motion.div
          initial={{ opacity: 0, y: 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.9 }}
          className={`fixed bottom-6 right-6 z-[70] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl border backdrop-blur-md ${
            notification.type === "success"
              ? "bg-green-500/10 border-green-500/20 text-green-400"
              : "bg-red-500/10 border-red-500/20 text-red-400"
          }`}
        >
          {notification.type === "success" ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
          <span className="font-medium text-xs">{notification.message}</span>
          <button onClick={onClose} className="ml-2 opacity-50 hover:opacity-100 transition-opacity">
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const inputCls =
  "w-full h-11 px-4 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-xs sm:text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/20 focus:outline-none focus:border-primary/50 transition-all";

const textareaCls =
  "w-full p-3.5 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-xs sm:text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/20 focus:outline-none focus:border-primary/50 transition-all resize-none";

const InputField = ({ label, children }) => (
  <div>
    <label className="block text-[11px] font-bold tracking-wider text-gray-500 dark:text-white/50 uppercase mb-1.5">
      {label}
    </label>
    {children}
  </div>
);
