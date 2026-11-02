"use client";

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  Crown, Swords, Calendar, Zap, CheckCircle2, Clock,
  ExternalLink, Send, X, AlertTriangle, UploadCloud,
  LinkIcon, FileText, Sparkles,
  Target, Gamepad2, Play, Lock, FileCheck,
  BookOpen, Presentation, Share2,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatJakartaDisplay } from "@/lib/dateUtils";
import { normalizeHtmlImages } from "@/lib/imageUrl";
import {
  parseBool,
  getQuestType,
  getStatus,
  getStatusLabel,
  STATUS_CONFIG,
} from "../utils/taskHelpers";

export default function QuestDetailModal({ task, submission, onClose, onSubmitSuccess, isLocked = false }) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const fileRef = useRef(null);
  const [type, setType] = useState(task?.submissionType === "LINK" ? "link" : "file");
  const [url, setUrl] = useState(submission?.fileUrl ?? "");
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  // Lock body & document scroll when modal is active
  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, []);

  const status = getStatus(task.id, submission ? [submission] : []);
  const isOverdue = task.deadline && new Date(task.deadline) < new Date();
  const isLateSubmissionBlocked = task.allowLateSubmission === false && isOverdue;
  const canSubmit = !isLocked && !isLateSubmissionBlocked && (status === "NOT_STARTED" || status === "REJECTED");
  const statusCfg = STATUS_CONFIG[status];
  const statusLabel = isLocked
    ? (language === "en" ? "Locked" : "Terkunci")
    : isLateSubmissionBlocked
    ? (language === "en" ? "Closed (Overdue)" : "Ditutup (Lewat DL)")
    : getStatusLabel(status, t);
  const questType = getQuestType(task);
  const isMain = questType === "MAIN";

  const maxMb = task?.maxUploadSizeMb || 10;
  const allowMulti = task?.allowMultipleFiles ?? false;

  const validateAndSetFiles = (rawFiles) => {
    setError("");
    let incoming = Array.from(rawFiles || []);

    for (const f of incoming) {
      if (f.size > 4.5 * 1024 * 1024) {
        setError(
          language === "en"
            ? `File "${f.name}" is ${(f.size / (1024 * 1024)).toFixed(1)} MB (exceeds 4.5 MB limit).`
            : `Berkas "${f.name}" berukuran ${(f.size / (1024 * 1024)).toFixed(1)} MB (melebihi batas 4.5 MB).`
        );
        return;
      }
      if (f.size > maxMb * 1024 * 1024) {
        setError(
          t("member_tasks.modal.error_file_size", {
            name: f.name,
            size: (f.size / (1024 * 1024)).toFixed(1),
            max: maxMb,
          }) || `Ukuran berkas "${f.name}" (${(f.size / (1024 * 1024)).toFixed(1)} MB) melebihi batas maksimal ${maxMb} MB.`
        );
        return;
      }
    }

    if (!allowMulti) {
      setFiles(incoming.slice(0, 1));
    } else {
      setFiles((prev) => {
        const combined = [...prev];
        for (const file of incoming) {
          if (!combined.some((f) => f.name === file.name && f.size === file.size)) {
            combined.push(file);
          }
        }
        return combined;
      });
    }
  };

  const removeFileAtIndex = (indexToRemove) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    validateAndSetFiles(e.dataTransfer.files);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const fd = new FormData();
      fd.append("type", type);

      if (type === "link") {
        if (!url.trim()) {
          setError(t("member_tasks.modal.error_empty_link") || "Link tidak boleh kosong.");
          setLoading(false);
          return;
        }
        fd.append("fileUrl", url.trim());
      } else {
        if (files.length === 0) {
          setError(t("member_tasks.modal.error_no_file") || "Pilih file terlebih dahulu.");
          setLoading(false);
          return;
        }
        for (const f of files) {
          if (f.size > maxMb * 1024 * 1024) {
            setError(
              t("member_tasks.modal.error_file_size", {
                name: f.name,
                size: (f.size / (1024 * 1024)).toFixed(1),
                max: maxMb,
              }) || `Ukuran berkas "${f.name}" melebihi batas maksimal ${maxMb} MB.`
            );
            setLoading(false);
            return;
          }
          fd.append("file", f);
        }
      }

      const res = await fetch(`/api/tasks/${task.id}/submissions`, { method: "POST", body: fd });
      let data = {};
      const resText = await res.text();

      try {
        data = JSON.parse(resText);
      } catch (jsonErr) {
        if (res.status === 413 || resText.toLowerCase().includes("request entity too large") || resText.toLowerCase().includes("payload too large")) {
          throw new Error(
            language === "en"
              ? `File size is too large (max ${maxMb} MB). Please reduce file size.`
              : `Ukuran berkas terlalu besar (melebihi batas ${maxMb} MB). Harap kompres file.`
          );
        }
        throw new Error(resText || `Gagal mengirim submisi (Error ${res.status})`);
      }

      if (!res.ok) {
        throw new Error(data.error ?? (language === "en" ? "Failed to submit assignment." : "Gagal mengirim submisi tugas."));
      }

      setSuccess(t("member_tasks.modal.success_msg") || "Quest berhasil diselesaikan! Menunggu review dari pengurus.");
      onSubmitSuccess(data.submission);
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const modalNode = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 md:p-6 bg-black/75 backdrop-blur-md overflow-y-auto overscroll-contain"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 15 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        className="w-full max-w-2xl max-h-[88vh] sm:max-h-[90vh] flex flex-col bg-white dark:bg-[#07130e] border border-slate-200 dark:border-white/10 rounded-xl shadow-2xl overflow-hidden relative my-auto overscroll-contain select-text selection:bg-emerald-500/25 selection:text-emerald-950 dark:selection:text-emerald-100"
      >
        {/* Header */}
        <div className="flex items-start justify-between p-4 sm:p-6 pb-3 sm:pb-4 bg-white dark:bg-[#07130e] border-b border-slate-100 dark:border-white/5 shrink-0">
          <div className="flex-1 pr-3 min-w-0">
            <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-black px-2.5 py-0.5 sm:py-1 rounded-md border uppercase tracking-wider ${
                  isMain
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/25"
                    : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/20"
                }`}
              >
                {isMain ? <Crown className="w-3 h-3 fill-current" /> : <Swords className="w-3 h-3" />}
                {isMain
                  ? (t("member_tasks.main_quest_badge") || "Main Quest")
                  : (t("member_tasks.side_quest_badge") || "Side Quest")}
              </span>

              <span
                className={`inline-flex items-center text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 sm:py-1 rounded-md border ${
                  task.isRequired !== false
                    ? "bg-red-500/10 text-red-600 dark:red-400 border-red-500/20"
                    : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                }`}
              >
                {task.isRequired !== false
                  ? (t("member_tasks.badge_mandatory") || "Wajib")
                  : (t("member_tasks.badge_optional") || "Opsional")}
              </span>

              <span
                className={`text-[9px] sm:text-[10px] font-black px-2.5 py-0.5 sm:py-1 rounded-md border uppercase tracking-wider flex items-center gap-1 ${
                  isLocked
                    ? "bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/40 border-slate-200 dark:border-white/10"
                    : statusCfg.badge
                }`}
              >
                {isLocked && <Lock className="w-3 h-3" />}
                {statusLabel}
              </span>

              {task.rewardXp > 0 ? (
                <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-black text-amber-700 dark:text-amber-300 font-mono ml-auto">
                  <Zap className="w-3.5 h-3.5 fill-amber-400" />
                  <span>+{task.rewardXp} XP</span>
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/60 font-mono ml-auto">
                  <Clock className="w-2.5 h-2.5 text-slate-400" />
                  <span>{language === "en" ? "Manual Review" : "Penilaian Manual"}</span>
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white leading-snug flex items-center gap-1.5 truncate">
              {isLocked && <Lock className="w-4 h-4 text-slate-400 dark:text-white/40 shrink-0" />}
              <span className="truncate">{task.title}</span>
            </h2>
          </div>

          <button
            onClick={onClose}
            className="p-2 sm:p-2.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-400 dark:text-white/40 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto flex-1 overscroll-contain">
          {/* Prerequisite Locked Alert Banner */}
          {isLocked && (
            <div className="p-4 sm:p-4.5 bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-xl flex items-start gap-3.5 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/50 border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">
                  {language === "en" ? "Side Quest Locked (Prerequisite Required)" : "Misi Terkunci (Prasyarat Belum Terpenuhi)"}
                </h4>
                <p className="text-xs text-slate-600 dark:text-white/70 leading-relaxed font-normal">
                  {language === "en"
                    ? `This Side Quest is locked. You must complete and receive an APPROVED status on "${task.prerequisiteTask?.title || "Prerequisite Main Quest"}" to unlock.`
                    : `Side Quest ini sedang terkunci. Anda harus menyelesaikan dan menunggu status APPROVED pada Main Quest "${task.prerequisiteTask?.title || "Misi Utama Prasyarat"}" terlebih dahulu sebelum dapat mengerjakan tugas ini.`}
                </p>
              </div>
            </div>
          )}

          {/* Strict Deadline Overdue Lockout Banner */}
          {isLateSubmissionBlocked && status !== "APPROVED" && (
            <div className="p-5 bg-rose-500/10 border border-rose-500/25 rounded-xl flex items-start gap-3.5 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-500 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-black text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                  {language === "en" ? "Submission Closed (Deadline Passed)" : "Pengumpulan Ditutup (Melewati Tenggat Waktu)"}
                </h4>
                <p className="text-xs text-slate-600 dark:text-white/70 leading-relaxed">
                  {language === "en"
                    ? "This quest has a strict deadline and no longer accepts submissions after the due date."
                    : "Tugas ini memberlakukan batas waktu ketat. Pengumpulan submisi sudah ditutup karena telah melewati batas tenggat waktu yang ditentukan."}
                </p>
              </div>
            </div>
          )}

          {/* 3 Structured Quest Content Sections */}
          <div className="space-y-4">
            {/* 1. Pendahuluan */}
            {task.introduction && (
              <div className="bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5 rounded-xl p-4 sm:p-5 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                  {language === "en" ? "1. Introduction & Context" : "1. Pendahuluan"}
                </span>
                <div
                  className="text-xs sm:text-sm text-slate-700 dark:text-white/80 leading-relaxed font-normal prose prose-sm dark:prose-invert max-w-none break-words select-text cursor-text selection:bg-emerald-500/25 selection:text-emerald-950 dark:selection:text-emerald-100 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:rounded-xl [&_a]:text-emerald-500 [&_a]:underline"
                  dangerouslySetInnerHTML={{ __html: normalizeHtmlImages(task.introduction) }}
                />
              </div>
            )}

            {/* 2. Tugas / Pertanyaan */}
            {task.instructions && (
              <div className="bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5 rounded-xl p-4 sm:p-5 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-emerald-500" />
                  {!isMain
                    ? (language === "en" ? "2. Side Quest Instructions" : "2. Arahan Pengerjaan")
                    : (language === "en" ? "2. Main Quest Tasks & Questions" : "2. Tugas & Pertanyaan")}
                </span>
                <div
                  className="text-xs sm:text-sm text-slate-700 dark:text-white/80 leading-relaxed font-normal prose prose-sm dark:prose-invert max-w-none break-words select-text cursor-text selection:bg-emerald-500/25 selection:text-emerald-950 dark:selection:text-emerald-100 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:rounded-xl [&_a]:text-emerald-500 [&_a]:underline"
                  dangerouslySetInnerHTML={{ __html: normalizeHtmlImages(task.instructions) }}
                />
              </div>
            )}

            {/* 3. Arahan Pengumpulan */}
            {task.submissionGuidelines && (
              <div className="bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 sm:p-5 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <FileCheck className="w-3.5 h-3.5 text-amber-500" />
                  {language === "en" ? "3. Submission Guidelines" : "3. Arahan Pengumpulan"}
                </span>
                <div
                  className="text-xs sm:text-sm text-slate-700 dark:text-white/80 leading-relaxed font-normal prose prose-sm dark:prose-invert max-w-none break-words select-text cursor-text selection:bg-amber-500/25 selection:text-amber-950 dark:selection:text-amber-100 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:rounded-xl [&_a]:text-amber-500 [&_a]:underline"
                  dangerouslySetInnerHTML={{ __html: normalizeHtmlImages(task.submissionGuidelines) }}
                />
              </div>
            )}
          </div>

          {/* Related Learning Module (Materi PPT) Card */}
          {task.pptModule && (
            <div className="p-4 bg-gradient-to-r from-teal-500/10 via-emerald-500/10 to-teal-500/10 border border-teal-500/25 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Presentation className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 block">
                    {language === "en" ? "Related Learning Module" : "Modul Materi Pembelajaran Terkait"}
                  </span>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {task.pptModule.title}
                  </h4>
                </div>
              </div>
              <Link
                href={`/member/materi/${task.pptModule.slug || task.pptModule.id}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-sm transition-all shrink-0 ml-auto sm:ml-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{language === "en" ? "Study Material" : "Buka Modul Materi"}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </Link>
            </div>
          )}

          {/* Deadline & Upload Limits */}
          <div className="flex flex-wrap gap-2.5">
            {(() => {
              const isApproved = submission?.status === "APPROVED";
              const isOverdue = !isApproved && task.deadline && new Date(task.deadline) < new Date();
              return (
                <span
                  className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border ${
                    isOverdue
                      ? "bg-rose-500/10 border-rose-500/20 text-rose-500"
                      : "bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/50"
                  }`}
                >
                  <Calendar className={`w-3.5 h-3.5 ${isOverdue ? "text-rose-500" : ""}`} />
                  {t("member_tasks.modal.deadline") || "Tenggat Waktu"}:{" "}
                  {formatJakartaDisplay(task.deadline, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  }, language === "en" ? "en-US" : "id-ID")} WIB
                  {isOverdue && (
                    <span className="ml-1 text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-rose-500 text-white">
                      {t("member_tasks.modal.overdue_tag") || "Lewat Waktu"}
                    </span>
                  )}
                </span>
              );
            })()}

            <span className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-500">
              {type === "link" ? (
                <><LinkIcon className="w-3.5 h-3.5" /> {t("member_tasks.modal.link_type") || "Tautan / URL Online"}</>
              ) : task.submissionType === "TTS" || task.ttsCrosswordId ? (
                <><Gamepad2 className="w-3.5 h-3.5" /> Teka-Teki Silang (TTS)</>
              ) : task.submissionType === "FORM" || task.formTemplateId ? (
                <><FileText className="w-3.5 h-3.5" /> Formulir Dinamis</>
              ) : (
                <><UploadCloud className="w-3.5 h-3.5" /> {t("member_tasks.modal.file_type") || "Unggah Berkas"}</>
              )}
            </span>

            {type === "file" && task.submissionType !== "TTS" && task.submissionType !== "FORM" && (
              <>
                <span className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
                  {language === "en" ? `Max ${maxMb} MB` : `Maks ${maxMb} MB`}
                </span>
                <span className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400">
                  {allowMulti
                    ? (language === "en" ? "Multi-File Support" : "Dukungan Multi-File")
                    : (language === "en" ? "1 File Only" : "1 File Saja")}
                </span>
              </>
            )}

            {parseBool(task.enableSpeedBonus, true) && (
              <span className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
                <Zap className="w-3.5 h-3.5" />
                {language === "en" ? "Speed Bonus Active (+1 - 10 XP)" : "Bonus Kecepatan Aktif (+1 - 10 XP)"}
              </span>
            )}
          </div>

          {/* Action Sections */}
          {isLocked ? (
            <div className="p-8 bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 rounded-xl text-center space-y-2.5">
              <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-400 dark:text-white/40 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-black text-slate-800 dark:text-white">
                {language === "en" ? "Submission Locked" : "Akses Pengerjaan Terkunci"}
              </h4>
              <p className="text-xs text-slate-500 dark:text-white/50 max-w-sm mx-auto leading-relaxed">
                {language === "en"
                  ? `Complete "${task.prerequisiteTask?.title || "Main Quest"}" and get APPROVED status first to unlock this quest.`
                  : `Selesaikan "${task.prerequisiteTask?.title || "Main Quest"}" dan tunggu hingga disetujui (APPROVED) untuk membuka akses pengerjaan quest ini.`}
              </p>
            </div>
          ) : (
            <>
              {/* Reviewer Feedback (Approved) */}
              {status === "APPROVED" && submission?.feedback && (
                <div className="flex items-start gap-3 p-4 bg-emerald-500/10 border border-emerald-500/25 rounded-xl shadow-sm">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                      <p className="text-xs font-black text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                        {language === "en" ? "Reviewer & Mentor Evaluation:" : "Catatan & Evaluasi Mentor / Reviewer:"}
                      </p>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 font-mono">
                        +{submission.xpEarned ?? task.rewardXp} XP
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-white/85 leading-relaxed whitespace-pre-line font-medium">
                      {submission.feedback}
                    </p>
                  </div>
                </div>
              )}

              {/* Rejected feedback */}
              {status === "REJECTED" && submission?.feedback && (
                <div className="flex items-start gap-3 p-4 bg-rose-500/8 border border-rose-500/20 rounded-xl shadow-sm">
                  <AlertTriangle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black text-rose-600 dark:text-rose-400 mb-1 uppercase tracking-wider">
                      {t("member_tasks.modal.feedback_reviewer") || "Catatan Revisi Reviewer:"}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-white/80 leading-relaxed whitespace-pre-line">{submission.feedback}</p>
                  </div>
                </div>
              )}

              {/* Current submission preview */}
              {(status === "PENDING" || status === "APPROVED") && (
                submission?.score !== null && submission?.score !== undefined ? (
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/25 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                          {task.submissionType === "TTS" || task.ttsCrosswordId
                            ? (language === "en" ? "Crossword Result" : "Hasil Pengerjaan TTS")
                            : task.submissionType === "FORM" || task.formTemplateId
                            ? (language === "en" ? "Form / Quiz Result" : "Hasil Pengerjaan Formulir")
                            : (language === "en" ? "Submission Result" : "Hasil Pengerjaan")}
                        </span>
                      </div>
                      <span className="text-xs font-black text-amber-500 flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 fill-amber-400" />
                        +{submission.xpEarned ?? task.rewardXp} XP
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center pt-1">
                      <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-current/10">
                        <span className="text-[10px] opacity-60 font-bold block">{language === "en" ? "Score" : "Skor"}</span>
                        <span className="text-sm font-black text-emerald-500">{submission.score}%</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold block">{language === "en" ? "Correct" : "Benar"}</span>
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{submission.correctCount ?? 0}</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                        <span className="text-[10px] text-rose-500 font-bold block">{language === "en" ? "Wrong" : "Salah"}</span>
                        <span className="text-sm font-black text-rose-500">
                          {submission.totalQuestions !== undefined && submission.totalQuestions !== null
                            ? Math.max(0, submission.totalQuestions - (submission.correctCount ?? 0))
                            : (submission.wrongCount ?? 0)}
                        </span>
                      </div>
                    </div>

                    {(task.submissionType === "TTS" || task.ttsCrosswordId) && (
                      <div className="pt-2 border-t border-emerald-500/20 flex items-center justify-between">
                        <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 font-medium">
                          {language === "en" ? "Achievement card ready to share" : "Kartu hasil & skor siap dibagikan"}
                        </span>
                        <Link
                          href={`/games/tts/${task.ttsCrosswordId || 1}?taskId=${task.id}&share=1`}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 dark:hover:text-emerald-300 underline underline-offset-4 transition-colors"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>{language === "en" ? "Share Score Card" : "Buka & Bagikan Kartu Hasil"}</span>
                        </Link>
                      </div>
                    )}
                  </div>
                ) : submission?.fileUrl ? (
                  <div className={`p-4 rounded-xl border space-y-2.5 ${
                    status === "APPROVED"
                      ? "bg-emerald-500/8 border-emerald-500/20"
                      : "bg-amber-500/8 border-amber-500/20"
                  }`}>
                    <div className="flex items-center gap-3">
                      {status === "APPROVED" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-500 flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className={`text-xs font-black uppercase tracking-wider ${
                            status === "APPROVED"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400"
                          }`}>
                            {status === "APPROVED"
                              ? (language === "en" ? "Quest Approved" : "Laporan Tugas Disetujui")
                              : (language === "en" ? "Under Review by Mentor" : "Sedang Ditinjau oleh Mentor")}
                          </p>
                          {status === "APPROVED" ? (
                            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 font-mono">
                              +{submission.xpEarned ?? task.rewardXp ?? 0} XP
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              {language === "en" ? "XP will be awarded upon review" : "XP dinilai saat peninjauan"}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-white/40 truncate mt-0.5">{submission.fileUrl}</p>
                      </div>
                      <a
                        href={submission.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`p-1.5 rounded-lg transition-colors flex-shrink-0 ${
                          status === "APPROVED"
                            ? "hover:bg-emerald-500/20 text-emerald-500"
                            : "hover:bg-amber-500/20 text-amber-500"
                        }`}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                ) : null
              )}

              {/* Submit Form (Only for File or Link tasks) */}
              {canSubmit && task.submissionType !== "TTS" && task.submissionType !== "FORM" && (
                <form onSubmit={handleSubmit} className="space-y-4 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-white/80">
                      {t("member_tasks.modal.submission_label") || "Kumpulkan Hasil Quest:"}
                    </span>
                  </div>

                  {/* Link input */}
                  {type === "link" && (
                    <div className="relative">
                      <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-white/30" />
                      <input
                        type="url"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        placeholder={t("member_tasks.modal.link_placeholder") || "https://drive.google.com/... atau tautan Figma/Github"}
                        className="w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/25 focus:outline-none focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/10 transition-all"
                      />
                    </div>
                  )}

                  {/* File drop zone */}
                  {type === "file" && (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`border-2 border-dashed rounded-xl p-6 text-center transition-all ${
                        isDragging
                          ? "border-emerald-500 bg-emerald-500/5 scale-[1.01]"
                          : "border-slate-200 dark:border-white/10 hover:border-emerald-500/40 bg-slate-50 dark:bg-white/[0.01]"
                      }`}
                    >
                      <input
                        type="file"
                        ref={fileRef}
                        multiple={allowMulti}
                        className="hidden"
                        onChange={(e) => validateAndSetFiles(e.target.files)}
                      />

                      <div className="flex flex-col items-center gap-2">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                          <UploadCloud className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-bold text-slate-700 dark:text-white/80">
                          {t("member_tasks.modal.dropzone_title") || "Pilih berkas atau tarik ke sini"}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-white/30">
                          {t("member_tasks.modal.dropzone_sub", { max: maxMb }) || `Format bebas, maks ${maxMb} MB per berkas`}{" "}
                          {allowMulti && (t("member_tasks.modal.dropzone_multi") || "(Dukungan multi-file aktif)")}
                        </p>
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="mt-2 px-4 py-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-black transition-colors cursor-pointer"
                        >
                          {t("member_tasks.modal.dropzone_browse") || "Jelajahi Berkas"}
                        </button>
                      </div>

                      {/* Selected files list */}
                      {files.length > 0 && (
                        <div className="mt-4 space-y-2 text-left">
                          {files.map((file, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between p-2.5 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <FileText className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                                <span className="text-xs font-medium text-slate-700 dark:text-white/80 truncate">
                                  {file.name}
                                </span>
                                <span className="text-[10px] text-slate-400 flex-shrink-0">
                                  ({(file.size / 1024 / 1024).toFixed(2)} MB)
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeFileAtIndex(idx)}
                                className="p-1 text-slate-400 hover:text-rose-500 rounded-lg transition-colors ml-2 cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Error & Success alerts */}
                  {error && (
                    <div className="flex items-center gap-2 p-3.5 bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-bold rounded-lg">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}
                  {success && (
                    <div className="flex items-center gap-2 p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-bold rounded-lg">
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                      <span>{success}</span>
                    </div>
                  )}

                  {/* Submit button */}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs uppercase tracking-widest rounded-xl shadow-md hover:scale-[1.01] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <div className="w-4 h-4 rounded-full border-2 border-slate-950/30 border-t-slate-950 animate-spin" />
                        <span>{type === "file" ? (t("member_tasks.modal.btn_uploading") || "Mengupload...") : (t("member_tasks.modal.btn_submitting") || "Mengirim...")}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>{status === "REJECTED" ? (t("member_tasks.modal.btn_resubmit") || "Submit Ulang Quest") : (t("member_tasks.modal.btn_submit") || "Kumpulkan Quest & Klaim XP")}</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        {/* Modal Sticky Bottom Footer for Form / TTS Tasks */}
        {!isLocked && (task.submissionType === "FORM" || task.formTemplateId) && (
          <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-white/10 bg-slate-50/90 dark:bg-[#07130e]/95 backdrop-blur-md shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3.5">
            <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto">
              <div className="w-10 h-10 rounded-xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {task.formTemplate?.title || (language === "en" ? "Assignment Form" : "Formulir Penugasan")}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-white/50 truncate mt-0.5">
                  {submission
                    ? (language === "en"
                      ? `Form submitted! (+${submission.xpEarned ?? task.rewardXp} XP earned)`
                      : `Formulir telah dikirim (+${submission.xpEarned ?? task.rewardXp} XP diperoleh)`)
                    : isLateSubmissionBlocked
                    ? (language === "en"
                      ? "Deadline has passed. Form submission is closed."
                      : "Tenggat waktu berakhir. Pengumpulan formulir ditutup.")
                    : (language === "en"
                      ? "Fill and submit the response form to complete this quest."
                      : "Isi dan kirimkan formulir tanggapan untuk menyelesaikan tugas.")}
                </p>
              </div>
            </div>
            {submission ? (
              <div className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center justify-center gap-2 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{language === "en" ? "Form Submitted" : "Sudah Dikirim"}</span>
              </div>
            ) : isLateSubmissionBlocked ? (
              <div className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center gap-2 shrink-0 opacity-80 cursor-not-allowed">
                <Lock className="w-3.5 h-3.5" />
                <span>{language === "en" ? "Submission Closed" : "Pengumpulan Ditutup"}</span>
              </div>
            ) : (
              <Link
                href={`/f/${task.formTemplate?.uuid || task.formTemplateId || ""}`}
                target="_blank"
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-teal-600/20 transition-all shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{language === "en" ? "Open Form" : "Buka Formulir"}</span>
              </Link>
            )}
          </div>
        )}

        {!isLocked && (task.submissionType === "TTS" || task.ttsCrosswordId) && (
          <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-white/10 bg-slate-50/90 dark:bg-[#07130e]/95 backdrop-blur-md shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3.5">
            <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto">
              <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {task.ttsCrossword?.title || (language === "en" ? "Interactive Crossword" : "Teka-Teki Silang (TTS)")}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-white/50 truncate mt-0.5">
                  {submission
                    ? (language === "en"
                      ? `Crossword completed! Score: ${submission.score ?? 100}% (+${submission.xpEarned ?? task.rewardXp} XP)`
                      : `TTS selesai dikerjakan (Skor: ${submission.score ?? 100}%, +${submission.xpEarned ?? task.rewardXp} XP)`)
                    : isLateSubmissionBlocked
                    ? (language === "en"
                      ? "Deadline has passed. Crossword submission is closed."
                      : "Tenggat waktu berakhir. Pengumpulan TTS ditutup.")
                    : (language === "en"
                      ? "Solve all grid questions to claim XP (1x attempt)."
                      : "Selesaikan seluruh kotak teka-teki silang untuk klaim XP (1x pengerjaan).")}
                </p>
              </div>
            </div>
            {submission ? (
              <div className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center justify-center gap-2 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{language === "en" ? "Completed (1x)" : "Sudah Dikerjakan (1x)"}</span>
              </div>
            ) : isLateSubmissionBlocked ? (
              <div className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center gap-2 shrink-0 opacity-80 cursor-not-allowed">
                <Lock className="w-3.5 h-3.5" />
                <span>{language === "en" ? "Submission Closed" : "Pengumpulan Ditutup"}</span>
              </div>
            ) : (
              <Link
                href={`/games/tts/${task.ttsCrosswordId || 1}?taskId=${task.id}`}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20 transition-all shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{language === "en" ? "Play Crossword" : "Mulai Mainkan TTS"}</span>
              </Link>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : null;
}
