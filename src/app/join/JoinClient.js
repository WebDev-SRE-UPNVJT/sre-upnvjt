"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Send, CheckCircle, AlertTriangle, Calendar, Clock, Users,
  UploadCloud, X, ArrowRight, ArrowLeft, FileText, Lock
} from "lucide-react";
import { formatJakartaDisplay } from "@/lib/dateUtils";
import {
  getFileAcceptAttribute,
  getAllowedTypesLabel,
  validateFileRules,
  clampMaxUploadMb,
  MAX_VERCEL_UPLOAD_MB,
} from "@/lib/fileValidation";

export function RecruitmentPeriodSelector({ periods }) {
  const openPeriods = periods.filter((p) => p.availability?.state === "OPEN");
  const scheduledPeriods = periods.filter((p) => p.availability?.state === "SCHEDULED");

  return (
    <div className="min-h-screen bg-[#07130e] text-white py-12 px-4 sm:px-6 lg:px-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-4xl space-y-8">
        <div className="text-center space-y-2">
          <span className="text-xs font-black uppercase tracking-[0.25em] text-emerald-400">
            SRE UPNVJT · Recruitment Portal
          </span>
          <h1 className="text-3xl sm:text-4xl font-display font-black tracking-tight text-white">
            {openPeriods.length > 0 ? "Pilih Jalur Pendaftaran" : "Pendaftaran Belum Dibuka"}
          </h1>
          <p className="text-sm text-white/65 max-w-xl mx-auto">
            {openPeriods.length > 0
              ? "Tersedia beberapa jalur pendaftaran aktif. Pilih posisi yang sesuai untuk mengisi formulir."
              : "Saat ini belum ada periode pendaftaran yang sedang dibuka."}
          </p>
        </div>

        {openPeriods.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {openPeriods.map((p) => (
              <Link
                key={p.id}
                href={`/join/${p.slug}`}
                className="group bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 hover:border-emerald-400/50 rounded-3xl p-6 flex flex-col justify-between gap-5 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-black uppercase tracking-wider">
                      {p.targetLabel}
                    </span>
                    <span className="text-xs text-emerald-400 font-bold">Dibuka</span>
                  </div>
                  <h2 className="text-xl font-bold text-white group-hover:text-emerald-300 transition-colors">
                    {p.title}
                  </h2>
                  {p.description && (
                    <p className="text-xs text-white/65 leading-relaxed line-clamp-3">{p.description}</p>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3 text-xs">
                  <span className="text-white/55">
                    {p.closeAt ? `Tutup: ${formatJakartaDisplay(p.closeAt)} WIB` : "Pendaftaran Terbuka"}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                    Daftar <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {scheduledPeriods.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-xs font-black uppercase tracking-widest text-amber-300 text-center">
              Akan Segera Dibuka
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scheduledPeriods.map((p) => (
                <div
                  key={p.id}
                  className="bg-white/[0.03] border border-amber-400/20 rounded-2xl p-5 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[10px] font-black uppercase">
                      {p.targetLabel}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-300">Terjadwal</span>
                  </div>
                  <h3 className="text-base font-bold text-white">{p.title}</h3>
                  {p.openAt && (
                    <p className="text-xs text-white/65 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-300" />
                      <span>Dibuka: {formatJakartaDisplay(p.openAt)} WIB</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="text-center pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-bold text-white/60 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function JoinClient({ period, departmentOptions = [], prefillUser = null, hasMultipleOpen = false }) {
  const [fullName, setFullName] = useState(prefillUser?.name || "");
  const [email, setEmail] = useState(prefillUser?.email || "");
  const [npm, setNpm] = useState(prefillUser?.npm || "");
  const [faculty, setFaculty] = useState("");
  const [departmentChoice1, setDepartmentChoice1] = useState("");
  const [departmentChoice2, setDepartmentChoice2] = useState("");

  // Dynamic answers keyed by question id
  const [answersMap, setAnswersMap] = useState({});
  // Deferred local files keyed by question id (uploaded only when submitting)
  const [pendingFiles, setPendingFiles] = useState({});

  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const availability = period?.availability;

  if (!period || !availability?.canSubmit) {
    const state = availability?.state || "CLOSED";
    let heading = "Pendaftaran Ditutup";
    let message = availability?.reason || "Periode pendaftaran ini saat ini tidak menerima tanggapan baru.";
    if (state === "SCHEDULED") {
      heading = "Pendaftaran Belum Dibuka";
      message = period?.openAt
        ? `Pendaftaran "${period.title}" akan dibuka pada ${formatJakartaDisplay(period.openAt)} WIB.`
        : message;
    } else if (state === "FULL") {
      heading = "Kuota Pendaftar Terpenuhi";
      message = `Kuota maksimal (${period?.maxApplicants} pendaftar) untuk "${period?.title}" telah tercapai.`;
    }

    return (
      <div className="min-h-screen bg-[#07130e] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white/[0.04] border border-white/10 rounded-3xl p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-center mx-auto text-amber-300">
            <Lock className="w-8 h-8" />
          </div>
          {period?.targetLabel && (
            <span className="inline-block px-3 py-1 rounded-lg bg-white/10 text-emerald-300 text-xs font-black uppercase tracking-wider">
              {period.targetLabel} · {period.title}
            </span>
          )}
          <h1 className="text-2xl font-display font-black text-white">{heading}</h1>
          <p className="text-sm text-white/70 leading-relaxed">{message}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {hasMultipleOpen && (
              <Link
                href="/join"
                className="px-5 py-2.5 rounded-xl bg-emerald-500 text-[#050e0a] font-bold text-xs"
              >
                Lihat Jalur Lain
              </Link>
            )}
            <Link
              href="/"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleAnswerChange = (qId, value) => {
    setAnswersMap((prev) => ({ ...prev, [qId]: value }));
  };

  const handleCheckboxToggle = (qId, option) => {
    setAnswersMap((prev) => {
      const current = Array.isArray(prev[qId]) ? prev[qId] : [];
      const exists = current.includes(option);
      return {
        ...prev,
        [qId]: exists ? current.filter((x) => x !== option) : [...current, option],
      };
    });
  };

  const handleFilePick = (q, file) => {
    if (!file) return;
    const validation = validateFileRules(file, q.allowedTypes, q.maxSizeMb);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }
    setError("");
    setPendingFiles((prev) => ({ ...prev, [q.id]: file }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const questions = Array.isArray(period.questions) ? period.questions : [];
    for (const q of questions) {
      if (!q.required) continue;
      if (q.type === "file") {
        if (!pendingFiles[q.id] && !answersMap[q.id]?.url) {
          setError(`Berkas untuk "${q.question}" wajib diunggah.`);
          return;
        }
      } else {
        const val = answersMap[q.id];
        const empty =
          val === undefined ||
          val === null ||
          (typeof val === "string" && val.trim() === "") ||
          (Array.isArray(val) && val.length === 0);
        if (empty) {
          setError(`Pertanyaan "${q.question}" wajib diisi.`);
          return;
        }
      }
    }

    setIsLoading(true);

    try {
      // Upload pending files to Drive only on final submit
      const uploadedAnswers = { ...answersMap };
      for (const q of questions) {
        if (q.type === "file" && pendingFiles[q.id]) {
          const fd = new FormData();
          fd.append("file", pendingFiles[q.id]);
          fd.append("questionId", String(q.id));

          const upRes = await fetch(`/api/recruitment-periods/${period.id}/upload`, {
            method: "POST",
            body: fd,
          });
          const upData = await upRes.json().catch(() => ({}));
          if (!upRes.ok || !upData.file) {
            setError(upData.error || `Gagal mengunggah berkas untuk "${q.question}"`);
            setIsLoading(false);
            return;
          }
          uploadedAnswers[q.id] = upData.file;
        }
      }

      const formattedAnswers = questions.map((q) => ({
        questionId: q.id,
        questionText: q.question,
        type: q.type,
        answer: uploadedAnswers[q.id] ?? null,
      }));

      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodId: period.id,
          fullName,
          email,
          npm,
          faculty,
          departmentChoice1: period.allowDepartmentChoice ? departmentChoice1 : null,
          departmentChoice2: period.allowDepartmentChoice ? departmentChoice2 : null,
          answers: formattedAnswers,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSuccess(true);
      } else {
        setError(data.error || "Gagal mengirim pendaftaran");
      }
    } catch {
      setError("Terjadi kesalahan koneksi");
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-[#07130e] text-white flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-lg bg-white/[0.04] border border-white/10 rounded-3xl p-8 text-center shadow-2xl space-y-5"
        >
          <div className="w-20 h-20 rounded-full bg-emerald-500/15 border-2 border-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle className="w-10 h-10 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-display font-black text-white">Pendaftaran Terkirim!</h2>
          <p className="text-white/70 text-sm leading-relaxed">
            Terima kasih telah mendaftar pada <strong>{period.title}</strong> ({period.targetLabel}). Tim kami akan meninjau data Anda dan menghubungi via email terdaftar.
          </p>
          <Link
            href="/"
            className="inline-block py-3 px-8 bg-emerald-500 hover:bg-emerald-400 text-[#050e0a] font-bold rounded-xl transition-all text-xs uppercase tracking-wider"
          >
            Kembali Ke Beranda
          </Link>
        </motion.div>
      </div>
    );
  }

  const questions = Array.isArray(period.questions) ? period.questions : [];
  const remainingQuota =
    period.maxApplicants && Number(period.maxApplicants) > 0
      ? Math.max(0, Number(period.maxApplicants) - Number(period.applicantCount || 0))
      : null;

  return (
    <div className="min-h-screen bg-[#07130e] text-white py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Sticky Info Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-8 bg-white/[0.04] border border-white/10 rounded-3xl p-6 sm:p-7 space-y-5">
          <div className="space-y-2.5">
            <span className="inline-block px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              {period.targetLabel}
            </span>
            <h1 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-white leading-tight">
              {period.title}
            </h1>
            {period.description && (
              <p className="text-sm text-white/70 leading-relaxed">{period.description}</p>
            )}
          </div>

          <div className="pt-4 border-t border-white/10 space-y-2.5 text-xs text-white/75">
            {period.openAt && (
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Dibuka: {formatJakartaDisplay(period.openAt)} WIB</span>
              </div>
            )}
            {period.closeAt && (
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Ditutup: {formatJakartaDisplay(period.closeAt)} WIB</span>
              </div>
            )}
            {remainingQuota !== null && (
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Sisa Kuota: {remainingQuota} dari {period.maxApplicants} kursi</span>
              </div>
            )}
          </div>

          {prefillUser && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-200 leading-relaxed">
              Masuk sebagai <strong>{prefillUser.name}</strong>. Data identitas diisi otomatis.
            </div>
          )}

          {hasMultipleOpen && (
            <Link
              href="/join"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Lihat Jalur Pendaftaran Lain
            </Link>
          )}
        </aside>

        {/* Right Form Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white/[0.04] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-4">
            <h2 className="text-sm font-black uppercase tracking-wider text-emerald-400">
              Identitas Pendaftar
            </h2>

            <div>
              <label className="block text-xs font-bold text-white/70 mb-1.5">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama lengkap sesuai KTM"
                className="w-full h-11 px-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-white/70 mb-1.5">Email Aktif *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@student.upnjatim.ac.id"
                  className="w-full h-11 px-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-white/70 mb-1.5">NPM / NIM *</label>
                <input
                  type="text"
                  required
                  value={npm}
                  onChange={(e) => setNpm(e.target.value)}
                  placeholder="23081010..."
                  className="w-full h-11 px-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-white/70 mb-1.5">Fakultas / Program Studi *</label>
              <input
                type="text"
                required
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                placeholder="Misal: Teknik Kimia / Fakultas Teknik"
                className="w-full h-11 px-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            {period.allowDepartmentChoice && departmentOptions.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-white/70 mb-1.5">
                    Pilihan Departemen / Divisi 1 *
                  </label>
                  <select
                    required
                    value={departmentChoice1}
                    onChange={(e) => setDepartmentChoice1(e.target.value)}
                    className="w-full h-11 px-3 bg-[#0a1c15] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="">-- Pilih Departemen / Divisi --</option>
                    {departmentOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-white/70 mb-1.5">
                    Pilihan Departemen / Divisi 2 (Opsional)
                  </label>
                  <select
                    value={departmentChoice2}
                    onChange={(e) => setDepartmentChoice2(e.target.value)}
                    className="w-full h-11 px-3 bg-[#0a1c15] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="">-- Tidak ada / Opsional --</option>
                    {departmentOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {questions.length > 0 && (
            <div className="pt-5 border-t border-white/10 space-y-5">
              <h2 className="text-sm font-black uppercase tracking-wider text-emerald-400">
                Pertanyaan Seleksi
              </h2>

              {questions.map((q, idx) => (
                <div key={q.id} className="space-y-2">
                  <label className="block text-sm font-semibold text-white">
                    {idx + 1}. {q.question}
                    {q.required && <span className="text-rose-400 ml-1">*</span>}
                  </label>

                  {q.type === "text" && (
                    <input
                      type="text"
                      required={q.required}
                      value={answersMap[q.id] || ""}
                      onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                      placeholder="Jawaban Anda..."
                      className="w-full h-11 px-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
                    />
                  )}

                  {q.type === "textarea" && (
                    <textarea
                      rows={4}
                      required={q.required}
                      value={answersMap[q.id] || ""}
                      onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                      placeholder="Tuliskan jawaban lengkap Anda..."
                      className="w-full p-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400 resize-y"
                    />
                  )}

                  {q.type === "radio" && (
                    <div className="space-y-2">
                      {(q.options || []).map((opt) => (
                        <label
                          key={opt}
                          className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:border-emerald-400/40 cursor-pointer text-sm"
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={opt}
                            checked={answersMap[q.id] === opt}
                            onChange={() => handleAnswerChange(q.id, opt)}
                            className="text-emerald-400 focus:ring-emerald-400"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {q.type === "checkbox" && (
                    <div className="space-y-2">
                      {(q.options || []).map((opt) => {
                        const checked = Array.isArray(answersMap[q.id]) && answersMap[q.id].includes(opt);
                        return (
                          <label
                            key={opt}
                            className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:border-emerald-400/40 cursor-pointer text-sm"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleCheckboxToggle(q.id, opt)}
                              className="rounded text-emerald-400 focus:ring-emerald-400"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {q.type === "select" && (
                    <select
                      required={q.required}
                      value={answersMap[q.id] || ""}
                      onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                      className="w-full h-11 px-3 bg-[#0a1c15] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
                    >
                      <option value="">-- Pilih jawaban --</option>
                      {(q.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}

                  {q.type === "file" && (
                    <div className="p-4 rounded-2xl border border-dashed border-white/20 bg-white/[0.02] space-y-2">
                      {pendingFiles[q.id] ? (
                        <div className="flex items-center justify-between gap-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3.5 py-2.5 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span className="truncate font-semibold">{pendingFiles[q.id].name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingFiles((prev) => {
                                const next = { ...prev };
                                delete next[q.id];
                                return next;
                              })
                            }
                            className="text-white/60 hover:text-white cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-1.5 py-3 cursor-pointer text-center">
                          <UploadCloud className="w-6 h-6 text-emerald-400" />
                          <span className="text-xs font-bold text-white">Pilih Berkas (diunggah saat kirim)</span>
                          <span className="text-[11px] text-white/50">
                            {getAllowedTypesLabel(q.allowedTypes)} · Maks. {clampMaxUploadMb(q.maxSizeMb || MAX_VERCEL_UPLOAD_MB)} MB
                          </span>
                          <input
                            type="file"
                            className="hidden"
                            accept={getFileAcceptAttribute(q.allowedTypes)}
                            onChange={(e) => handleFilePick(q, e.target.files?.[0])}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="p-4 bg-red-500/10 border border-red-500/25 text-red-300 text-xs rounded-xl flex gap-2 items-center">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-[#050e0a] transition-all rounded-xl font-bold flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60"
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-[#050e0a]/30 border-t-[#050e0a] rounded-full animate-spin" />
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Kirim Pendaftaran</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
