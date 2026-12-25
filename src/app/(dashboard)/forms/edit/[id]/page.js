'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  Plus,
  Trash2,
  GripVertical,
  Save,
  ArrowLeft,
  Eye,
  Edit3,
  ClipboardCheck,
  ChevronDown,
  SplitSquareVertical,
  Globe,
  FileSpreadsheet,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  UploadCloud,
  Folder,
  Download,
  UserCheck,
  Trophy,
  Award,
  CheckCheck,
  Lock,
  Clock,
  Users,
  BarChart3,
} from 'lucide-react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import FormExcelImportModal, { downloadFormQuestionTemplate } from '@/components/forms/FormExcelImportModal';
import { MAX_VERCEL_UPLOAD_MB, clampMaxUploadMb } from '@/lib/fileValidation';
import DateTimePicker24 from '@/components/ui/DateTimePicker24';
import { formatJakartaISO, parseJakartaDate } from '@/lib/dateUtils';

const CustomSelect = ({ options, value, onChange, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find((o) => o.value === value);

  return (
    <div className="relative z-20 min-w-[200px]" ref={dropdownRef}>
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full bg-white dark:bg-white/5 border ${
          isOpen
            ? 'border-primary/50 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
            : 'border-gray-200 dark:border-white/10'
        } rounded-xl px-4 py-3 flex items-center justify-between cursor-pointer transition-all duration-300 font-medium`}
      >
        <span className={selectedOption ? 'text-gray-900 dark:text-white text-sm' : 'text-gray-400 dark:text-white/40 text-sm'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-gray-500 dark:text-white/50 transition-transform duration-300 ${isOpen ? 'rotate-180 text-primary' : ''}`} />
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#0a1f18] border border-gray-200 dark:border-white/10 rounded-xl overflow-hidden shadow-2xl backdrop-blur-2xl z-30"
          >
            <div className="max-h-60 overflow-y-auto p-1 scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-white/10 scrollbar-track-transparent">
              {options.map((option) => (
                <div 
                  key={option.value}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm cursor-pointer transition-all flex items-center justify-between ${
                    value === option.value
                      ? 'bg-primary/10 text-primary font-bold'
                      : 'text-gray-600 dark:text-white/80 hover:bg-gray-50 dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {option.label}
                  {value === option.value && <div className="w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_8px_rgba(16,185,129,0.8)]" />}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default function EditForm() {
  const router = useRouter();
  const params = useParams();
  const { id } = params;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [collectUserData, setCollectUserData] = useState(true);
  const [isQuiz, setIsQuiz] = useState(false);
  const [limitOneResponse, setLimitOneResponse] = useState(false);
  const [openAt, setOpenAt] = useState('');
  const [closeAt, setCloseAt] = useState('');
  const [maxResponses, setMaxResponses] = useState('');
  const [uuid, setUuid] = useState('');
  const [spreadsheetId, setSpreadsheetId] = useState(null);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState(null);
  const [driveFolderId, setDriveFolderId] = useState(null);
  const [driveFolderUrl, setDriveFolderUrl] = useState(null);
  const [createSpreadsheet, setCreateSpreadsheet] = useState(false);
  const [successMessage, setSuccessMessage] = useState('Tanggapan Anda telah berhasil direkam.');
  const [questions, setQuestions] = useState([
    { id: Date.now().toString(), type: 'text', question: '', options: [''], required: false, points: 0, correctAnswer: '' }
  ]);
  const [saving, setSaving] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [previewPage, setPreviewPage] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [generatingSheet, setGeneratingSheet] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const totalQuizPoints = useMemo(() => {
    return questions.reduce((acc, q) => acc + (parseInt(q.points, 10) || 0), 0);
  }, [questions]);

  const handleImportQuestions = (newQuestions, mode) => {
    if (mode === 'replace') {
      setQuestions(newQuestions);
    } else {
      if (questions.length === 1 && !questions[0].question.trim() && questions[0].type === 'text') {
        setQuestions(newQuestions);
      } else {
        setQuestions([...questions, ...newQuestions]);
      }
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      await downloadFormQuestionTemplate();
    } catch (e) {
      alert('Gagal mendownload template Excel: ' + (e.message || 'Terjadi kesalahan'));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchForm();
    }
  }, [id]);

  const fetchForm = async () => {
    try {
      const res = await fetch(`/api/forms/${id}`);
      if (res.ok) {
        const data = await res.json();
        setUuid(data.uuid || '');
        setTitle(data.title || '');
        setDescription(data.description || '');
        setIsPublished(data.isPublished !== undefined ? data.isPublished : true);
        setCollectUserData(data.collectUserData !== undefined ? data.collectUserData : true);
        setIsQuiz(data.isQuiz !== undefined ? Boolean(data.isQuiz) : false);
        setLimitOneResponse(data.limitOneResponse !== undefined ? Boolean(data.limitOneResponse) : false);
        setOpenAt(data.openAt ? formatJakartaISO(data.openAt) : '');
        setCloseAt(data.closeAt ? formatJakartaISO(data.closeAt) : '');
        setMaxResponses(data.maxResponses ? String(data.maxResponses) : '');
        setSpreadsheetId(data.spreadsheetId || null);
        setSpreadsheetUrl(data.spreadsheetUrl || null);
        setDriveFolderId(data.driveFolderId || null);
        setDriveFolderUrl(data.driveFolderUrl || null);
        if (data.successMessage) setSuccessMessage(data.successMessage);
        if (data.questions && data.questions.length > 0) {
          setQuestions(
            data.questions.map((q) =>
              q && q.type === 'file'
                ? { ...q, maxSizeMb: clampMaxUploadMb(q.maxSizeMb) }
                : q
            )
          );
        }
      }
    } catch (err) {
      console.error('Error fetching form', err);
    } finally {
      setLoadingData(false);
    }
  };

  // Drag and Drop state
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [draggedOverIndex, setDraggedOverIndex] = useState(null);

  const typeOptions = [
    { value: 'text', label: 'Jawaban Singkat' },
    { value: 'paragraph', label: 'Paragraf' },
    { value: 'radio', label: 'Pilihan Ganda' },
    { value: 'checkbox', label: 'Kotak Centang' },
    { value: 'dropdown', label: 'Dropdown' },
    { value: 'file', label: 'Upload File / Dokumen' },
    { value: 'date', label: 'Tanggal' },
    { value: 'number', label: 'Angka' },
    { value: 'page_break', label: 'Pembatas Halaman (Page Break)' },
  ];

  const addQuestion = () => {
    setQuestions([
      ...questions,
      { id: Date.now().toString(), type: 'text', question: '', options: [''], required: false, points: 0 }
    ]);
  };

  const removeQuestion = (qId) => {
    setQuestions(questions.filter((q) => q.id !== qId));
  };

  const updateQuestion = (qId, field, value) => {
    setQuestions(questions.map((q) => {
      if (q.id !== qId) return q;
      if (field === 'type' && value === 'file') {
        return { ...q, type: value, maxSizeMb: clampMaxUploadMb(q.maxSizeMb) };
      }
      if (field === 'maxSizeMb') {
        return { ...q, maxSizeMb: clampMaxUploadMb(value) };
      }
      return { ...q, [field]: value };
    }));
  };

  const addOption = (questionId) => {
    setQuestions(questions.map((q) => 
      q.id === questionId ? { ...q, options: [...q.options, ''] } : q
    ));
  };

  const updateOption = (questionId, index, value) => {
    setQuestions(questions.map((q) => {
      if (q.id === questionId) {
        const newOptions = [...q.options];
        newOptions[index] = value;
        return { ...q, options: newOptions };
      }
      return q;
    }));
  };

  const removeOption = (questionId, index) => {
    setQuestions(questions.map((q) => {
      if (q.id === questionId) {
        return { ...q, options: q.options.filter((_, i) => i !== index) };
      }
      return q;
    }));
  };

  const handleConnectSheet = async () => {
    setGeneratingSheet(true);
    try {
      const res = await fetch(`/api/forms/${id}/create-sheet`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.spreadsheetUrl) {
        setSpreadsheetId(data.spreadsheetId);
        setSpreadsheetUrl(data.spreadsheetUrl);
        alert('Google Spreadsheet berhasil dibuat dan terhubung secara realtime!');
      } else {
        alert(data.error || 'Gagal membuat Google Spreadsheet.');
      }
    } catch (err) {
      console.error('Sheet creation error:', err);
      alert('Terjadi kesalahan jaringan.');
    } finally {
      setGeneratingSheet(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      alert('Judul form wajib diisi');
      return;
    }

    if (openAt && closeAt) {
      const oDate = parseJakartaDate(openAt);
      const cDate = parseJakartaDate(closeAt);
      if (oDate && cDate && oDate >= cDate) {
        alert('Jadwal buka formulir harus lebih awal dari jadwal tutup.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/forms/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          questions,
          isPublished,
          collectUserData,
          isQuiz,
          limitOneResponse,
          openAt: openAt || null,
          closeAt: closeAt || null,
          maxResponses: maxResponses !== '' ? parseInt(maxResponses, 10) : null,
          spreadsheetId,
          spreadsheetUrl,
          driveFolderId,
          driveFolderUrl,
          createSpreadsheet,
          successMessage,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        if (updated.spreadsheetUrl) setSpreadsheetUrl(updated.spreadsheetUrl);
        if (updated.driveFolderUrl) setDriveFolderUrl(updated.driveFolderUrl);
        alert('Perubahan formulir berhasil disimpan!');
        router.push('/forms');
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`Gagal menyimpan form: ${err.error || 'Terjadi kesalahan'}`);
      }
    } catch (error) {
      console.error('Save error', error);
      alert('Terjadi kesalahan saat menyimpan form');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/f/${uuid || id}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleDragStart = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnter = (e, index) => {
    e.preventDefault();
    setDraggedOverIndex(index);
  };

  const handleDragEnd = () => {
    if (draggedIndex !== null && draggedOverIndex !== null && draggedIndex !== draggedOverIndex) {
      const newQuestions = [...questions];
      const draggedItem = newQuestions[draggedIndex];
      newQuestions.splice(draggedIndex, 1);
      newQuestions.splice(draggedOverIndex, 0, draggedItem);
      setQuestions(newQuestions);
    }
    setDraggedIndex(null);
    setDraggedOverIndex(null);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  if (loadingData) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Pagination Logic for Preview
  const pages = [];
  let currentPage = [];
  questions.forEach((q) => {
    if (q.type === 'page_break') {
      if (currentPage.length > 0) pages.push(currentPage);
      currentPage = [];
    } else {
      currentPage.push(q);
    }
  });
  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  return (
    <div className="p-6 w-full pb-24 text-gray-900 dark:text-white">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-6">
        <div className="flex items-center gap-4">
          <Link href="/forms" className="p-2.5 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-white/70 rounded-xl hover:bg-gray-50 dark:hover:bg-white/10 transition-colors shadow-sm self-start mt-1">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-3xl md:text-4xl font-display font-black tracking-tighter mb-2 flex items-center gap-3 text-gray-900 dark:text-white">
              <ClipboardCheck className="w-8 h-8 text-primary" />
              {showPreview ? 'Preview Form' : 'Edit Formulir'}
            </h1>
            <p className="text-gray-500 dark:text-white/50 text-sm max-w-xl">
              Perbarui susunan pertanyaan atau hubungkan ke Google Spreadsheet.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/forms/${id}/responses`}
            className="flex items-center gap-2 bg-white dark:bg-white/5 border border-primary/25 hover:bg-primary/10 text-primary px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm text-sm"
          >
            <BarChart3 size={16} />
            <span>Rekap & Analitik</span>
          </Link>
          {!showPreview && (
            <>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
                title="Download file template Excel (.xlsx) dengan seluruh contoh tipe pertanyaan"
                className="flex items-center gap-2 bg-white dark:bg-white/5 border border-emerald-200 dark:border-emerald-500/20 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm text-sm disabled:opacity-50"
              >
                <Download size={16} />
                <span className="hidden sm:inline">Template Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                title="Import pertanyaan dari file spreadsheet (.xlsx / .xls / .csv)"
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm text-sm"
              >
                <FileSpreadsheet size={16} />
                <span>Import Excel (.xlsx)</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleCopyLink}
            className="flex items-center gap-1.5 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/10 text-gray-700 dark:text-white px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm text-sm"
            title="Salin Link Publik"
          >
            {copiedLink ? (
              <>
                <Check size={16} className="text-emerald-500" />
                <span className="text-emerald-500">Tersalin</span>
              </>
            ) : (
              <>
                <Copy size={16} />
                <span>Salin Link</span>
              </>
            )}
          </button>

          <a
            href={`/f/${uuid || id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/10 text-gray-700 dark:text-white px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm text-sm"
          >
            <Globe size={16} className="text-primary" />
            <span>Lihat Form</span>
            <ExternalLink size={14} className="opacity-60" />
          </a>

          <button 
            onClick={() => {
              setShowPreview(!showPreview);
              setPreviewPage(0);
            }}
            className="flex items-center gap-2 bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/10 text-gray-700 dark:text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-sm text-sm"
          >
            {showPreview ? <><Edit3 size={16} /> Kembali Edit</> : <><Eye size={16} /> Preview</>}
          </button>

          {!showPreview && (
            <button 
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 bg-primary hover:bg-emerald-400 text-[#050e0a] px-6 py-2.5 rounded-xl font-bold transition disabled:opacity-50 shadow-[0_0_20px_rgba(16,185,129,0.25)] text-sm"
            >
              <Save size={16} />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          )}
        </div>
      </div>

      {showPreview ? (
        // PREVIEW MODE
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="bg-white dark:bg-[#07140f] border border-gray-200 dark:border-white/10 rounded-3xl p-8 shadow-sm overflow-hidden">
            <div className="h-2 bg-gradient-to-r from-emerald-500 via-primary to-teal-400 -mt-8 -mx-8 mb-6" />
            <h1 className="text-3xl font-black font-display mb-3 text-gray-900 dark:text-white">{title || 'Judul Formulir'}</h1>
            <p className="text-gray-600 dark:text-white/70 text-sm whitespace-pre-wrap">{description || 'Tidak ada deskripsi'}</p>
          </div>

          <div className="space-y-4">
            {pages[previewPage]?.map((q, idx) => (
              <div key={q.id || idx} className="bg-white dark:bg-[#07140f] border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-sm">
                <h3 className="font-bold text-base mb-3 text-gray-900 dark:text-white">
                  {q.question || 'Pertanyaan Baru'}
                  {q.required && <span className="text-red-500 ml-1">*</span>}
                </h3>

                {q.type === 'text' && (
                  <input type="text" disabled placeholder="Jawaban singkat..." className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm" />
                )}
                {q.type === 'paragraph' && (
                  <textarea disabled rows={3} placeholder="Jawaban paragraf..." className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm resize-none" />
                )}
                {q.type === 'radio' && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt, i) => (
                      <div key={i} className="flex items-center gap-2 p-3 rounded-xl border border-gray-200 dark:border-white/5 bg-gray-50/50 dark:bg-white/[0.02] text-sm">
                        <div className="w-4 h-4 rounded-full border-2 border-gray-300 dark:border-white/30" />
                        <span>{opt || `Pilihan ${i + 1}`}</span>
                      </div>
                    ))}
                  </div>
                )}
                {q.type === 'checkbox' && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt, i) => (
                      <div key={i} className="flex items-center gap-2 p-3 rounded-xl border border-gray-200 dark:border-white/5 bg-gray-50/50 dark:bg-white/[0.02] text-sm">
                        <div className="w-4 h-4 rounded-md border-2 border-gray-300 dark:border-white/30" />
                        <span>{opt || `Pilihan ${i + 1}`}</span>
                      </div>
                    ))}
                  </div>
                )}
                {q.type === 'dropdown' && (
                  <select disabled className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm">
                    <option>-- Pilih Jawaban --</option>
                  </select>
                )}
                {q.type === 'date' && (
                  <input type="date" disabled className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm" />
                )}
                {q.type === 'number' && (
                  <input type="number" disabled placeholder="Angka..." className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm" />
                )}
                {q.type === 'file' && (
                  <div className="border-2 border-dashed border-gray-300 dark:border-white/10 rounded-2xl p-6 text-center bg-gray-50/50 dark:bg-white/[0.02]">
                    <div className="w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto mb-2">
                      <UploadCloud className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-gray-700 dark:text-white/80">
                      Pilih atau seret berkas ke sini
                    </p>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                      Maks: {clampMaxUploadMb(q.maxSizeMb)}MB • {q.maxFiles && q.maxFiles > 1 ? `Hingga ${q.maxFiles} File • ` : ''}
                      {!q.allowedTypes || q.allowedTypes.includes('all') ? 'Semua Format Berkas' : q.allowedTypes.join(', ').toUpperCase()}
                    </p>
                    <p className="text-[11px] text-gray-400 dark:text-white/40 mt-0.5">
                      Otomatis tersimpan ke Google Drive
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-between items-center pt-4">
            {previewPage > 0 ? (
              <button onClick={() => setPreviewPage(previewPage - 1)} className="px-6 py-2.5 bg-white dark:bg-white/5 rounded-xl border font-bold text-sm">
                Kembali
              </button>
            ) : <div />}
            {previewPage < pages.length - 1 ? (
              <button onClick={() => setPreviewPage(previewPage + 1)} className="px-6 py-2.5 bg-primary text-[#050e0a] rounded-xl font-bold text-sm">
                Berikutnya
              </button>
            ) : (
              <button disabled className="px-6 py-2.5 bg-primary text-[#050e0a] rounded-xl font-bold text-sm opacity-60">
                Kirim (Simulasi)
              </button>
            )}
          </div>
        </div>
      ) : (
        // EDIT MODE
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Header Card */}
          <div className="bg-white/80 dark:bg-[#07140f] backdrop-blur-2xl border border-gray-200 dark:border-white/10 rounded-3xl p-8 border-t-8 border-t-primary shadow-sm space-y-4">
            <div>
              <label className="block text-xs uppercase font-bold tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                Judul Formulir *
              </label>
              <input 
                type="text" 
                placeholder="Judul Formulir" 
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-transparent border-b-2 border-gray-200 dark:border-white/10 text-2xl sm:text-3xl font-black font-display text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-white/30 pb-2 focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs uppercase font-bold tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                Deskripsi Formulir (Opsional)
              </label>
              <textarea 
                placeholder="Tuliskan petunjuk pengisian atau informasi singkat mengenai formulir ini..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-transparent border-b border-gray-200 dark:border-white/10 text-sm text-gray-600 dark:text-white/70 placeholder-gray-400 dark:placeholder-white/30 pb-2 focus:outline-none focus:border-primary transition-colors resize-none"
                rows={2}
              />
            </div>

            {/* Integrations & Settings Row */}
            <div className="pt-4 border-t border-gray-100 dark:border-white/5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
              {/* Google Sheets & Drive Status */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                    Google Sheets
                  </span>
                  {(spreadsheetUrl || spreadsheetId) && (
                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-emerald-600 text-white rounded-full">
                      Terhubung
                    </span>
                  )}
                </div>

                {spreadsheetUrl || spreadsheetId ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-gray-600 dark:text-white/60 leading-relaxed">
                      Respon otomatis tercatat realtime.
                    </p>
                    <div className="flex flex-col gap-1.5">
                      <a
                        href={
                          spreadsheetUrl ||
                          `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-between text-[11px] font-bold bg-white dark:bg-white/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-white/15 px-2.5 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 transition-all shadow-sm"
                      >
                        <span className="flex items-center gap-1">
                          <FileSpreadsheet size={12} />
                          <span>Spreadsheet</span>
                        </span>
                        <ExternalLink size={11} />
                      </a>
                      {(driveFolderUrl || driveFolderId) && (
                        <a
                          href={
                            driveFolderUrl ||
                            `https://drive.google.com/drive/folders/${driveFolderId}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-between text-[11px] font-bold bg-white dark:bg-white/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-white/15 px-2.5 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 transition-all shadow-sm"
                        >
                          <span className="flex items-center gap-1">
                            <Folder size={12} />
                            <span>Folder Berkas</span>
                          </span>
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-gray-500 dark:text-white/50 leading-relaxed">
                      Belum terhubung ke spreadsheet Google Drive.
                    </p>
                    <button
                      type="button"
                      disabled={generatingSheet}
                      onClick={handleConnectSheet}
                      className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-1.5 rounded-xl transition-all shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <FileSpreadsheet size={13} />
                      <span>{generatingSheet ? 'Membuat...' : 'Buat Sheet'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Record Account Data Toggle */}
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-teal-50/60 dark:bg-teal-500/10 border border-teal-200/80 dark:border-teal-500/20 cursor-pointer hover:border-teal-400 transition-colors">
                <input
                  type="checkbox"
                  checked={collectUserData}
                  onChange={(e) => setCollectUserData(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-teal-600 accent-teal-500 rounded focus:ring-teal-500 cursor-pointer"
                />
                <div className="text-xs">
                  <span className="font-bold text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 shrink-0 text-teal-500" />
                    Rekam Akun
                  </span>
                  <p className="text-gray-500 dark:text-white/50 mt-0.5 leading-relaxed">
                    Otomatis ambil data user ID login saat submit.
                  </p>
                </div>
              </label>

              {/* Quiz Mode Toggle */}
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 cursor-pointer hover:border-amber-400 transition-colors">
                <input
                  type="checkbox"
                  checked={isQuiz}
                  onChange={(e) => setIsQuiz(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-amber-600 accent-amber-500 rounded focus:ring-amber-500 cursor-pointer"
                />
                <div className="text-xs">
                  <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                    Mode Kuis
                    {isQuiz && (
                      <span className="font-mono text-[9px] px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                        {totalQuizPoints} pt
                      </span>
                    )}
                  </span>
                  <p className="text-gray-500 dark:text-white/50 mt-0.5 leading-relaxed">
                    Set poin & kunci jawaban benar otomatis.
                  </p>
                </div>
              </label>

              {/* Limit 1 Response Toggle */}
              <label className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                limitOneResponse 
                  ? 'bg-purple-50 dark:bg-purple-500/15 border-purple-300 dark:border-purple-500/30' 
                  : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 hover:border-purple-400'
              }`}>
                <input
                  type="checkbox"
                  checked={limitOneResponse}
                  onChange={(e) => setLimitOneResponse(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-purple-600 accent-purple-500 rounded focus:ring-purple-500 cursor-pointer"
                />
                <div className="text-xs">
                  <span className="font-bold text-purple-800 dark:text-purple-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-purple-500" />
                    1 Akun 1x Isi
                  </span>
                  <p className="text-gray-500 dark:text-white/50 mt-0.5 leading-relaxed">
                    {limitOneResponse ? 'Hanya 1 respon per akun.' : 'Responden bisa isi berkali-kali.'}
                  </p>
                </div>
              </label>

              {/* Publish Toggle */}
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200 dark:border-white/10 cursor-pointer hover:border-primary transition-colors">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-primary accent-primary rounded focus:ring-primary cursor-pointer"
                />
                <div className="text-xs">
                  <span className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 shrink-0 text-primary" />
                    Publikasikan
                  </span>
                  <p className="text-gray-500 dark:text-white/50 mt-0.5 leading-relaxed">
                    Formulir dapat diakses via tautan publik.
                  </p>
                </div>
              </label>
            </div>

            {/* Scheduled Open/Close & Response Quota */}
            <div className="pt-4 border-t border-gray-100 dark:border-white/5 space-y-3">
              <div className="flex items-center gap-2 text-xs uppercase font-bold tracking-wider text-gray-500 dark:text-white/50">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <span>Jadwal Buka / Tutup Otomatis & Kuota (Opsional • WIB)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-white/60 mb-1.5">
                    Jadwal Buka (Kosongkan = Langsung)
                  </label>
                  <DateTimePicker24
                    value={openAt}
                    onChange={(e) => setOpenAt(e.target.value)}
                    placeholder="Pilih tanggal & jam buka..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-white/60 mb-1.5">
                    Jadwal Tutup (Kosongkan = Tanpa Batas)
                  </label>
                  <DateTimePicker24
                    value={closeAt}
                    onChange={(e) => setCloseAt(e.target.value)}
                    placeholder="Pilih tanggal & jam tutup..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-white/60 mb-1.5 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-primary" />
                    Batas Kuota Responden
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={maxResponses}
                    onChange={(e) => setMaxResponses(e.target.value)}
                    placeholder="Tidak dibatasi"
                    className="w-full h-[46px] bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 text-xs sm:text-sm font-semibold text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/30 focus:outline-none focus:border-primary transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Success Message Setting */}
            <div className="pt-2">
              <label className="block text-xs uppercase font-bold tracking-wider text-gray-400 dark:text-white/40 mb-1">
                Pesan Sukses Setelah Pengisian
              </label>
              <input
                type="text"
                value={successMessage}
                onChange={(e) => setSuccessMessage(e.target.value)}
                placeholder="Tanggapan Anda telah berhasil direkam."
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/30 focus:outline-none focus:border-primary transition-all"
              />
            </div>
          </div>

          {/* Question Items */}
          <div className="space-y-4">
            {questions.map((q, index) => {
              const isDragging = draggedIndex === index;
              const isDraggedOver = draggedOverIndex === index;

              if (q.type === 'page_break') {
                return (
                  <div 
                    key={q.id} 
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragEnter={(e) => handleDragEnter(e, index)}
                    onDragEnd={handleDragEnd}
                    onDragOver={handleDragOver}
                    className={`relative py-4 flex items-center group cursor-grab active:cursor-grabbing transition-all ${
                      isDragging ? 'opacity-50' : 'opacity-100'
                    } ${isDraggedOver ? 'pt-12' : ''}`}
                  >
                    {isDraggedOver && <div className="absolute top-0 left-0 w-full h-1 bg-primary rounded-full" />}
                    <div className="absolute left-0 -ml-12 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-2">
                      <div className="p-2 text-gray-400 bg-gray-100 dark:bg-white/10 rounded-lg cursor-grab">
                        <GripVertical size={16} />
                      </div>
                      <button 
                        onClick={() => removeQuestion(q.id)}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors"
                        title="Hapus Pembatas"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="flex-1 border-b-2 border-dashed border-gray-300 dark:border-white/20" />
                    <div className="px-4 text-xs font-bold uppercase tracking-widest text-gray-400 dark:text-white/40 flex items-center gap-2">
                      <SplitSquareVertical size={14} />
                      Pembatas Halaman
                    </div>
                    <div className="flex-1 border-b-2 border-dashed border-gray-300 dark:border-white/20" />
                  </div>
                );
              }

              return (
                <div 
                  key={q.id} 
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragEnter={(e) => handleDragEnter(e, index)}
                  onDragEnd={handleDragEnd}
                  onDragOver={handleDragOver}
                  className={`bg-white dark:bg-[#07140f] border ${
                    isDraggedOver ? 'border-primary ring-2 ring-primary/20' : 'border-gray-200 dark:border-white/10'
                  } rounded-3xl p-6 sm:p-7 relative group transition-all shadow-sm`}
                >
                  {/* Drag Handle, Question Number, Quiz Points & Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-lg cursor-grab active:cursor-grabbing hover:bg-gray-100 dark:hover:bg-white/5 transition-colors">
                        <GripVertical size={18} />
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-white/40">
                        Pertanyaan #{index + 1}
                      </span>

                      {/* Quiz Points Input (If isQuiz enabled) */}
                      {isQuiz && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 ml-2">
                          <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="text-[11px] font-bold">Poin:</span>
                          <input
                            type="number"
                            min="0"
                            placeholder="0"
                            value={q.points || ''}
                            onChange={(e) => updateQuestion(q.id, 'points', parseInt(e.target.value, 10) || 0)}
                            className="w-12 bg-white/80 dark:bg-black/40 border border-amber-500/30 text-center font-mono font-bold text-xs py-0.5 rounded focus:outline-none focus:border-amber-500 text-amber-900 dark:text-amber-200"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <CustomSelect 
                        options={typeOptions}
                        value={q.type}
                        onChange={(val) => updateQuestion(q.id, 'type', val)}
                        placeholder="Pilih Tipe"
                      />
                      <button 
                        onClick={() => removeQuestion(q.id)}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors cursor-pointer"
                        title="Hapus Pertanyaan"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>

                  {/* Question Title Input */}
                  <div className="mb-4">
                    <input 
                      type="text" 
                      placeholder="Tuliskan pertanyaan Anda..." 
                      value={q.question}
                      onChange={(e) => updateQuestion(q.id, 'question', e.target.value)}
                      className="w-full bg-gray-50 dark:bg-white/[0.03] border-b-2 border-gray-200 dark:border-white/10 focus:border-primary px-4 py-3 text-base sm:text-lg font-bold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-white/30 focus:outline-none transition-colors rounded-t-xl"
                    />
                  </div>

                  {/* Dynamic Options for Radio, Checkbox, Dropdown */}
                  {(q.type === 'radio' || q.type === 'checkbox' || q.type === 'dropdown') && (
                    <div className="space-y-2.5 pl-2 mb-4">
                      {isQuiz && (
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-2">
                          <CheckCheck size={14} />
                          <span>Klik tombol kunci pada pilihan untuk menandai jawaban yang benar:</span>
                        </div>
                      )}
                      {q.options?.map((opt, optIndex) => {
                        const isKey = q.type === 'checkbox'
                          ? (Array.isArray(q.correctAnswer) ? q.correctAnswer.includes(opt) : q.correctAnswer === opt)
                          : (q.correctAnswer === opt && opt.trim() !== '');

                        return (
                          <div key={optIndex} className="flex items-center gap-3">
                            <div className="w-3.5 h-3.5 rounded-full border-2 border-gray-300 dark:border-white/30 shrink-0" />
                            <input 
                              type="text" 
                              placeholder={`Pilihan ${optIndex + 1}`}
                              value={opt}
                              onChange={(e) => updateOption(q.id, optIndex, e.target.value)}
                              className="flex-1 bg-transparent border-b border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-white/30 py-1.5 focus:outline-none focus:border-primary transition-colors"
                            />

                            {/* Quiz Answer Key Selector Button */}
                            {isQuiz && opt.trim() !== '' && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (q.type === 'checkbox') {
                                    const currentKeys = Array.isArray(q.correctAnswer) ? [...q.correctAnswer] : (q.correctAnswer ? [q.correctAnswer] : []);
                                    let newKeys;
                                    if (currentKeys.includes(opt)) {
                                      newKeys = currentKeys.filter((k) => k !== opt);
                                    } else {
                                      newKeys = [...currentKeys, opt];
                                    }
                                    updateQuestion(q.id, 'correctAnswer', newKeys);
                                  } else {
                                    updateQuestion(q.id, 'correctAnswer', isKey ? '' : opt);
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 ${
                                  isKey
                                    ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-400'
                                    : 'bg-gray-100 dark:bg-white/5 text-gray-500 dark:text-white/50 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 border border-gray-200 dark:border-white/10'
                                }`}
                                title="Tandai pilihan ini sebagai kunci jawaban benar"
                              >
                                <CheckCheck size={12} />
                                <span>{isKey ? 'Kunci Benar' : 'Jadikan Kunci'}</span>
                              </button>
                            )}

                            {q.options.length > 1 && (
                              <button 
                                onClick={() => removeOption(q.id, optIndex)}
                                className="text-gray-400 hover:text-red-500 p-1 transition-colors cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      <button 
                        onClick={() => addOption(q.id)}
                        className="text-xs font-bold text-primary hover:text-emerald-400 flex items-center gap-1.5 mt-2 py-1 px-2 rounded-lg hover:bg-primary/10 transition-colors cursor-pointer"
                      >
                        <Plus size={14} /> Tambah Pilihan
                      </button>
                    </div>
                  )}

                  {/* Answer Key Input for Text & Number Questions (If isQuiz enabled) */}
                  {isQuiz && (q.type === 'text' || q.type === 'number') && (
                    <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 mb-4 space-y-1.5">
                      <label className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                        Kunci Jawaban Benar (Pencocokan Tepat):
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: Energi Surya (tidak sensitif huruf besar/kecil)"
                        value={q.correctAnswer || ''}
                        onChange={(e) => updateQuestion(q.id, 'correctAnswer', e.target.value)}
                        className="w-full bg-white dark:bg-[#071913] border border-emerald-200 dark:border-emerald-500/30 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/30 focus:outline-none focus:border-emerald-500 transition-all shadow-inner"
                      />
                    </div>
                  )}

                  {/* File Upload Settings Box */}
                  {q.type === 'file' && (
                    <div className="p-5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-500/5 border border-emerald-200/70 dark:border-emerald-500/20 mb-4 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0 mt-0.5">
                          <UploadCloud className="w-5 h-5" />
                        </div>
                        <div className="text-xs">
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 block mb-0.5">
                            Konfigurasi Unggah Berkas (Google Drive Sync)
                          </span>
                          <p className="text-gray-500 dark:text-white/60 leading-relaxed">
                            Atur jenis format file dan batasan ukuran maksimal yang dapat diunggah oleh responden. Berkas otomatis tersimpan di Google Drive.
                          </p>
                        </div>
                      </div>

                      {/* 1. Format / Jenis File yang Diizinkan */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-white/80 mb-2">
                          Jenis Berkas yang Diizinkan:
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {[
                            { id: 'all', label: 'Semua Format', desc: 'PDF, Gambar, Office, ZIP, dll' },
                            { id: 'pdf', label: 'PDF (.pdf)', desc: 'Dokumen berkas PDF' },
                            { id: 'image', label: 'Gambar / Foto', desc: 'JPG, PNG, WEBP, GIF' },
                            { id: 'document', label: 'Dokumen Office', desc: 'Word, Excel, PPT, CSV' },
                            { id: 'archive', label: 'Arsip (ZIP/RAR)', desc: '.zip, .rar, .7z, .tar' },
                            { id: 'audio_video', label: 'Audio / Video', desc: 'MP4, MP3, MOV, WAV' },
                          ].map((typeItem) => {
                            const selectedTypes = q.allowedTypes || ['all'];
                            const isSelected =
                              typeItem.id === 'all'
                                ? selectedTypes.includes('all') || selectedTypes.length === 0
                                : selectedTypes.includes(typeItem.id) && !selectedTypes.includes('all');

                            return (
                              <button
                                type="button"
                                key={typeItem.id}
                                onClick={() => {
                                  let newTypes = [...(q.allowedTypes || ['all'])];
                                  if (typeItem.id === 'all') {
                                    newTypes = ['all'];
                                  } else {
                                    newTypes = newTypes.filter((t) => t !== 'all');
                                    if (newTypes.includes(typeItem.id)) {
                                      newTypes = newTypes.filter((t) => t !== typeItem.id);
                                      if (newTypes.length === 0) newTypes = ['all'];
                                    } else {
                                      newTypes.push(typeItem.id);
                                    }
                                  }
                                  updateQuestion(q.id, 'allowedTypes', newTypes);
                                }}
                                className={`p-2.5 rounded-xl border text-left text-xs transition-all ${
                                  isSelected
                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                    : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-700 dark:text-white/80 hover:bg-gray-50 dark:hover:bg-white/10'
                                }`}
                              >
                                <span className="font-bold block leading-tight">{typeItem.label}</span>
                                <span className={`text-[10px] block mt-0.5 ${isSelected ? 'text-white/80' : 'text-gray-400 dark:text-white/40'}`}>
                                  {typeItem.desc}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 2. Batas Ukuran & Jumlah File */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-emerald-200/50 dark:border-white/5">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 dark:text-white/80 mb-1.5">
                            Batas Maksimal Ukuran File:
                          </label>
                          <select
                            value={clampMaxUploadMb(q.maxSizeMb)}
                            onChange={(e) => updateQuestion(q.id, 'maxSizeMb', parseInt(e.target.value, 10))}
                            className="w-full bg-white dark:bg-[#071913] border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 dark:text-white focus:outline-none focus:border-primary"
                          >
                            <option value={1}>1 MB</option>
                            <option value={2}>2 MB</option>
                            <option value={3}>3 MB</option>
                            <option value={MAX_VERCEL_UPLOAD_MB}>4 MB (Maks. Vercel)</option>
                          </select>
                          <p className="text-[10px] text-gray-500 dark:text-white/40 mt-1">
                            Maksimal {MAX_VERCEL_UPLOAD_MB} MB sesuai batas payload serverless Vercel (4.5 MB).
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 dark:text-white/80 mb-1.5">
                            Maksimal Jumlah File:
                          </label>
                          <select
                            value={q.maxFiles || 1}
                            onChange={(e) => updateQuestion(q.id, 'maxFiles', parseInt(e.target.value, 10))}
                            className="w-full bg-white dark:bg-[#071913] border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-gray-800 dark:text-white focus:outline-none focus:border-primary"
                          >
                            <option value={1}>1 File (Tunggal)</option>
                            <option value={3}>Hingga 3 File</option>
                            <option value={5}>Hingga 5 File</option>
                            <option value={10}>Hingga 10 File</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Required Switch */}
                  <div className="flex items-center justify-end pt-3 border-t border-gray-100 dark:border-white/5">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-600 dark:text-white/70 select-none">
                      <input 
                        type="checkbox" 
                        checked={q.required || false}
                        onChange={(e) => updateQuestion(q.id, 'required', e.target.checked)}
                        className="w-4 h-4 text-primary accent-primary rounded"
                      />
                      <span>Wajib Diisi</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <button 
                onClick={addQuestion}
                className="flex items-center gap-2 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 text-gray-800 dark:text-white px-5 py-3 rounded-2xl font-bold transition-all text-sm shadow-sm"
              >
                <Plus size={16} />
                <span>Tambah Pertanyaan</span>
              </button>
              <button 
                onClick={() => {
                  setQuestions([
                    ...questions,
                    { id: Date.now().toString(), type: 'page_break' }
                  ]);
                }}
                className="flex items-center gap-2 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 text-gray-800 dark:text-white px-5 py-3 rounded-2xl font-bold transition-all text-sm shadow-sm"
              >
                <SplitSquareVertical size={16} />
                <span>Tambah Pembatas Halaman</span>
              </button>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 px-5 py-3 rounded-2xl font-bold transition-all text-sm shadow-sm"
              >
                <FileSpreadsheet size={16} />
                <span>Import Excel (.xlsx)</span>
              </button>
            </div>

            <button 
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 bg-primary hover:bg-emerald-400 text-[#050e0a] px-8 py-3.5 rounded-2xl font-bold transition disabled:opacity-50 shadow-[0_0_20px_rgba(16,185,129,0.25)] text-sm"
            >
              <Save size={16} />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      <FormExcelImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImportQuestions={handleImportQuestions}
        currentQuestionsCount={questions.length}
      />
    </div>
  );
}
