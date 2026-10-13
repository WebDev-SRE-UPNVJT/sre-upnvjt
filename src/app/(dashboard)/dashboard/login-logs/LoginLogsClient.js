"use client";

import React, { useState, useEffect, useTransition, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  History, ShieldCheck, ShieldAlert, Monitor, Smartphone, Tablet, 
  Search, RefreshCw, CheckCircle2, XCircle, 
  MapPin, Eye, X, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Laptop, BarChart3, ListFilter, Trash2, AlertTriangle, Activity,
  SlidersHorizontal, RotateCcw, FileSpreadsheet, Loader2, Copy, Check,
  Globe, Clock, Table, ExternalLink, FolderArchive, FolderCheck
} from "lucide-react";
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid
} from "recharts";
import { 
  getLoginLogs, 
  getLoginLogStats, 
  getLoginAnalytics, 
  deleteLoginLog, 
  purgeOldLoginLogs,
  syncMasterSheetNowAction,
  generateMonthlyAuditReportAction 
} from "@/app/actions/loginLogActions";

// Framer-motion stagger variants matching dashboard
const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 15 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: "easeOut" },
  },
};

export default function LoginLogsClient({ 
  initialLogs, 
  initialPagination, 
  initialStats, 
  initialAnalytics,
  initialGoogleStatus = null,
  currentUser,
  canDelete = false
}) {
  const [activeTab, setActiveTab] = useState("logs"); // "logs" | "analytics"
  const [logs, setLogs] = useState(initialLogs || []);
  const [pagination, setPagination] = useState(initialPagination || { page: 1, limit: 25, total: 0, totalPages: 1 });
  const [stats, setStats] = useState(initialStats || { totalLogins: 0, successCount: 0, failedCount: 0, vpnCount: 0, uniqueUsersCount: 0, last24hCount: 0 });
  const [analytics, setAnalytics] = useState(initialAnalytics || { dailyTrend: [], deviceDist: [], topCities: [], topBrowsers: [], topOs: [], topFailedTargets: [] });
  
  // Google Sheets & Drive States
  const [googleStatus, setGoogleStatus] = useState(initialGoogleStatus || { isConfigured: true, masterSheetUrl: null, monthlyFolderUrl: null });
  const [isSyncingMaster, setIsSyncingMaster] = useState(false);
  const [isGeneratingMonthly, setIsGeneratingMonthly] = useState(false);
  const [monthlyModalOpen, setMonthlyModalOpen] = useState(false);
  const [selectedMonthlyMonth, setSelectedMonthlyMonth] = useState(() => new Date().getMonth() + 1);
  const [selectedMonthlyYear, setSelectedMonthlyYear] = useState(() => new Date().getFullYear());
  const [lastGeneratedReport, setLastGeneratedReport] = useState(null);

  // Filter states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [vpnFilter, setVpnFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  
  // Modals & notifications
  const [selectedLog, setSelectedLog] = useState(null);
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeDays, setPurgeDays] = useState(30);
  const [isPurging, setIsPurging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [notification, setNotification] = useState(null);
  const [copiedIp, setCopiedIp] = useState(null);
  const [copiedUa, setCopiedUa] = useState(false);
  
  const [isPending, startTransition] = useTransition();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const showNotification = (message, type = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4500);
  };

  const copyToClipboard = (text, type = "ip") => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    if (type === "ip") {
      setCopiedIp(text);
      setTimeout(() => setCopiedIp(null), 2000);
      showNotification(`IP ${text} berhasil disalin`, "success");
    } else {
      setCopiedUa(true);
      setTimeout(() => setCopiedUa(false), 2000);
      showNotification("User-Agent berhasil disalin", "success");
    }
  };

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (search.trim()) count++;
    if (statusFilter !== "ALL") count++;
    if (vpnFilter !== "") count++;
    return count;
  }, [search, statusFilter, vpnFilter]);

  // Refresh logs and metrics
  const refreshAll = (page = pagination.page, overrides = {}) => {
    const currentSearch = overrides.search !== undefined ? overrides.search : search;
    const currentStatus = overrides.status !== undefined ? overrides.status : statusFilter;
    const currentVpn = overrides.vpn !== undefined ? overrides.vpn : vpnFilter;
    const currentLimit = overrides.limit !== undefined ? overrides.limit : (pagination.limit || 25);

    startTransition(async () => {
      const [logsRes, statsRes, analyticsRes] = await Promise.all([
        getLoginLogs({
          page,
          limit: currentLimit,
          search: currentSearch,
          status: currentStatus,
          isVpn: currentVpn,
        }),
        getLoginLogStats(),
        getLoginAnalytics(14),
      ]);

      if (logsRes?.success) {
        setLogs(logsRes.data);
        setPagination(logsRes.pagination);
      }
      if (statsRes?.success) {
        setStats(statsRes.data);
      }
      if (analyticsRes?.success) {
        setAnalytics(analyticsRes.data);
      }
    });
  };

  const handleSearchApply = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    refreshAll(1);
  };

  const handleStatusChange = (val) => {
    setStatusFilter(val);
    refreshAll(1, { status: val });
  };

  const handleVpnChange = (val) => {
    setVpnFilter(val);
    refreshAll(1, { vpn: val });
  };

  const handleLimitChange = (newLimit) => {
    setPagination(prev => ({ ...prev, limit: newLimit }));
    refreshAll(1, { limit: newLimit });
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setVpnFilter("");
    refreshAll(1, { search: "", status: "ALL", vpn: "" });
  };

  const handleDeleteItem = async (id) => {
    if (!canDelete) return;
    if (!confirm("Apakah Anda yakin ingin menghapus data log ini?")) return;

    const res = await deleteLoginLog(id);
    if (res?.success) {
      setLogs((prev) => prev.filter((l) => l.id !== id));
      if (selectedLog?.id === id) setSelectedLog(null);
      showNotification("Data log berhasil dihapus", "success");
      refreshAll(pagination.page);
    } else {
      showNotification(res?.error || "Gagal menghapus log.", "error");
    }
  };

  const handlePurgeSubmit = async () => {
    if (!canDelete) return;
    setIsPurging(true);
    const res = await purgeOldLoginLogs(purgeDays);
    setIsPurging(false);
    if (res?.success) {
      setPurgeModalOpen(false);
      refreshAll(1);
      showNotification(`Berhasil membersihkan data log yang lebih lama dari ${purgeDays} hari.`);
    } else {
      showNotification(res?.error || "Gagal membersihkan log lama.", "error");
    }
  };

  // Open or initialize Master Realtime Google Spreadsheet
  const handleOpenMasterSheet = async () => {
    if (googleStatus?.masterSheetUrl) {
      window.open(googleStatus.masterSheetUrl, "_blank");
      return;
    }

    setIsSyncingMaster(true);
    try {
      const res = await syncMasterSheetNowAction();
      if (res?.success && res?.data?.spreadsheetUrl) {
        setGoogleStatus(prev => ({
          ...prev,
          masterSheetId: res.data.spreadsheetId,
          masterSheetUrl: res.data.spreadsheetUrl,
        }));
        window.open(res.data.spreadsheetUrl, "_blank");
        showNotification("Master Google Spreadsheet berhasil disiapkan & dibuka!", "success");
      } else {
        showNotification("Gagal menyiapkan Google Spreadsheet: " + (res?.error || "Error"), "error");
      }
    } catch (err) {
      showNotification("Gagal membuka spreadsheet: " + err.message, "error");
    } finally {
      setIsSyncingMaster(false);
    }
  };

  // Generate Monthly Audit Report Spreadsheet in Google Drive Folder
  const handleGenerateMonthlyReport = async () => {
    setIsGeneratingMonthly(true);
    try {
      const res = await generateMonthlyAuditReportAction(selectedMonthlyMonth, selectedMonthlyYear);
      if (res?.success && res?.data) {
        setLastGeneratedReport(res.data);
        if (res.data.folderUrl) {
          setGoogleStatus(prev => ({ ...prev, monthlyFolderUrl: res.data.folderUrl }));
        }
        showNotification(`Laporan ${res.data.period} berhasil dibuat dan disimpan di Google Drive!`, "success");
      } else {
        showNotification("Gagal membuat laporan bulanan: " + (res?.error || "Error"), "error");
      }
    } catch (err) {
      showNotification("Gagal memproses laporan: " + err.message, "error");
    } finally {
      setIsGeneratingMonthly(false);
    }
  };

  // Export to Excel (.xlsx) matching UsersClient / AnalyticsClient
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "SRE UPN Veteran Jawa Timur";
      workbook.lastModifiedBy = currentUser?.name || "Admin SRE";
      workbook.created = new Date();
      workbook.modified = new Date();

      const nowWIB = new Date().toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "full",
        timeStyle: "short",
      });

      // Sheet 1: Riwayat Audit Login
      const sheet = workbook.addWorksheet("Log Audit Login", {
        views: [{ showGridLines: true }],
        pageSetup: { orientation: "landscape", paperSize: 9 },
      });

      sheet.columns = [
        { key: "no", width: 8 },
        { key: "id", width: 10 },
        { key: "waktu", width: 24 },
        { key: "status", width: 16 },
        { key: "alasan", width: 22 },
        { key: "email", width: 30 },
        { key: "nama", width: 26 },
        { key: "role", width: 18 },
        { key: "ip", width: 18 },
        { key: "lokasi", width: 24 },
        { key: "isp", width: 24 },
        { key: "vpn", width: 14 },
        { key: "device", width: 16 },
        { key: "os", width: 20 },
        { key: "browser", width: 20 },
        { key: "remember", width: 16 },
      ];

      // Banner Header
      sheet.mergeCells("A1:P1");
      const titleCell = sheet.getCell("A1");
      titleCell.value = "SRE UPN VETERAN JAWA TIMUR";
      titleCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
      titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF064E3B" } };
      titleCell.alignment = { vertical: "middle", horizontal: "center" };
      sheet.getRow(1).height = 36;

      sheet.mergeCells("A2:P2");
      const subCell = sheet.getCell("A2");
      subCell.value = "LAPORAN AUDIT RIWAYAT LOGIN & KEAMANAN AKUN";
      subCell.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
      subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF059669" } };
      subCell.alignment = { vertical: "middle", horizontal: "center" };
      sheet.getRow(2).height = 24;

      sheet.mergeCells("A3:P3");
      const metaCell = sheet.getCell("A3");
      metaCell.value = `Waktu Ekspor: ${nowWIB} WIB  |  Total Data: ${logs.length} Baris Log  |  Status Filter: ${statusFilter}  |  VPN Filter: ${vpnFilter || "Semua"}`;
      metaCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF064E3B" } };
      metaCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } };
      metaCell.alignment = { vertical: "middle", horizontal: "center" };
      sheet.getRow(3).height = 20;

      sheet.addRow([]);

      // Table Header Row
      const headerRow = sheet.addRow([
        "No",
        "ID Log",
        "Waktu & Tanggal",
        "Status",
        "Alasan Gagal",
        "Email Akun",
        "Nama Pengguna",
        "Hak Akses",
        "IP Address",
        "Kota / Wilayah",
        "ISP / Provider",
        "VPN / Proxy",
        "Tipe Perangkat",
        "Sistem Operasi",
        "Browser",
        "Remember Me",
      ]);
      headerRow.height = 26;
      headerRow.eachCell((cell) => {
        cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF064E3B" } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        cell.border = {
          top: { style: "thin", color: { argb: "FF047857" } },
          bottom: { style: "medium", color: { argb: "FF047857" } },
          left: { style: "thin", color: { argb: "FF047857" } },
          right: { style: "thin", color: { argb: "FF047857" } },
        };
      });

      // Data Rows
      logs.forEach((l, idx) => {
        const row = sheet.addRow([
          idx + 1,
          l.id,
          l.createdAt ? new Date(l.createdAt).toLocaleString("id-ID") : "-",
          l.status,
          l.failureReason || "-",
          l.email,
          l.name || "Anonim",
          l.roleName || "-",
          l.ipAddress || "-",
          `${l.city || "-"}${l.country ? `, ${l.country}` : ""}`,
          l.isp || "-",
          l.isVpn ? "YA (VPN)" : "TIDAK",
          l.deviceType || "Desktop",
          `${l.os || ""} ${l.osVersion || ""}`.trim() || "-",
          `${l.browser || ""} ${l.browserVersion || ""}`.trim() || "-",
          l.rememberMe ? "Aktif" : "Non-aktif",
        ]);
        row.height = 22;

        const isEven = idx % 2 === 0;
        const bgColor = isEven ? "FFFFFFFF" : "FFF9FAFB";

        row.eachCell((cell, colNum) => {
          cell.font = { name: "Calibri", size: 10, color: { argb: "FF1F2937" } };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
          cell.border = {
            top: { style: "thin", color: { argb: "FFE5E7EB" } },
            bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
            left: { style: "thin", color: { argb: "FFE5E7EB" } },
            right: { style: "thin", color: { argb: "FFE5E7EB" } },
          };

          if (colNum === 1 || colNum === 2 || colNum === 4 || colNum === 9 || colNum === 12 || colNum === 16) {
            cell.alignment = { vertical: "middle", horizontal: "center" };
          } else {
            cell.alignment = { vertical: "middle", horizontal: "left" };
          }

          // Highlight status
          if (colNum === 4) {
            if (l.status === "SUCCESS") {
              cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF047857" } };
              cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } };
            } else {
              cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFB91C1C" } };
              cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
            }
          }
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SRE_Audit_Log_Login_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showNotification("File Excel audit berhasil diunduh!", "success");
    } catch (err) {
      console.error("Export Excel error:", err);
      showNotification("Gagal mengekspor data: " + err.message, "error");
    } finally {
      setIsExporting(false);
    }
  };

  const renderDeviceIcon = (deviceType) => {
    const d = (deviceType || "").toLowerCase();
    if (d === "mobile") return <Smartphone className="w-4 h-4 text-sky-500 shrink-0" />;
    if (d === "tablet") return <Tablet className="w-4 h-4 text-purple-500 shrink-0" />;
    return <Laptop className="w-4 h-4 text-emerald-500 shrink-0" />;
  };

  // Pagination page buttons matching UsersClient.js
  const totalPages = pagination.totalPages || 1;
  const currentPage = pagination.page || 1;
  const totalItems = pagination.total || 0;
  const pageSize = pagination.limit || 25;
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const pageNumbers = useMemo(() => {
    const pages = [];
    const maxButtons = 5;
    
    if (totalPages <= maxButtons) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
      }
    }
    return pages;
  }, [currentPage, totalPages]);

  // Stat cards matching DashboardClient & UsersClient theme
  const statCards = [
    {
      title: "Total Sesi Login",
      value: stats?.totalLogins ?? 0,
      badge: `${stats?.last24hCount ?? 0} dlm 24 jam`,
      icon: Clock,
      bgGlow: "from-emerald-500/15 via-emerald-500/5 to-transparent",
      borderColor: "hover:border-emerald-500/30",
      iconBg: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/20",
    },
    {
      title: "Login Berhasil",
      value: stats?.successCount ?? 0,
      badge: stats?.totalLogins > 0 ? `${Math.round((stats.successCount / stats.totalLogins) * 100)}% Rate` : "100%",
      icon: CheckCircle2,
      bgGlow: "from-blue-500/15 via-blue-500/5 to-transparent",
      borderColor: "hover:border-blue-500/30",
      iconBg: "bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-500/20",
    },
    {
      title: "Percobaan Gagal",
      value: stats?.failedCount ?? 0,
      badge: stats?.failedCount > 0 ? "Peringatan" : "Aman",
      icon: AlertTriangle,
      bgGlow: "from-rose-500/15 via-rose-500/5 to-transparent",
      borderColor: "hover:border-rose-500/30",
      iconBg: "bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-500/20",
    },
    {
      title: "Deteksi VPN / Proxy",
      value: stats?.vpnCount ?? 0,
      badge: "Privasi / Proxy",
      icon: ShieldAlert,
      bgGlow: "from-amber-500/15 via-amber-500/5 to-transparent",
      borderColor: "hover:border-amber-500/30",
      iconBg: "bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-500/20",
    },
  ];

  return (
    <div className="w-full relative pb-10">
      
      {/* Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-6 right-6 z-[100] px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-sm font-semibold border backdrop-blur-xl ${
              notification.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#071a12]"
                : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400 bg-white dark:bg-[#1a0707]"
            }`}
          >
            {notification.type === "success" ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
            <span>{notification.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Matching UsersClient / DepartmentsClient */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-6">
        <div>
          <h1 className="text-3xl md:text-4xl font-display font-black tracking-tighter mb-2 flex items-center gap-3 text-gray-900 dark:text-white">
            <History className="w-8 h-8 text-primary" />
            Riwayat Login & Audit
          </h1>
          <p className="text-gray-500 dark:text-white/50 max-w-xl text-sm">
            Pemantauan forensik autentikasi anggota, verifikasi IP geolokasi, jenis perangkat, status VPN, dan mitigasi brute-force.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {/* Toggle Filter Bar Button */}
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold text-xs md:text-sm tracking-wide transition-all border shrink-0 cursor-pointer ${
              activeFiltersCount > 0
                ? "bg-primary/10 border-primary/30 text-primary shadow-[0_0_12px_rgba(16,185,129,0.2)]"
                : "bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-700 dark:text-white/70 hover:bg-gray-50 dark:hover:bg-white/10"
            }`}
            title="Tampilkan / Sembunyikan Filter"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filter</span>
            {activeFiltersCount > 0 && (
              <span className="w-5 h-5 rounded-full bg-primary text-black text-[11px] font-black flex items-center justify-center">
                {activeFiltersCount}
              </span>
            )}
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => refreshAll(pagination.page)}
            disabled={isPending}
            className="flex items-center gap-2 bg-white dark:bg-white/5 hover:bg-gray-50 dark:hover:bg-white/10 text-gray-800 dark:text-white/80 border border-gray-200 dark:border-white/10 px-3.5 py-2.5 rounded-xl font-bold text-xs md:text-sm tracking-wide transition-all shrink-0 cursor-pointer disabled:opacity-50"
            title="Segarkan Data Log"
          >
            <RefreshCw className={`w-4 h-4 ${isPending ? "animate-spin text-primary" : ""}`} />
            <span>Segarkan</span>
          </button>

          {/* Export to Excel Button */}
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting}
            className="flex items-center gap-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-3.5 py-2.5 rounded-xl font-bold text-xs md:text-sm tracking-wide transition-all shrink-0 hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-50"
            title="Ekspor data log login ke Excel (.xlsx)"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Export Excel</span>
          </button>

          {/* Google Sheets Realtime Master Link */}
          <button
            type="button"
            onClick={handleOpenMasterSheet}
            disabled={isSyncingMaster}
            className="flex items-center gap-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-3.5 py-2.5 rounded-xl font-bold text-xs md:text-sm tracking-wide transition-all shrink-0 hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-50"
            title="Buka Google Spreadsheet Real-time (Data tersimpan permanen & aman meskipun DB dihapus)"
          >
            {isSyncingMaster ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Table className="w-4 h-4" />
            )}
            <span>Google Sheets Live</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60" />
          </button>

          {/* Arsip Bulanan Google Drive */}
          <button
            type="button"
            onClick={() => {
              setLastGeneratedReport(null);
              setMonthlyModalOpen(true);
            }}
            className="flex items-center gap-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 px-3.5 py-2.5 rounded-xl font-bold text-xs md:text-sm tracking-wide transition-all shrink-0 hover:scale-105 active:scale-95 cursor-pointer"
            title="Buat Laporan Bulanan Otomatis & Arsipkan ke Folder Google Drive"
          >
            <FolderArchive className="w-4 h-4" />
            <span>Arsip Bulanan (Drive)</span>
          </button>

          {/* Purge Button (Only for roles with delete permission) */}
          {canDelete && (
            <button
              type="button"
              onClick={() => setPurgeModalOpen(true)}
              className="flex items-center gap-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 px-3.5 py-2.5 rounded-xl font-bold text-xs md:text-sm tracking-wide transition-all shrink-0 hover:scale-105 active:scale-95 cursor-pointer"
              title="Bersihkan log audit lama"
            >
              <Trash2 className="w-4 h-4" />
              <span>Bersihkan Log</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stat Cards Grid Matching DashboardClient */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 relative z-10 mb-8"
      >
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={idx}
              variants={itemVariants}
              className={`bg-white dark:bg-[#08120e] hover:bg-gray-50 dark:hover:bg-[#0b1813] border border-gray-100 dark:border-white/5 ${card.borderColor} rounded-3xl p-6 relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 shadow-[0_4px_20px_rgb(0,0,0,0.03)] dark:shadow-none min-w-0`}
            >
              <div
                className={`absolute -right-6 -top-6 w-32 h-32 rounded-full bg-gradient-to-br ${card.bgGlow} blur-2xl group-hover:scale-150 transition-all duration-500 pointer-events-none`}
              />

              <div className="flex justify-between items-start mb-6 relative z-10">
                <div className={`p-3 rounded-2xl border ${card.iconBg} group-hover:scale-110 transition-transform duration-300 shadow-sm`}>
                  <Icon className="w-6 h-6" />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-white/60 text-xs font-bold border border-gray-200/50 dark:border-white/10">
                  {card.badge}
                </span>
              </div>

              <div className="relative z-10">
                <h3 className="text-3xl md:text-4xl font-display font-black text-gray-900 dark:text-white tracking-tight mb-1">
                  {Number(card.value).toLocaleString()}
                </h3>
                <p className="text-gray-600 dark:text-white/70 font-semibold text-sm">
                  {card.title}
                </p>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Tabs Segmented Control */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-white/60 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 w-fit mb-6 relative z-10 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => setActiveTab("logs")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${
            activeTab === "logs"
              ? "bg-primary text-[#050e0a] shadow-[0_0_15px_rgba(16,185,129,0.25)]"
              : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5"
          }`}
        >
          <ListFilter className="w-4 h-4" />
          <span>Daftar Log Aktivitas ({totalItems})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${
            activeTab === "analytics"
              ? "bg-primary text-[#050e0a] shadow-[0_0_15px_rgba(16,185,129,0.25)]"
              : "text-gray-500 dark:text-white/50 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Forensik & Visualisasi Keamanan</span>
        </button>
      </div>

      {/* DYNAMIC FILTER DRAWER PANEL MATCHING UsersClient */}
      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden mb-6"
          >
            <div className="bg-white/60 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 rounded-2xl p-5 backdrop-blur-xl shadow-sm">
              <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-gray-100 dark:border-white/5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-white/50">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
                  <span>Filter Log Dinamis</span>
                </div>
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="flex items-center gap-1.5 text-xs font-bold text-primary hover:text-primary-focus transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Semua Filter ({activeFiltersCount})</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {/* 1. Search Query (col-span-2) */}
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                    Cari Kata Kunci
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                    <input 
                      type="text"
                      placeholder="Cari email, nama, IP, kota, ISP..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSearchApply()}
                      className="w-full bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-primary/50 transition-colors"
                    />
                  </div>
                </div>

                {/* 2. Status Filter */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                    Status Login
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="w-full bg-white dark:bg-[#0c1e17] border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-primary/50 transition-colors cursor-pointer"
                  >
                    <option value="ALL">Semua Status</option>
                    <option value="SUCCESS">Berhasil (SUCCESS)</option>
                    <option value="FAILED">Gagal (FAILED)</option>
                  </select>
                </div>

                {/* 3. VPN / Jaringan Filter */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                    Jaringan & VPN
                  </label>
                  <select
                    value={vpnFilter}
                    onChange={(e) => handleVpnChange(e.target.value)}
                    className="w-full bg-white dark:bg-[#0c1e17] border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-primary/50 transition-colors cursor-pointer"
                  >
                    <option value="">Semua Jaringan</option>
                    <option value="true">VPN / Proxy Terdeteksi</option>
                    <option value="false">Koneksi Langsung (Direct IP)</option>
                  </select>
                </div>

                {/* 4. Page Size Selector */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                    Baris Per Halaman
                  </label>
                  <select
                    value={pageSize}
                    onChange={(e) => handleLimitChange(Number(e.target.value))}
                    className="w-full bg-white dark:bg-[#0c1e17] border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-primary/50 transition-colors cursor-pointer"
                  >
                    <option value={10}>10 Baris</option>
                    <option value={25}>25 Baris</option>
                    <option value={50}>50 Baris</option>
                    <option value={100}>100 Baris</option>
                  </select>
                </div>

                {/* 5. Terapkan Button */}
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleSearchApply}
                    className="w-full bg-primary text-[#050e0a] font-bold py-2 rounded-xl text-xs hover:bg-primary-focus transition-all shadow-[0_0_12px_rgba(16,185,129,0.2)] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Cari</span>
                  </button>
                </div>
              </div>

              {/* Active Filter Chips */}
              {activeFiltersCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-gray-100 dark:border-white/5">
                  <span className="text-[11px] text-gray-400 dark:text-white/40 font-medium">Filter Aktif:</span>
                  {search && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-semibold">
                      Cari: &ldquo;{search}&rdquo;
                      <button type="button" onClick={() => { setSearch(""); refreshAll(1, { search: "" }); }} className="hover:text-white cursor-pointer"><X className="w-3 h-3" /></button>
                    </span>
                  )}
                  {statusFilter !== "ALL" && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-semibold">
                      Status: {statusFilter}
                      <button type="button" onClick={() => handleStatusChange("ALL")} className="hover:text-white cursor-pointer"><X className="w-3 h-3" /></button>
                    </span>
                  )}
                  {vpnFilter !== "" && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-semibold">
                      Jaringan: {vpnFilter === "true" ? "VPN/Proxy" : "Direct IP"}
                      <button type="button" onClick={() => handleVpnChange("")} className="hover:text-white cursor-pointer"><X className="w-3 h-3" /></button>
                    </span>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TAB 1: LOGS TABLE MATCHING UsersClient */}
      {activeTab === "logs" && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full"
        >
          <div className="bg-white/40 dark:bg-white/[0.02] border border-gray-200/50 dark:border-white/10 rounded-3xl overflow-hidden backdrop-blur-xl shadow-lg dark:shadow-[0_8px_30px_rgba(0,0,0,0.4)]">
            <div className="overflow-x-auto w-full scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-white/10 scrollbar-track-transparent">
              <table className="w-full min-w-[950px] text-left border-collapse">
                <thead className="border-b border-gray-200/50 dark:border-white/10 bg-gray-50/50 dark:bg-white/[0.02]">
                  <tr>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40">Pengguna & Akun</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40">Status & Waktu</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40">Jaringan & IP</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40">Lokasi & ISP</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40">Perangkat & OS</th>
                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-white/40 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-14 text-center">
                        <History className="w-12 h-12 text-gray-400 dark:text-white/10 mx-auto mb-3" />
                        <p className="text-sm font-semibold text-gray-700 dark:text-white/60 mb-1">
                          Tidak ada catatan log login yang sesuai
                        </p>
                        <p className="text-xs text-gray-400 dark:text-white/40">
                          {activeFiltersCount > 0 ? "Coba ubah atau reset filter pencarian di atas." : "Belum ada aktivitas login yang terekam pada sistem."}
                        </p>
                        {activeFiltersCount > 0 && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="mt-3 px-4 py-1.5 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-all inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset Filter</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => {
                      const isSuccess = log.status === "SUCCESS";
                      const date = new Date(log.createdAt);
                      const formattedTime = date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
                      const formattedDate = date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
                      const initialChar = log.name ? log.name.charAt(0).toUpperCase() : (log.email ? log.email.charAt(0).toUpperCase() : "?");

                      return (
                        <tr 
                          key={log.id} 
                          className="hover:bg-white/60 dark:hover:bg-white/[0.04] transition-colors group"
                        >
                          {/* Pengguna & Akun */}
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 border ${
                                isSuccess 
                                  ? "bg-gradient-to-br from-primary/20 to-emerald-500/10 border-primary/20 text-primary" 
                                  : "bg-gradient-to-br from-rose-500/20 to-red-500/10 border-rose-500/20 text-rose-500"
                              }`}>
                                {initialChar}
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-gray-900 dark:text-white font-bold tracking-wide text-sm truncate max-w-[200px]">
                                  {log.name || "Tamu / Belum Terdaftar"}
                                </h3>
                                <p className="text-gray-500 dark:text-white/40 text-xs font-mono truncate max-w-[200px]">
                                  {log.email}
                                </p>
                                {log.roleName && (
                                  <span className="inline-block mt-1 px-2 py-0.5 bg-white dark:bg-white/5 shadow-sm border border-gray-200 dark:border-white/10 rounded-md text-[10px] font-semibold text-gray-600 dark:text-white/70">
                                    {log.roleName.replace(/_/g, " ")}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Status & Waktu */}
                          <td className="px-6 py-4">
                            <div className="flex flex-col gap-1 items-start">
                              {isSuccess ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold tracking-wide">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                  BERHASIL
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold tracking-wide">
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                                  GAGAL
                                </span>
                              )}
                              <div className="text-xs font-bold text-gray-900 dark:text-white mt-0.5">
                                {formattedTime} WIB
                              </div>
                              <div className="text-[11px] text-gray-400 dark:text-white/40">
                                {formattedDate}
                              </div>
                              {log.failureReason && (
                                <span className="text-[10px] text-rose-500 font-bold bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 mt-0.5" title={log.failureReason}>
                                  {log.failureReason}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Jaringan & IP */}
                          <td className="px-6 py-4">
                            <div className="flex flex-col gap-1 items-start">
                              <span 
                                onClick={() => copyToClipboard(log.ipAddress, "ip")}
                                className="font-mono text-xs font-bold text-gray-900 dark:text-white px-2 py-1 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:border-primary/50 cursor-pointer transition-colors inline-flex items-center gap-1.5"
                                title="Klik untuk salin alamat IP"
                              >
                                <span>{log.ipAddress || "127.0.0.1"}</span>
                                {copiedIp === log.ipAddress ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3 text-gray-400 opacity-60 hover:opacity-100" />
                                )}
                              </span>
                              {log.isVpn ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/10 border border-amber-500/20 text-amber-500">
                                  <ShieldAlert className="w-3 h-3" /> VPN / Proxy
                                </span>
                              ) : (
                                <span className="text-[11px] text-gray-400 dark:text-white/40 font-medium">Direct IP</span>
                              )}
                            </div>
                          </td>

                          {/* Lokasi & ISP */}
                          <td className="px-6 py-4">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900 dark:text-white">
                                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                <span>{log.city || "Lokal"}{log.country ? `, ${log.country}` : ""}</span>
                              </div>
                              <span className="text-gray-500 dark:text-white/50 text-[11px] truncate max-w-[170px]" title={log.isp || "-"}>
                                {log.isp || "-"}
                              </span>
                            </div>
                          </td>

                          {/* Perangkat & OS */}
                          <td className="px-6 py-4">
                            <div className="flex flex-col gap-1 items-start">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900 dark:text-white capitalize">
                                {renderDeviceIcon(log.deviceType)}
                                <span>{log.deviceType || "Desktop"}</span>
                                {(log.deviceVendor || log.deviceModel) && (
                                  <span className="text-gray-400 font-normal">
                                    ({`${log.deviceVendor || ""} ${log.deviceModel || ""}`.trim()})
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-gray-500 dark:text-white/40">
                                {log.os || "Unknown OS"} • {log.browser || "Unknown Browser"}
                              </div>
                            </div>
                          </td>

                          {/* Aksi */}
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-2 opacity-70 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => setSelectedLog(log)}
                                className="p-2 text-gray-500 dark:text-white/50 hover:text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                                title="Lihat Detail Forensik"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {canDelete && (
                                <button
                                  onClick={() => handleDeleteItem(log.id)}
                                  className="p-2 text-gray-500 dark:text-white/50 hover:text-red-400 hover:bg-red-400/10 rounded-xl transition-colors cursor-pointer"
                                  title="Hapus Log"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* PAGINATION BAR IDENTICAL TO UsersClient.js */}
            {totalItems > 0 && (
              <div className="px-6 py-4 border-t border-gray-200/50 dark:border-white/10 bg-gray-50/50 dark:bg-white/[0.01] flex flex-col sm:flex-row items-center justify-between gap-4">
                {/* Range & Total Info */}
                <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-white/50 font-medium">
                  <span>
                    Menampilkan <strong className="text-gray-900 dark:text-white font-bold">{startIndex + 1}</strong> - <strong className="text-gray-900 dark:text-white font-bold">{endIndex}</strong> dari <strong className="text-gray-900 dark:text-white font-bold">{totalItems}</strong> log
                  </span>

                  <span className="hidden sm:inline text-gray-300 dark:text-white/10">|</span>

                  {/* Items Per Page Selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-gray-400">Tampilkan:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => handleLimitChange(Number(e.target.value))}
                      className="bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg px-2 py-1 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-primary/50 cursor-pointer"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                </div>

                {/* Page Navigation Buttons */}
                <div className="flex items-center gap-1">
                  {/* First Page */}
                  <button
                    onClick={() => refreshAll(1)}
                    disabled={currentPage === 1 || isPending}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed text-gray-600 dark:text-white/60 transition-colors cursor-pointer"
                    title="Halaman Pertama"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>

                  {/* Previous Page */}
                  <button
                    onClick={() => refreshAll(currentPage - 1)}
                    disabled={currentPage === 1 || isPending}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed text-gray-600 dark:text-white/60 transition-colors cursor-pointer"
                    title="Halaman Sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {/* Numbered Page Buttons */}
                  <div className="flex items-center gap-1 mx-1">
                    {pageNumbers.map((p, idx) => {
                      if (p === '...') {
                        return (
                          <span key={`dots-${idx}`} className="px-2 py-1 text-xs text-gray-400 dark:text-white/30">
                            ...
                          </span>
                        );
                      }
                      const isCurrent = p === currentPage;
                      return (
                        <button
                          key={p}
                          onClick={() => refreshAll(p)}
                          disabled={isPending}
                          className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isCurrent
                              ? "bg-primary text-[#050e0a] shadow-[0_0_10px_rgba(16,185,129,0.3)] scale-105"
                              : "border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 text-gray-700 dark:text-white/70"
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>

                  {/* Next Page */}
                  <button
                    onClick={() => refreshAll(currentPage + 1)}
                    disabled={currentPage >= totalPages || isPending}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed text-gray-600 dark:text-white/60 transition-colors cursor-pointer"
                    title="Halaman Selanjutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {/* Last Page */}
                  <button
                    onClick={() => refreshAll(totalPages)}
                    disabled={currentPage >= totalPages || isPending}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed text-gray-600 dark:text-white/60 transition-colors cursor-pointer"
                    title="Halaman Terakhir"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* TAB 2: FORENSIK & VISUALISASI KEAMANAN MATCHING AnalyticsClient */}
      {activeTab === "analytics" && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-6 relative z-10"
        >
          {/* Daily Trend Chart Matching AnalyticsClient */}
          <div className="bg-white dark:bg-[#08120e] border border-gray-100 dark:border-white/5 rounded-3xl p-6 sm:p-8 shadow-[0_4px_20px_rgb(0,0,0,0.02)] overflow-hidden [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none **:focus:outline-none">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Activity className="w-5 h-5 text-primary" />
                  <h3 className="font-display font-bold text-lg sm:text-xl text-gray-900 dark:text-white tracking-tight">
                    Tren Autentikasi Harian (14 Hari Terakhir)
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-white/50">
                  Volume sesi login yang berhasil dibanding percobaan gagal per hari.
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-sm"></span> Sukses
                </span>
                <span className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                  <span className="w-3 h-3 rounded-full bg-rose-500 shadow-sm"></span> Gagal
                </span>
              </div>
            </div>

            {isMounted && analytics?.dailyTrend && analytics.dailyTrend.length > 0 ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.dailyTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="glowSuccess" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="glowFailed" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.08} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-white/95 dark:bg-[#0c1813]/95 backdrop-blur-md border border-gray-200 dark:border-white/10 rounded-2xl p-4 shadow-xl text-xs space-y-1.5 min-w-36 z-50">
                              <p className="font-black text-gray-900 dark:text-white border-b border-gray-100 dark:border-white/5 pb-1">
                                {label}
                              </p>
                              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                                <span>Sukses:</span>
                                <span>{payload[0]?.value || 0}</span>
                              </div>
                              <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 font-bold">
                                <span>Gagal:</span>
                                <span>{payload[1]?.value || 0}</span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Area type="monotone" dataKey="success" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#glowSuccess)" name="Sukses" />
                    <Area type="monotone" dataKey="failed" stroke="#f43f5e" strokeWidth={2.5} fillOpacity={1} fill="url(#glowFailed)" name="Gagal" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex flex-col items-center justify-center text-gray-400 text-xs">
                <ShieldCheck className="w-8 h-8 mb-2 opacity-30" />
                <span>Belum cukup data riwayat untuk membuat grafik tren harian.</span>
              </div>
            )}
          </div>

          {/* Grid 2 Columns: Device Breakdown & Security Threat */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Device Distribution */}
            <div className="bg-white dark:bg-[#08120e] border border-gray-100 dark:border-white/5 rounded-3xl p-6 sm:p-7 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
              <div className="flex items-center gap-2 mb-1">
                <Monitor className="w-5 h-5 text-sky-500" />
                <h3 className="font-display font-bold text-lg text-gray-900 dark:text-white tracking-tight">
                  Distribusi Perangkat
                </h3>
              </div>
              <p className="text-xs text-gray-500 dark:text-white/50 mb-6">
                Proporsi login berdasarkan desktop, ponsel, dan tablet.
              </p>

              {analytics?.deviceDist && analytics.deviceDist.length > 0 ? (
                <div className="space-y-4">
                  {analytics.deviceDist.map((item, idx) => {
                    const totalDev = analytics.deviceDist.reduce((acc, curr) => acc + curr.count, 0) || 1;
                    const pct = Math.round((item.count / totalDev) * 100);
                    return (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex justify-between text-xs sm:text-sm font-bold">
                          <span className="capitalize flex items-center gap-2 text-gray-800 dark:text-white">
                            {renderDeviceIcon(item.device)}
                            {item.device}
                          </span>
                          <span className="text-gray-500 dark:text-white/60">{item.count} sesi ({pct}%)</span>
                        </div>
                        <div className="w-full bg-gray-100 dark:bg-white/5 rounded-full h-2.5 overflow-hidden">
                          <div 
                            className="bg-primary dark:bg-emerald-400 h-2.5 rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-gray-400">Tidak ada data perangkat.</p>
              )}
            </div>

            {/* Security Threat: Top Failed Login Targets */}
            <div className="bg-white dark:bg-[#08120e] border border-gray-100 dark:border-white/5 rounded-3xl p-6 sm:p-7 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                <h3 className="font-display font-bold text-lg text-gray-900 dark:text-white tracking-tight">
                  Mitigasi Brute-Force & Percobaan Gagal
                </h3>
              </div>
              <p className="text-xs text-gray-500 dark:text-white/50 mb-6">
                Daftar akun/email yang paling sering mengalami salah password atau kegagalan login.
              </p>

              {analytics?.topFailedTargets && analytics.topFailedTargets.length > 0 ? (
                <div className="divide-y divide-gray-100 dark:divide-white/5 text-xs sm:text-sm">
                  {analytics.topFailedTargets.map((target, idx) => (
                    <div key={idx} className="py-3 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-gray-900 dark:text-white">{target.email}</div>
                        <div className="text-xs text-gray-400 mt-0.5">
                          Terakhir dicoba: {new Date(target.lastAttempt).toLocaleString("id-ID")}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-500/20">
                        {target.failCount}x Gagal
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-gray-400 text-xs">
                  <ShieldCheck className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                  <p className="font-bold text-gray-700 dark:text-white/80">Sistem Autentikasi Aman</p>
                  <p className="text-gray-400 text-xs mt-0.5">Tidak terdeteksi percobaan pembobolan berulang.</p>
                </div>
              )}
            </div>
          </div>

          {/* Grid 2 Columns: Top Locations & Top Browsers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Top Cities */}
            <div className="bg-white dark:bg-[#08120e] border border-gray-100 dark:border-white/5 rounded-3xl p-6 sm:p-7 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
              <div className="flex items-center gap-2 mb-1">
                <MapPin className="w-5 h-5 text-rose-500" />
                <h3 className="font-display font-bold text-lg text-gray-900 dark:text-white tracking-tight">
                  Top 5 Wilayah / Kota Asal Login
                </h3>
              </div>
              <p className="text-xs text-gray-500 dark:text-white/50 mb-6">
                Kota dan wilayah asal pengguna dengan aktivitas login tertinggi.
              </p>

              {analytics?.topCities && analytics.topCities.length > 0 ? (
                <div className="space-y-3 text-xs sm:text-sm">
                  {analytics.topCities.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5">
                      <span className="font-bold text-gray-800 dark:text-white flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-black flex items-center justify-center text-xs">
                          {idx + 1}
                        </span>
                        {item.city}
                      </span>
                      <span className="font-bold text-gray-900 dark:text-white">{item.count} kunjungan</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400">Belum ada data lokasi.</p>
              )}
            </div>

            {/* Top Browsers & OS */}
            <div className="bg-white dark:bg-[#08120e] border border-gray-100 dark:border-white/5 rounded-3xl p-6 sm:p-7 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
              <div className="flex items-center gap-2 mb-1">
                <Globe className="w-5 h-5 text-purple-500" />
                <h3 className="font-display font-bold text-lg text-gray-900 dark:text-white tracking-tight">
                  Browser & Sistem Operasi
                </h3>
              </div>
              <p className="text-xs text-gray-500 dark:text-white/50 mb-6">
                Aplikasi peramban dan sistem operasi yang digunakan anggota.
              </p>

              <div className="space-y-5 text-xs sm:text-sm">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Browser Terbanyak:</div>
                  <div className="flex flex-wrap gap-2.5">
                    {analytics?.topBrowsers?.map((b, idx) => (
                      <span key={idx} className="px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200/50 dark:border-white/10 font-bold text-gray-700 dark:text-white">
                        {b.browser}: <span className="font-black text-emerald-600 dark:text-emerald-400">{b.count}</span>
                      </span>
                    )) || <span className="text-gray-400">Tidak ada data.</span>}
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 dark:border-white/5">
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Sistem Operasi (OS):</div>
                  <div className="flex flex-wrap gap-2.5">
                    {analytics?.topOs?.map((o, idx) => (
                      <span key={idx} className="px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200/50 dark:border-white/10 font-bold text-gray-700 dark:text-white">
                        {o.os}: <span className="font-black text-blue-600 dark:text-blue-400">{o.count}</span>
                      </span>
                    )) || <span className="text-gray-400">Tidak ada data.</span>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Modal Detail Inspeksi Matching UsersClient */}
      <AnimatePresence>
        {selectedLog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white dark:bg-[#081510] border border-gray-200 dark:border-white/10 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl overflow-y-auto max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-5 border-b border-gray-100 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className={`p-3 rounded-2xl ${selectedLog.status === "SUCCESS" ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500" : "bg-rose-50 dark:bg-rose-500/10 text-rose-500"}`}>
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-lg text-gray-900 dark:text-white tracking-tight">
                      Inspeksi Log Login #{selectedLog.id}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-white/40">
                      {new Date(selectedLog.createdAt).toLocaleString("id-ID")} WIB
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400 hover:text-gray-700 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="py-5 space-y-5 text-xs sm:text-sm">
                {/* Status Banner */}
                <div className={`p-4 rounded-2xl flex items-center justify-between border ${
                  selectedLog.status === "SUCCESS"
                    ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300"
                }`}>
                  <div className="flex items-center gap-2 font-bold">
                    {selectedLog.status === "SUCCESS" ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                    <span>Status Autentikasi: {selectedLog.status}</span>
                  </div>
                  {selectedLog.failureReason && (
                    <span className="font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-lg border border-rose-500/20">
                      Alasan: {selectedLog.failureReason}
                    </span>
                  )}
                </div>

                {/* Data Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Identitas Akun */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-2.5">
                    <span className="font-black uppercase tracking-wider text-gray-400 text-[10px]">Identitas Akun</span>
                    <div>
                      <div className="text-gray-400 text-xs">Nama Pengguna:</div>
                      <div className="font-bold text-gray-900 dark:text-white">{selectedLog.name || "Anonim / Unregistered"}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">Email:</div>
                      <div className="font-mono text-gray-900 dark:text-white font-semibold">{selectedLog.email}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">Role / Hak Akses:</div>
                      <div className="font-semibold text-gray-900 dark:text-white">{selectedLog.roleName ? selectedLog.roleName.replace(/_/g, " ") : "Tidak Terdaftar"}</div>
                    </div>
                  </div>

                  {/* Jaringan & Geolocation */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-2.5">
                    <span className="font-black uppercase tracking-wider text-gray-400 text-[10px]">Jaringan & Lokasi</span>
                    <div>
                      <div className="text-gray-400 text-xs">Alamat IP:</div>
                      <div 
                        onClick={() => copyToClipboard(selectedLog.ipAddress, "ip")}
                        className="font-mono font-bold text-gray-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer hover:text-primary transition-colors"
                        title="Klik untuk salin IP"
                      >
                        <span>{selectedLog.ipAddress || "127.0.0.1"}</span>
                        <Copy className="w-3.5 h-3.5 opacity-60" />
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">Estimasi Lokasi:</div>
                      <div className="font-bold text-gray-900 dark:text-white">
                        {selectedLog.city || "Unknown"}, {selectedLog.region || ""}, {selectedLog.country || ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">ISP / Provider:</div>
                      <div className="text-gray-900 dark:text-white font-semibold">{selectedLog.isp || "-"}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">Status VPN / Proxy:</div>
                      <div className={`font-bold ${selectedLog.isVpn ? "text-amber-500" : "text-emerald-500"}`}>
                        {selectedLog.isVpn ? "Terdeteksi Menggunakan VPN/Proxy" : "Koneksi Normal (Langsung)"}
                      </div>
                    </div>
                  </div>

                  {/* Perangkat & Sistem Operasi */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-2.5">
                    <span className="font-black uppercase tracking-wider text-gray-400 text-[10px]">Perangkat & OS</span>
                    <div>
                      <div className="text-gray-400 text-xs">Tipe Perangkat:</div>
                      <div className="font-bold text-gray-900 dark:text-white capitalize">{selectedLog.deviceType || "Desktop"}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">Vendor / Model:</div>
                      <div className="text-gray-900 dark:text-white font-semibold">
                        {`${selectedLog.deviceVendor || ""} ${selectedLog.deviceModel || ""}`.trim() || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">Sistem Operasi:</div>
                      <div className="font-bold text-gray-900 dark:text-white">
                        {selectedLog.os || "-"} {selectedLog.osVersion || ""}
                      </div>
                    </div>
                  </div>

                  {/* Browser & Sesi */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-2.5">
                    <span className="font-black uppercase tracking-wider text-gray-400 text-[10px]">Browser & Sesi</span>
                    <div>
                      <div className="text-gray-400 text-xs">Browser:</div>
                      <div className="font-bold text-gray-900 dark:text-white">
                        {selectedLog.browser || "-"} {selectedLog.browserVersion || ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">Opsi Remember Me:</div>
                      <div className={`font-bold ${selectedLog.rememberMe ? "text-emerald-500" : "text-gray-400"}`}>
                        {selectedLog.rememberMe ? "Ya (Sesi 30 Hari)" : "Tidak (Sesi Standar)"}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 text-xs">ID Pengguna Sistem:</div>
                      <div className="font-mono text-gray-900 dark:text-white">{selectedLog.userId || "Tidak Terdaftar"}</div>
                    </div>
                  </div>
                </div>

                {/* Raw User Agent */}
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-black uppercase tracking-wider text-gray-400 text-[10px]">
                      Raw User-Agent Header
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedLog.userAgent, "ua")}
                      className="text-xs font-bold text-primary hover:text-primary-focus flex items-center gap-1 cursor-pointer"
                    >
                      {copiedUa ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUa ? "Tersalin" : "Salin Header"}</span>
                    </button>
                  </div>
                  <p className="font-mono text-xs text-gray-600 dark:text-white/60 break-all bg-gray-100 dark:bg-black/30 p-3 rounded-xl border border-gray-200/50 dark:border-white/5">
                    {selectedLog.userAgent || "Tidak tersedia"}
                  </p>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-gray-100 dark:border-white/10 flex justify-between items-center">
                {canDelete ? (
                  <button
                    onClick={() => handleDeleteItem(selectedLog.id)}
                    className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Hapus Log Ini</span>
                  </button>
                ) : <div />}

                <button
                  onClick={() => setSelectedLog(null)}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-primary text-[#050e0a] hover:bg-primary-focus transition-all cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Purge Log Lama */}
      <AnimatePresence>
        {purgeModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-[#091510] border border-gray-200 dark:border-white/10 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl"
            >
              <div className="flex items-center gap-3.5 mb-5">
                <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-600">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display font-black text-lg text-gray-900 dark:text-white tracking-tight">
                    Pembersihan Log Audit
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-white/50">
                    Hapus catatan log riwayat login lama untuk efisiensi penyimpanan database.
                  </p>
                </div>
              </div>

              <div className="space-y-4 py-2 text-xs sm:text-sm">
                <label className="block text-gray-700 dark:text-white/80 font-bold">
                  Hapus log yang lebih lama dari:
                </label>
                <select
                  value={purgeDays}
                  onChange={(e) => setPurgeDays(Number(e.target.value))}
                  className="w-full px-4 py-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl font-bold text-gray-800 dark:text-white focus:outline-none focus:border-rose-500 cursor-pointer"
                >
                  <option value={7} className="dark:bg-[#08120e]">7 Hari (1 Minggu)</option>
                  <option value={30} className="dark:bg-[#08120e]">30 Hari (1 Bulan)</option>
                  <option value={60} className="dark:bg-[#08120e]">60 Hari (2 Bulan)</option>
                  <option value={90} className="dark:bg-[#08120e]">90 Hari (3 Bulan)</option>
                  <option value={180} className="dark:bg-[#08120e]">180 Hari (6 Bulan)</option>
                </select>
                <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400">
                  Perhatian: Tindakan ini permanen dan akan menghapus data riwayat login dari database selamanya.
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-gray-100 dark:border-white/10 flex justify-end gap-3 text-xs sm:text-sm">
                <button
                  onClick={() => setPurgeModalOpen(false)}
                  className="px-4 py-2.5 rounded-2xl border border-gray-200 dark:border-white/10 font-bold hover:bg-gray-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handlePurgeSubmit}
                  disabled={isPurging}
                  className="px-5 py-2.5 rounded-2xl font-bold bg-rose-600 hover:bg-rose-500 text-white transition-all shadow-md cursor-pointer disabled:opacity-50"
                >
                  {isPurging ? "Membersihkan..." : "Ya, Hapus Sekarang"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Arsip & Laporan Bulanan Google Drive */}
      <AnimatePresence>
        {monthlyModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white dark:bg-[#081510] border border-gray-200 dark:border-white/10 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl overflow-y-auto max-h-[90vh]"
            >
              <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <FolderArchive className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-lg text-gray-900 dark:text-white tracking-tight">
                      Arsip & Laporan Bulanan Drive
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-white/50">
                      Generate Google Spreadsheet bulanan otomatis ke folder Google Drive resmi.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setMonthlyModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400 hover:text-gray-700 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4 text-xs sm:text-sm">
                {/* Status Integrasi Box */}
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-700 dark:text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Google Drive & Sheets Terhubung
                    </span>
                    {googleStatus?.monthlyFolderUrl && (
                      <a
                        href={googleStatus.monthlyFolderUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-primary hover:text-primary-focus inline-flex items-center gap-1"
                      >
                        <span>Buka Folder Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-white/40">
                    Folder Tujuan: <strong className="text-gray-800 dark:text-white/80">📁 Laporan Audit Login Bulanan (Arsip Resmi)</strong>
                  </p>
                </div>

                {/* Periode Selector */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                      Pilih Bulan
                    </label>
                    <select
                      value={selectedMonthlyMonth}
                      onChange={(e) => setSelectedMonthlyMonth(Number(e.target.value))}
                      className="w-full px-3 py-2.5 bg-gray-50 dark:bg-[#0c1e17] border border-gray-200 dark:border-white/10 rounded-xl font-bold text-xs text-gray-900 dark:text-white focus:outline-none focus:border-primary cursor-pointer"
                    >
                      {[
                        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
                        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
                      ].map((m, idx) => (
                        <option key={idx + 1} value={idx + 1}>{m}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-white/40 mb-1.5">
                      Pilih Tahun
                    </label>
                    <select
                      value={selectedMonthlyYear}
                      onChange={(e) => setSelectedMonthlyYear(Number(e.target.value))}
                      className="w-full px-3 py-2.5 bg-gray-50 dark:bg-[#0c1e17] border border-gray-200 dark:border-white/10 rounded-xl font-bold text-xs text-gray-900 dark:text-white focus:outline-none focus:border-primary cursor-pointer"
                    >
                      {[2025, 2026, 2027, 2028].map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-gray-400">Pilihan Cepat:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setSelectedMonthlyMonth(now.getMonth() + 1);
                      setSelectedMonthlyYear(now.getFullYear());
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-white hover:bg-gray-200 cursor-pointer"
                  >
                    Bulan Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const prevMonth = now.getMonth() === 0 ? 12 : now.getMonth();
                      const prevYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
                      setSelectedMonthlyMonth(prevMonth);
                      setSelectedMonthlyYear(prevYear);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-white hover:bg-gray-200 cursor-pointer"
                  >
                    Bulan Lalu
                  </button>
                </div>

                {/* Security Immutable Note */}
                <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-500/20 text-xs text-gray-600 dark:text-white/70 space-y-1">
                  <p className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    Audit Trail Permanen & Anti-Hapus
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Setiap aktivitas login dicatat secara realtime ke Google Spreadsheet. Meskipun data di database dibersihkan / di-purge, berkas spreadsheet bulanan di folder Google Drive ini akan tetap tersimpan secara permanen.
                  </p>
                </div>

                {/* Result of recently generated report */}
                {lastGeneratedReport && (
                  <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 space-y-2">
                    <div className="flex items-center justify-between font-bold text-xs">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        Laporan {lastGeneratedReport.period} Berhasil Dibuat!
                      </span>
                      <span className="text-[11px] font-mono bg-emerald-500/20 px-2 py-0.5 rounded">
                        {lastGeneratedReport.totalLogsArchived} log
                      </span>
                    </div>
                    {lastGeneratedReport.spreadsheetUrl && (
                      <a
                        href={lastGeneratedReport.spreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-primary underline"
                      >
                        <span>Buka Spreadsheet Laporan Bulanan ↗</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-gray-100 dark:border-white/10 flex justify-end gap-3 text-xs sm:text-sm">
                <button
                  type="button"
                  onClick={() => setMonthlyModalOpen(false)}
                  disabled={isGeneratingMonthly}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 font-bold hover:bg-gray-100 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handleGenerateMonthlyReport}
                  disabled={isGeneratingMonthly}
                  className="px-5 py-2.5 rounded-xl font-bold bg-primary text-[#050e0a] hover:bg-primary-focus transition-all shadow-[0_0_15px_rgba(16,185,129,0.3)] cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  {isGeneratingMonthly ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengarsipkan ke Drive...</span>
                    </>
                  ) : (
                    <>
                      <FolderCheck className="w-4 h-4" />
                      <span>Generate & Simpan ke Drive</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
