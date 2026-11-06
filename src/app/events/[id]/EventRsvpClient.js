"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar, MapPin, Tag, ArrowLeft, Send, CheckCircle2,
  AlertTriangle, UploadCloud, Copy, Check, ShieldCheck,
  CreditCard, Sparkles, Building2, GraduationCap, Users,
  ExternalLink, FileText, X, HelpCircle, Globe, Clock,
  FileCheck, Shield, Lock, Eye, Download, QrCode
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { formatJakartaDisplay } from "@/lib/dateUtils";
import { resolveImageUrl } from "@/lib/imageUrl";

// Preset default tiers if event isPaid but has no custom tiers configured

const DEFAULT_PAID_TIERS = [
  {
    id: "sre_member",
    name: "SRE SC UPN “Veteran” Jawa Timur Members",
    price: 8000,
    badge: "Member SRE",
    type: "sre",
    description: "Khusus pengurus dan anggota aktif SRE SC UPN “Veteran” Jawa Timur.",
  },
  {
    id: "upn_student",
    name: "UPN “Veteran” Jawa Timur Students",
    price: 10000,
    badge: "Mahasiswa UPN",
    type: "upn",
    description: "Khusus mahasiswa aktif UPN “Veteran” Jawa Timur seluruh jurusan.",
  },
  {
    id: "general_public",
    name: "General Public",
    price: 12000,
    badge: "Umum",
    type: "general",
    description: "Terbuka untuk umum, mahasiswa kampus lain, dan praktisi industri.",
  },
];

