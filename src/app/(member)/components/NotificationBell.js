"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  BookOpen,
  ClipboardCheck,
  CheckCheck,
} from "lucide-react";

const TYPE_META = {
  TASK_APPROVED: {
    icon: CheckCircle2,
    wrap: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  },
  TASK_REJECTED: {
    icon: AlertTriangle,
    wrap: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25",
  },
  NEW_TASK: {
    icon: Sparkles,
    wrap: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25",
  },
  NEW_MATERIAL: {
    icon: BookOpen,
    wrap: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/25",
  },
  ATTENDANCE_OPEN: {
    icon: ClipboardCheck,
    wrap: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
  },
};

function formatRelativeTime(iso) {
  if (!iso) return "";
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

function getStorageKey(userId) {
  return `sre_member_read_notifs_${userId || "anon"}`;
}

export default function NotificationBell({ userId }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [readIds, setReadIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const loadReadIds = useCallback(() => {
    try {
      const raw = window.localStorage.getItem(getStorageKey(userId));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [userId]);

  const persistReadIds = useCallback(
    (ids) => {
      try {
        window.localStorage.setItem(
          getStorageKey(userId),
          JSON.stringify(ids.slice(-100))
        );
      } catch {
        // ignore storage errors
      }
    },
    [userId]
  );

  const fetchNotifications = useCallback(async ({ showSpinner = false } = {}) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await fetch("/api/member/notifications", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setReadIds(loadReadIds());
      if (Array.isArray(data?.notifications)) {
        setNotifications(data.notifications);
      }
    } catch {
      // fail silently
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [loadReadIds]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const res = await fetch("/api/member/notifications", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;
        setReadIds(loadReadIds());
        if (Array.isArray(data?.notifications)) {
          setNotifications(data.notifications);
        }
      } catch {
        // fail silently
      }
    };
    loadInitial();

    const handleFocus = () => fetchNotifications({ showSpinner: false });
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadReadIds, fetchNotifications]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;

  const markRead = (id) => {
    if (readIds.includes(id)) return;
    const next = [...readIds, id];
    setReadIds(next);
    persistReadIds(next);
  };

  const markAllRead = () => {
    const next = Array.from(
      new Set([...readIds, ...notifications.map((n) => n.id)])
    );
    setReadIds(next);
    persistReadIds(next);
  };

  return (
    <div className="relative" ref={containerRef}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) fetchNotifications({ showSpinner: true });
        }}
        aria-label="Notifikasi"
        className="relative flex items-center justify-center p-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/5 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center border-2 border-white dark:border-[#07130e] leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="notification-panel"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-[76px] sm:top-auto sm:mt-2 sm:w-96 rounded-2xl bg-white dark:bg-[#08120e] border border-slate-200 dark:border-white/10 shadow-2xl z-[70] overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  Notifikasi
                </span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    {unreadCount} baru
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Tandai dibaca</span>
                </button>
              )}
            </div>

            {/* Body */}
            <div className="max-h-[65vh] sm:max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
              {loading && notifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Memuat notifikasi...
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-8 text-center">
                  <Bell className="w-8 h-8 text-slate-300 dark:text-white/20 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-600 dark:text-white/60">
                    Belum ada notifikasi baru
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-white/40 mt-0.5">
                    Update tugas, materi, dan sesi presensi akan muncul di sini.
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const meta = TYPE_META[item.type] || TYPE_META.NEW_TASK;
                  const Icon = meta.icon;
                  const isUnread = !readIds.includes(item.id);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => {
                        markRead(item.id);
                        setOpen(false);
                      }}
                      className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] ${
                        isUnread ? "bg-emerald-500/[0.04]" : ""
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.wrap}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-black text-slate-900 dark:text-white leading-snug">
                            {item.title}
                          </p>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-1" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-white/60 mt-0.5 leading-snug line-clamp-2">
                          {item.message}
                        </p>
                        <p className="text-[10px] font-semibold text-slate-400 dark:text-white/35 mt-1">
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