export default function EventRsvpClient({ eventData }) {
  const { t, language } = useLanguage();
  const ev = eventData;

  // Determine available tiers
  const tiers = useMemo(() => {
    if (!ev.isPaid) {
      return [
        {
          id: "free_rsvp",
          name: language === "id" ? "Konfirmasi Kehadiran (Gratis)" : "Free RSVP & Attendance",
          price: 0,
          badge: t("visitor.rsvp.free_badge"),
          type: "general",
          description: language === "id" 
            ? "Pendaftaran dan konfirmasi kehadiran tanpa biaya registrasi." 
            : "Attendance confirmation without any registration fee.",
        },
      ];
    }
    if (Array.isArray(ev.pricingTiers) && ev.pricingTiers.length > 0) {
      return ev.pricingTiers.map((t, idx) => ({
        ...t,
        id: t.id || `tier_${idx}`,
        price: parseInt(t.price) || 0,
        type: t.type || detectTierType(t.name),
      }));
    }
    return DEFAULT_PAID_TIERS;
  }, [ev, language, t]);

  // Form states
  const [selectedTierId, setSelectedTierId] = useState(tiers[0]?.id || "default");
  const selectedTier = tiers.find(t => t.id === selectedTierId) || tiers[0];

  // Base fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Dynamic verification fields
  // 1. UPN Student fields
  const [npm, setNpm] = useState("");
  const [major, setMajor] = useState("");
  const [ktmUrl, setKtmUrl] = useState("");
  const [isUploadingKtm, setIsUploadingKtm] = useState(false);

  // 2. General Public fields
  const [institution, setInstitution] = useState("");

  // 3. SRE Member fields
  const [sreBatch, setSreBatch] = useState("");
  const [sreProofUrl, setSreProofUrl] = useState("");
  const [isUploadingSreProof, setIsUploadingSreProof] = useState(false);

  // 4. Custom Questions (Google Form Style)
  const customQuestions = useMemo(() => {
    return Array.isArray(ev.customQuestions) ? ev.customQuestions : [];
  }, [ev]);

  // Dynamic Requirements / Questions based on selected Category
  const activeQuestions = useMemo(() => {
    return customQuestions.filter(q => {
      if (!q.targetTier || q.targetTier === "all") return true;
      return (
        q.targetTier === selectedTier?.id ||
        q.targetTier === selectedTier?.type ||
        (selectedTier?.name && q.targetTier.toLowerCase() === selectedTier.name.toLowerCase())
      );
    });
  }, [customQuestions, selectedTier]);

  const [customAnswers, setCustomAnswers] = useState({});
  const [customUploadingMap, setCustomUploadingMap] = useState({});

  // 5. Payment proof
  const [paymentProofUrl, setPaymentProofUrl] = useState("");
  const [isUploadingPayment, setIsUploadingPayment] = useState(false);

  // UI state
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [submittedData, setSubmittedData] = useState(null);

  // Auto-close check based on registrationDeadline
  const isClosed = useMemo(() => {
    if (!ev.registrationDeadline) return false;
    return new Date() > new Date(ev.registrationDeadline);
  }, [ev.registrationDeadline]);

  function detectTierType(name = "") {
    const lower = name.toLowerCase();
    if (lower.includes("upn") || lower.includes("student") || lower.includes("mahasiswa")) return "upn";
    if (lower.includes("sre") || lower.includes("member") || lower.includes("anggota")) return "sre";
    return "general";
  }

  // Upload handler for files (KTM, SRE proof, custom questions, payment proof)
  const handleUploadFile = async (file, type, customKey = null) => {
    if (!file) return;

    if (type === "ktm") setIsUploadingKtm(true);
    if (type === "sre") setIsUploadingSreProof(true);
    if (type === "payment") setIsUploadingPayment(true);
    if (type === "custom" && customKey) {
      setCustomUploadingMap(p => ({ ...p, [customKey]: true }));
    }

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("type", type);
      fd.append("eventId", ev.id.toString());
      if (ev.driveFolderId) {
        fd.append("driveFolderId", ev.driveFolderId);
      }

      const res = await fetch("/api/events/upload", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (res.ok && data.url) {
        if (type === "ktm") setKtmUrl(data.url);
        if (type === "sre") setSreProofUrl(data.url);
        if (type === "payment") setPaymentProofUrl(data.url);
        if (type === "custom" && customKey) {
          setCustomAnswers(p => ({ ...p, [customKey]: data.url }));
        }
      } else {
        alert(data.error || (language === "id" ? "Gagal mengunggah berkas" : "Failed to upload file"));
      }
    } catch {
      alert(language === "id" ? "Terjadi kesalahan koneksi saat mengunggah berkas" : "Connection error while uploading file");
    } finally {
      if (type === "ktm") setIsUploadingKtm(false);
      if (type === "sre") setIsUploadingSreProof(false);
      if (type === "payment") setIsUploadingPayment(false);
      if (type === "custom" && customKey) {
        setCustomUploadingMap(p => ({ ...p, [customKey]: false }));
      }
    }
  };

  const handleCopyText = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 2500);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (isClosed) {
      setErrorMessage(language === "id"
        ? "Pendaftaran untuk kegiatan ini telah ditutup karena telah melewati batas waktu (deadline)."
        : "Registration for this event is closed because the deadline has passed.");
      return;
    }

    // Validation
    if (!fullName.trim() || !email.trim()) {
      setErrorMessage(language === "id" 
        ? "Nama lengkap dan email aktif wajib diisi." 
        : "Full name and active email are required.");
      return;
    }

    if (!phone.trim()) {
      setErrorMessage(language === "id" 
        ? "Nomor WhatsApp wajib diisi untuk koordinasi dan konfirmasi tiket." 
        : "WhatsApp phone number is required for ticket coordination.");
      return;
    }

    const tierType = selectedTier?.type || "general";

    if (tierType === "upn") {
      if (!npm.trim() || !major.trim()) {
        setErrorMessage(language === "id" 
          ? "NPM dan Jurusan wajib diisi untuk verifikasi Mahasiswa UPN." 
          : "NPM and Major are required for UPN Student verification.");
        return;
      }
      if (!ktmUrl) {
        setErrorMessage(language === "id" 
          ? "Foto Kartu Tanda Mahasiswa (KTM) wajib diunggah." 
          : "Student ID Card (KTM) photo or document must be uploaded.");
        return;
      }
    } else if (tierType === "sre") {
      if (!sreBatch.trim()) {
        setErrorMessage(language === "id" 
          ? "Batch / Divisi SRE wajib diisi." 
          : "SRE Batch & Division are required.");
        return;
      }
    } else if (tierType === "general") {
      if (!institution.trim()) {
        setErrorMessage(language === "id" 
          ? "Asal Instansi / Universitas / Perusahaan wajib diisi." 
          : "Institution / University / Company name is required.");
        return;
      }
    }

    // Dynamic questions validation for active tier
    for (const q of activeQuestions) {
      if (q.required) {
        const val = customAnswers[q.id || q.label];
        if (!val || (typeof val === "string" && !val.trim())) {
          setErrorMessage(language === "id"
            ? `Persyaratan "${q.label || q.question}" wajib diisi / diunggah.`
            : `Requirement "${q.label || q.question}" is mandatory.`);
          return;
        }
      }
    }

    if (ev.isPaid && selectedTier?.price > 0 && !paymentProofUrl) {
      setErrorMessage(language === "id" 
        ? "Bukti transfer pembayaran wajib diunggah." 
        : "Proof of payment transfer receipt must be uploaded.");
      return;
    }

    setIsSubmitting(true);

    const verificationData = {
      tierType,
      ...(tierType === "upn" ? { npm: npm.trim(), major: major.trim(), ktmUrl } : {}),
      ...(tierType === "sre" ? { sreBatch: sreBatch.trim(), sreProofUrl } : {}),
      ...(tierType === "general" ? { institution: institution.trim() } : {}),
    };

    try {
      const res = await fetch(`/api/events/${ev.id}/registrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          institution: tierType === "general" ? institution : (tierType === "upn" ? `UPN Veteran Jawa Timur (${major})` : "SRE SC UPNVJT"),
          teamName: null,
          ticketTierId: selectedTier.id,
          ticketTierName: selectedTier.name,
          ticketPrice: selectedTier.price || 0,
          paymentProofUrl: paymentProofUrl || null,
          verificationData,
          customAnswers,
          notes: null,
          registrationType: ev.registrationType || "OPEN",
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setSubmittedData({
          registration: data.registration,
          tier: selectedTier,
        });
      } else {
        setErrorMessage(data.error || (language === "id" ? "Gagal mengirimkan pendaftaran" : "Failed to submit registration"));
      }
    } catch {
      setErrorMessage(language === "id" 
        ? "Terjadi kesalahan jaringan saat mengirimkan data" 
        : "Network error while submitting data");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0bb37e] dark:bg-[#07130e] text-slate-900 dark:text-slate-100 pt-28 pb-20 px-4 sm:px-6 lg:px-8 selection:bg-yellow-300 dark:selection:bg-emerald-400 selection:text-slate-950 transition-colors duration-300 relative overflow-hidden">
      
      {/* Decorative Background Lighting */}
      <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[600px] bg-yellow-300/15 dark:bg-emerald-500/10 blur-[150px] rounded-full pointer-events-none" />
      <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-yellow-300/10 dark:bg-emerald-500/10 blur-[100px] pointer-events-none" />

      <div className="max-w-3xl mx-auto relative z-10">
        
        {/* Navigation Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/events"
            className="inline-flex items-center gap-2 text-xs font-bold text-white hover:text-yellow-300 dark:text-slate-300 dark:hover:text-emerald-400 transition-colors bg-black/15 dark:bg-white/5 px-3.5 py-1.5 rounded-full border border-white/20 dark:border-white/10"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t("visitor.rsvp.back_to_events")}</span>
          </Link>

          {ev.spreadsheetUrl && (
            <span className="inline-flex items-center gap-1.5 text-[10px] text-white dark:text-emerald-400 font-bold bg-white/20 dark:bg-emerald-500/10 px-3 py-1.5 rounded-full border border-white/30 dark:border-emerald-500/20 backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-emerald-300 dark:bg-emerald-400 animate-pulse" />
              <span>{t("visitor.rsvp.synced_sheets")}</span>
            </span>
          )}
        </div>

        {/* ─── SUCCESS CONFIRMATION STATE ─── */}
        {submittedData ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-10 backdrop-blur-2xl shadow-2xl text-center space-y-6"
          >
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(16,185,129,0.2)]">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block mb-1">
                {t("visitor.rsvp.success_badge")}
              </span>
              <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-slate-900 dark:text-white">
                {t("visitor.rsvp.success_title")}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-lg mx-auto leading-relaxed">
                {t("visitor.rsvp.success_desc", { title: ev.title })}
              </p>
            </div>

            {/* Ticket Card Summary */}
            <div className="bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-2xl p-5 text-left space-y-3 max-w-md mx-auto shadow-sm">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-white/10">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {t("visitor.rsvp.reg_number")}
                </span>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  #REG-{submittedData.registration?.id || Math.floor(1000 + Math.random() * 9000)}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400">{t("visitor.rsvp.full_name")}</span>
                <span className="font-bold text-slate-900 dark:text-white">{fullName}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400">{t("visitor.rsvp.ticket_category")}</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">{submittedData.tier?.name}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400">{t("visitor.rsvp.ticket_fee")}</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {submittedData.tier?.price > 0 ? `IDR ${submittedData.tier.price.toLocaleString("id-ID")}` : t("visitor.rsvp.free")}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-200 dark:border-white/10">
                <span className="text-slate-500 dark:text-slate-400">{t("visitor.rsvp.rsvp_status")}</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  {t("visitor.rsvp.status_pending")}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {t("visitor.rsvp.email_notice", { email })}
            </p>

            <div className="pt-2">
              <Link
                href="/events"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition-all"
              >
                <span>{t("visitor.rsvp.back_to_event_btn")}</span>
              </Link>
            </div>
          </motion.div>
        ) : (
          /* ─── MAIN RSVP FORM ─── */
          <div className="space-y-6">
            
            {/* EVENT HEADER CARD (NO BANNER IMAGE, CLEAN & ELEGANT) */}
            <div className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-9 shadow-2xl backdrop-blur-2xl transition-all duration-300">
              
              {/* Badges */}
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider">
                  {ev.category || "SEMINAR"}
                </span>
                {ev.registrationDeadline ? (
                  isClosed ? (
                    <span className="px-3 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-400 text-[10px] font-black uppercase tracking-wider">
                      {language === "id" ? "PENDAFTARAN DITUTUP" : "REGISTRATION CLOSED"}
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                      {language === "id" ? "Batas Pendaftaran:" : "Deadline:"} {formatJakartaDisplay(ev.registrationDeadline, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }, language === "id" ? "id-ID" : "en-US")} WIB
                    </span>
                  )
                ) : (
                  <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                    {t("visitor.rsvp.registration_open")}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  {ev.isPaid ? "BERBAYAR" : t("visitor.rsvp.free")}
                </span>
              </div>

              {/* Event Title */}
              <h1 className="text-2xl sm:text-4xl font-display font-black tracking-tight text-slate-900 dark:text-white leading-tight mb-4">
                {ev.title}
              </h1>

              {/* Event Description */}
              {ev.description && (
                <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-normal mb-6 whitespace-pre-line p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-black/25 border border-slate-200/80 dark:border-white/5">
                  {ev.description}
                </div>
              )}

              {/* Meta Info: Date & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">Waktu & Tanggal</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatJakartaDisplay(ev.eventDate, undefined, language === "id" ? "id-ID" : "en-US")} {t("visitor.rsvp.wib")}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">Lokasi / Platform</span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate block">
                      {ev.location || "Online / Zoom Meeting"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* FORM BODY OR CLOSED NOTICE */}
            {isClosed ? (
              <div className="bg-white/95 dark:bg-[#0a1612]/95 border border-red-500/30 rounded-3xl p-8 sm:p-12 text-center space-y-5 shadow-2xl backdrop-blur-2xl">
                <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-500 flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(239,68,68,0.2)]">
                  <Clock className="w-8 h-8" />
                </div>
                <div>
                  <span className="text-[11px] font-black uppercase tracking-widest text-red-500 block mb-1">
                    {language === "id" ? "BATAS WAKTU BERAKHIR" : "DEADLINE EXPIRED"}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-slate-900 dark:text-white">
                    {language === "id" ? "Pendaftaran Telah Ditutup" : "Registration is Closed"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-lg mx-auto leading-relaxed">
                    {language === "id"
                      ? `Batas akhir pendaftaran (deadline) untuk kegiatan ini telah berakhir pada ${formatJakartaDisplay(ev.registrationDeadline)} WIB. Terima kasih atas antusiasme Anda.`
                      : `The registration deadline for this event ended on ${formatJakartaDisplay(ev.registrationDeadline, undefined, "en-US")} WIB. Thank you for your interest.`}
                  </p>
                </div>
                <div className="pt-2">
                  <Link
                    href="/events"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-black text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition-all"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{t("visitor.rsvp.back_to_events")}</span>
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
              
              {/* SECTION 1: TICKET CATEGORY SELECTION */}
              <div className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-5 transition-all duration-300">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      {t("visitor.rsvp.step_1_title")}
                    </h2>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      {t("visitor.rsvp.step_1_subtitle")}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 pt-1">
                  {tiers.map((tier) => {
                    const isSelected = selectedTier?.id === tier.id;
                    const isUpn = tier.type === "upn";
                    const isSre = tier.type === "sre";

                    return (
                      <div
                        key={tier.id}
                        onClick={() => setSelectedTierId(tier.id)}
                        className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isSelected
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500 dark:border-emerald-400 shadow-md dark:shadow-[0_0_20px_rgba(16,185,129,0.15)]"
                            : "bg-slate-50/80 dark:bg-white/[0.02] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {tier.name}
                            </span>
                            {tier.badge && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                                {tier.badge}
                              </span>
                            )}
                          </div>
                          {tier.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-light">
                              {tier.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-200 dark:border-white/5">
                          <span className="text-sm sm:text-base font-mono font-black text-emerald-600 dark:text-emerald-400">
                            {tier.price > 0 ? `IDR ${tier.price.toLocaleString("id-ID")}` : t("visitor.rsvp.free")}
                          </span>
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                            isSelected
                              ? "border-emerald-500 bg-emerald-500 text-white dark:text-slate-950"
                              : "border-slate-300 dark:border-white/20"
                          }`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 2: PARTICIPANT INFORMATION */}
              <div className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-5 transition-all duration-300">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      {t("visitor.rsvp.step_2_title")}
                    </h2>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      {t("visitor.rsvp.step_2_subtitle")}
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      {t("visitor.rsvp.fullname_label")} <span className="text-emerald-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder={t("visitor.rsvp.fullname_placeholder")}
                      className="w-full h-11 px-4 bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-medium"
                    />
                  </div>

                  {/* Email & Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        {t("visitor.rsvp.email_label")} <span className="text-emerald-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder={t("visitor.rsvp.email_placeholder")}
                        className="w-full h-11 px-4 bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-medium"
                      />
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                        {t("visitor.rsvp.email_help")}
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        {t("visitor.rsvp.phone_label")} <span className="text-emerald-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        placeholder={t("visitor.rsvp.phone_placeholder")}
                        className="w-full h-11 px-4 bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-mono"
                      />
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                        {t("visitor.rsvp.phone_help")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 3: DYNAMIC VERIFICATION (BASED ON SELECTED CATEGORY) */}
              <AnimatePresence mode="wait">
                {/* 3A. UPN STUDENT VERIFICATION */}
                {selectedTier?.type === "upn" && (
                  <motion.div
                    key="upn_verification"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-5 transition-all duration-300"
                  >
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                        <GraduationCap className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                          {t("visitor.rsvp.upn_verification_title")}
                        </h2>
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold block">
                          {t("visitor.rsvp.upn_verification_badge")}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-500/20 text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-light">
                      {t("visitor.rsvp.upn_verification_desc")}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                          {t("visitor.rsvp.npm_label")} <span className="text-emerald-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={npm}
                          onChange={e => setNpm(e.target.value)}
                          placeholder={t("visitor.rsvp.npm_placeholder")}
                          className="w-full h-11 px-4 bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                          {t("visitor.rsvp.major_label")} <span className="text-emerald-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={major}
                          onChange={e => setMajor(e.target.value)}
                          placeholder={t("visitor.rsvp.major_placeholder")}
                          className="w-full h-11 px-4 bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-medium"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                          {t("visitor.rsvp.ktm_label")} <span className="text-emerald-500">*</span>
                        </label>
                        <div className="flex flex-col sm:flex-row items-center gap-3">
                          <label className={`w-full sm:flex-1 h-12 px-4 rounded-xl border-2 border-dashed border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-500/5 hover:bg-emerald-100/50 dark:hover:bg-emerald-500/10 transition-colors flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-emerald-700 dark:text-emerald-400 ${isUploadingKtm ? "opacity-50 pointer-events-none" : ""}`}>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              onChange={e => handleUploadFile(e.target.files?.[0], "ktm")}
                              className="hidden"
                            />
                            <UploadCloud className="w-4 h-4" />
                            <span>{isUploadingKtm ? t("visitor.rsvp.uploading_ktm") : t("visitor.rsvp.upload_ktm")}</span>
                          </label>

                          {ktmUrl && (
                            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 dark:text-emerald-400 w-full sm:w-auto justify-between">
                              <span className="font-bold truncate max-w-[150px]">{t("visitor.rsvp.uploaded_ktm")}</span>
                              <a href={resolveImageUrl(ktmUrl)} target="_blank" rel="noreferrer" className="text-slate-600 dark:text-slate-300 hover:underline text-[10px] font-bold">
                                {t("visitor.rsvp.view_file")}
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* 3B. GENERAL PUBLIC VERIFICATION */}
                {selectedTier?.type === "general" && (
                  <motion.div
                    key="general_verification"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-5 transition-all duration-300"
                  >
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                        <Globe className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                          {t("visitor.rsvp.general_verification_title")}
                        </h2>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block">
                          {t("visitor.rsvp.general_verification_badge")}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-light">
                      {t("visitor.rsvp.general_verification_desc")}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        {t("visitor.rsvp.institution_label")} <span className="text-emerald-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={institution}
                        onChange={e => setInstitution(e.target.value)}
                        placeholder={t("visitor.rsvp.institution_placeholder")}
                        className="w-full h-11 px-4 bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-medium"
                      />
                    </div>
                  </motion.div>
                )}

                {/* 3C. SRE MEMBER VERIFICATION */}
                {selectedTier?.type === "sre" && (
                  <motion.div
                    key="sre_verification"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-5 transition-all duration-300"
                  >
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                          {t("visitor.rsvp.sre_verification_title")}
                        </h2>
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold block">
                          {t("visitor.rsvp.sre_verification_badge")}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-500/20 text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-light">
                      {t("visitor.rsvp.sre_verification_desc")}
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                          {t("visitor.rsvp.sre_batch_label")} <span className="text-emerald-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={sreBatch}
                          onChange={e => setSreBatch(e.target.value)}
                          placeholder={t("visitor.rsvp.sre_batch_placeholder")}
                          className="w-full h-11 px-4 bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                          {t("visitor.rsvp.sre_proof_label")} (Opsional)
                        </label>
                        <div className="flex flex-col sm:flex-row items-center gap-3">
                          <label className={`w-full sm:flex-1 h-12 px-4 rounded-xl border-2 border-dashed border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-500/5 hover:bg-emerald-100/50 dark:hover:bg-emerald-500/10 transition-colors flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-emerald-700 dark:text-emerald-400 ${isUploadingSreProof ? "opacity-50 pointer-events-none" : ""}`}>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              onChange={e => handleUploadFile(e.target.files?.[0], "sre")}
                              className="hidden"
                            />
                            <UploadCloud className="w-4 h-4" />
                            <span>{isUploadingSreProof ? t("visitor.rsvp.uploading_sre") : t("visitor.rsvp.upload_sre")}</span>
                          </label>

                          {sreProofUrl && (
                            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 dark:text-emerald-400 w-full sm:w-auto justify-between">
                              <span className="font-bold truncate max-w-[150px]">{t("visitor.rsvp.uploaded_sre")}</span>
                              <a href={resolveImageUrl(sreProofUrl)} target="_blank" rel="noreferrer" className="text-slate-600 dark:text-slate-300 hover:underline text-[10px] font-bold">
                                {t("visitor.rsvp.view_file")}
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* SECTION 4: GOOGLE FORM STYLE CUSTOM QUESTIONS (DINAMIS DARI PANITIA) */}
              {activeQuestions.length > 0 && (
                <div className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-5 transition-all duration-300">
                  <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                      <HelpCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                        {t("visitor.rsvp.step_4_title")}
                      </h2>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        {t("visitor.rsvp.step_4_subtitle")}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {activeQuestions.map((q, idx) => {
                      const qId = q.id || `q_${idx}`;
                      const isFile = q.type === "file";
                      const isSelect = q.type === "select";
                      const isTextarea = q.type === "textarea";
                      const options = Array.isArray(q.options)
                        ? q.options
                        : typeof q.options === "string"
                        ? q.options.split(",").map(s => s.trim()).filter(Boolean)
                        : [];

                      return (
                        <div key={qId} className="space-y-2 p-4 rounded-2xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <label className="block text-xs font-bold text-slate-900 dark:text-white">
                              {q.label || q.question} {q.required && <span className="text-emerald-500">*</span>}
                            </label>
                            {q.targetTier && q.targetTier !== "all" && (
                              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                                {t("visitor.rsvp.specific_for")} {selectedTier?.name}
                              </span>
                            )}
                          </div>
                          {q.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-light">
                              {q.description}
                            </p>
                          )}

                          {isFile ? (
                            <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
                              <label className={`w-full sm:flex-1 h-12 px-4 rounded-xl border-2 border-dashed border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-500/5 hover:bg-emerald-100/50 dark:hover:bg-emerald-500/10 transition-colors flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-emerald-700 dark:text-emerald-400 ${customUploadingMap[qId] ? "opacity-50 pointer-events-none" : ""}`}>
                                <input
                                  type="file"
                                  accept="image/*,.pdf"
                                  onChange={e => handleUploadFile(e.target.files?.[0], "custom", qId)}
                                  className="hidden"
                                />
                                <UploadCloud className="w-4 h-4" />
                                <span>{customUploadingMap[qId] ? t("visitor.rsvp.uploading_file") : t("visitor.rsvp.upload_file")}</span>
                              </label>

                              {customAnswers[qId] && (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 dark:text-emerald-400 w-full sm:w-auto justify-between">
                                  <span className="font-bold truncate max-w-[150px]">{t("visitor.rsvp.uploaded_file")}</span>
                                  <a href={resolveImageUrl(customAnswers[qId])} target="_blank" rel="noreferrer" className="text-slate-600 dark:text-slate-300 hover:underline text-[10px] font-bold">
                                    {t("visitor.rsvp.view_file")}
                                  </a>
                                </div>
                              )}
                            </div>
                          ) : isSelect ? (
                            <select
                              required={q.required}
                              value={customAnswers[qId] || ""}
                              onChange={e => setCustomAnswers(p => ({ ...p, [qId]: e.target.value }))}
                              className="w-full h-11 px-4 bg-white dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-medium"
                            >
                              <option value="">{t("visitor.rsvp.select_option")}</option>
                              {options.map((opt, oIdx) => (
                                <option key={oIdx} value={opt} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : isTextarea ? (
                            <textarea
                              required={q.required}
                              rows={3}
                              value={customAnswers[qId] || ""}
                              onChange={e => setCustomAnswers(p => ({ ...p, [qId]: e.target.value }))}
                              placeholder={q.placeholder || ""}
                              className="w-full p-3.5 bg-white dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all resize-none font-medium"
                            />
                          ) : (
                            <input
                              type="text"
                              required={q.required}
                              value={customAnswers[qId] || ""}
                              onChange={e => setCustomAnswers(p => ({ ...p, [qId]: e.target.value }))}
                              placeholder={q.placeholder || ""}
                              className="w-full h-11 px-4 bg-white dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-all font-medium"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SECTION 5: PAYMENT SECTION (IF EVENT IS PAID) */}
              {ev.isPaid && selectedTier?.price > 0 && (
                <div className="bg-white/95 dark:bg-[#0a1612]/95 border border-white/40 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-6 transition-all duration-300">
                  <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                        {t("visitor.rsvp.payment_title")}
                      </h2>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        {t("visitor.rsvp.payment_subtitle")}
                      </span>
                    </div>
                  </div>

                  {/* Summary Amount */}
                  <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-300 tracking-wider block">
                        {t("visitor.rsvp.total_fee")}
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        {selectedTier.name}
                      </span>
                    </div>
                    <span className="text-xl sm:text-2xl font-mono font-black text-emerald-700 dark:text-emerald-400">
                      IDR {selectedTier.price.toLocaleString("id-ID")}
                    </span>
                  </div>

                  {/* QRIS / Bank Transfer Details */}
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 space-y-4">
                    {ev.paymentQrUrl && (
                      <div className="flex flex-col items-center justify-center gap-3.5 py-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider">
                          <QrCode className="w-4 h-4" />
                          <span>{t("visitor.rsvp.scan_qris")}</span>
                        </div>
                        
                        {/* Enlarged High-Resolution QRIS Box */}
                        <div className="w-full max-w-[340px] sm:max-w-[420px] bg-white p-4 sm:p-6 rounded-3xl shadow-2xl border border-slate-200/80 transition-all hover:shadow-[0_10px_35px_rgba(0,0,0,0.15)] flex flex-col items-center">
                          <div className="w-full aspect-square relative flex items-center justify-center">
                            <img
                              src={resolveImageUrl(ev.paymentQrUrl)}
                              alt="QRIS Pembayaran"
                              className="w-full h-full object-contain select-none"
                            />
                          </div>
                          <span className="text-[11px] font-semibold text-slate-400 mt-3 block text-center">
                            Scan via BCA, Mandiri, GoPay, OVO, ShopeePay, DANA, dll.
                          </span>
                        </div>

                        {/* Open / Download Full Resolution Link */}
                        <a
                          href={resolveImageUrl(ev.paymentQrUrl)}
                          target="_blank"
                          rel="noreferrer"
                          download="QRIS-Pembayaran.png"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200/70 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all shadow-sm"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{language === "id" ? "Buka / Unduh Gambar QRIS Penuh" : "Open / Download Full QRIS"}</span>
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      </div>
                    )}

                    {ev.paymentInstructions && (
                      <div>
                        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-200 dark:border-white/10">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {t("visitor.rsvp.payment_instructions")}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(ev.paymentInstructions)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{copiedAccount ? t("visitor.rsvp.copied") : t("visitor.rsvp.copy_account")}</span>
                          </button>
                        </div>
                        <pre className="text-xs font-sans text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed font-light">
                          {ev.paymentInstructions}
                        </pre>
                      </div>
                    )}
                  </div>

                  {/* Upload Payment Receipt */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      {t("visitor.rsvp.upload_receipt")} <span className="text-emerald-500">*</span>
                    </label>
                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      <label className={`w-full sm:flex-1 h-12 px-4 rounded-xl border-2 border-dashed border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-500/5 hover:bg-emerald-100/50 dark:hover:bg-emerald-500/10 transition-colors flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-emerald-700 dark:text-emerald-400 ${isUploadingPayment ? "opacity-50 pointer-events-none" : ""}`}>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={e => handleUploadFile(e.target.files?.[0], "payment")}
                          className="hidden"
                        />
                        <UploadCloud className="w-4 h-4" />
                        <span>{isUploadingPayment ? t("visitor.rsvp.uploading_receipt") : t("visitor.rsvp.upload_receipt")}</span>
                      </label>

                      {paymentProofUrl && (
                        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 dark:text-emerald-400 w-full sm:w-auto justify-between">
                          <span className="font-bold truncate max-w-[150px]">{t("visitor.rsvp.uploaded_receipt")}</span>
                          <a href={resolveImageUrl(paymentProofUrl)} target="_blank" rel="noreferrer" className="text-slate-600 dark:text-slate-300 hover:underline text-[10px] font-bold">
                            {t("visitor.rsvp.view_file")}
                          </a>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block font-light">
                      {t("visitor.rsvp.receipt_help")}
                    </span>
                  </div>
                </div>
              )}

              {/* ERROR ALERT */}
              {errorMessage && (
                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">{errorMessage}</span>
                </div>
              )}

              {/* PRIVACY & SUBMIT BUTTON */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center gap-2 text-[11px] text-white/90 dark:text-slate-400 leading-relaxed font-light">
                  <Lock className="w-3.5 h-3.5 text-yellow-300 dark:text-emerald-400 shrink-0" />
                  <span>{t("visitor.rsvp.terms_note")}</span>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 rounded-2xl bg-yellow-400 hover:bg-yellow-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider shadow-xl hover:shadow-2xl transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                >
                  {isSubmitting ? (
                    <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>{t("visitor.rsvp.submit_btn")}</span>
                      <Send className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
