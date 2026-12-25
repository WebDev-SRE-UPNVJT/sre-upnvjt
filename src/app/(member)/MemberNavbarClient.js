"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "next-themes";
import {
  BookOpen, Trophy, ClipboardCheck, FolderKanban, X,
  ChevronDown, LogOut, User, Award, Globe, Moon, Sun, Home, LayoutGrid, FileText, ChevronRight
} from "lucide-react";
import { getUserLevelData } from "@/lib/leveling";
import { useLanguage } from "@/i18n/LanguageProvider";
import NotificationBell from "./components/NotificationBell";

export default function MemberNavbarClient({ user, profile }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [academicDropdownOpen, setAcademicDropdownOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { language, setLanguage, t } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const academicRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (academicRef.current && !academicRef.current.contains(event.target)) {
        setAcademicDropdownOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close menus on path changes
  useEffect(() => {
    setIsOpen(false);
    setAcademicDropdownOpen(false);
    setProfileDropdownOpen(false);
  }, [pathname]);

  const navLinks = [
    { name: t("member_nav.home") || "Beranda", href: "/member" },
    { name: "Quest", href: "/member/tugas", icon: FolderKanban },
    { name: t("member_nav.leaderboard") || "Leaderboard", href: "/member/leaderboard", icon: Trophy },
    { name: t("member_nav.attendance") || "Presensi", href: "/member/absensi", icon: ClipboardCheck },
  ];

  const levelData = getUserLevelData(profile?.xp || user?.xp || 0);

  // Hide Navbar completely on the Quiz Taking page for fullscreen Quizizz experience
  const isTakingQuiz = pathname.match(/^\/member\/quiz\/\d+$/);
  if (isTakingQuiz) return null;

  return (
    <>
      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled
            ? "bg-white/80 dark:bg-[#07130e]/80 border-b border-slate-200 dark:border-white/5 backdrop-blur-md shadow-xl"
            : "bg-white/40 dark:bg-[#07130e]/40 border-b border-transparent backdrop-blur-md"
          }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Logo Section */}
            <div className="flex-shrink-0 flex items-center">
              <Link href="/member" className="flex items-center gap-2 group">
                <div
                  className="h-12 w-36 bg-primary dark:bg-white transition-all duration-300"
                  style={{
                    WebkitMaskImage: "url(/images/logo.webp)",
                    WebkitMaskSize: "contain",
                    WebkitMaskRepeat: "no-repeat",
                    WebkitMaskPosition: "left center",
                    maskImage: "url(/images/logo.webp)",
                    maskSize: "contain",
                    maskRepeat: "no-repeat",
                    maskPosition: "left center",
                  }}
                />
                <span className="hidden sm:inline-block text-[10px] uppercase tracking-widest bg-emerald-500/10 border border-emerald-500/25 text-primary font-bold px-2 py-0.5 rounded-md">
                  Member
                </span>
              </Link>
            </div>

            {/* Center Navigation Links (Desktop) */}
            <div className="hidden lg:flex items-center space-x-1">
              {/* Beranda Link */}
              <Link
                href="/member"
                className={`px-4 py-2 rounded-xl text-sm font-bold tracking-wide transition-all duration-300 ${pathname === "/member"
                    ? "bg-primary/10 text-primary border border-primary/20"
                    : "text-slate-500 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent"
                  }`}
              >
                {t("member_nav.home") || "Beranda"}
              </Link>

              {/* Academic Dropdown */}
              <div className="relative" ref={academicRef}>
                <button
                  onClick={() => setAcademicDropdownOpen(!academicDropdownOpen)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold tracking-wide transition-all duration-300 border ${pathname.startsWith("/member/literatur") ||
                      pathname.startsWith("/member/materi")
                      ? "bg-primary/10 text-primary border-primary/20"
                      : "text-slate-500 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 border-transparent"
                    }`}
                >
                  {t("member_nav.academic") || "Akademik"}
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-300 ${academicDropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>

                <AnimatePresence>
                  {academicDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute left-0 mt-2 w-56 rounded-xl bg-white dark:bg-[#08120e] border border-slate-200 dark:border-white/5 shadow-2xl p-2 z-[60] overflow-hidden"
                    >
                      <Link
                        href="/member/literatur"
                        className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold tracking-wide transition-all ${pathname.startsWith("/member/literatur")
                            ? "bg-primary/20 text-primary"
                            : "text-slate-500 dark:text-white/60 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
                          }`}
                      >
                        <BookOpen className="w-4 h-4" />
                        {t("member_nav.literature") || "Bank Literatur"}
                      </Link>
                      <Link
                        href="/member/quiz"
                        className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold tracking-wide transition-all ${pathname.startsWith("/member/quiz")
                            ? "bg-primary/20 text-primary"
                            : "text-slate-500 dark:text-white/60 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
                          }`}
                      >
                        <Award className="w-4 h-4" />
                        {t("member_nav.quiz") || "Quiz"}
                      </Link>
                      <Link
                        href="/member/materi"
                        className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold tracking-wide transition-all ${pathname.startsWith("/member/materi")
                            ? "bg-primary/20 text-primary"
                            : "text-slate-500 dark:text-white/60 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
                          }`}
                      >
                        <FolderKanban className="w-4 h-4" />
                        {t("member_nav.material") || "Materi"}
                      </Link>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Other links */}
              {navLinks.slice(1).map((link) => {
                const isActive = pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`px-4 py-2 rounded-xl text-sm font-bold tracking-wide transition-all duration-300 ${isActive
                        ? "bg-primary/10 text-primary border border-primary/20"
                        : "text-slate-500 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent"
                      }`}
                  >
                    {link.name}
                  </Link>
                );
              })}
            </div>

            {/* Right Section (Desktop) */}
            <div className="hidden lg:flex items-center gap-4">
              {/* Language Toggle */}
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => setLanguage(language === "id" ? "en" : "id")}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/5 transition-colors text-xs font-bold"
              >
                <Globe className="w-4 h-4" />
                {language.toUpperCase()}
              </motion.button>

              {/* Theme Toggle */}
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex items-center justify-center p-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/5 transition-colors"
              >
                {!mounted ? null : theme === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </motion.button>

              {/* Notification Bell */}
              <NotificationBell userId={user?.id} />

              {/* Profile Dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center gap-3 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl pl-3 pr-4 py-1.5 text-left transition-all"
                >
                  {user?.profilePictureUrl || user?.image ? (
                    <img
                      src={user.profilePictureUrl || user.image}
                      alt=""
                      className="w-8 h-8 rounded-full object-cover border border-white/20"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center font-black text-sm text-primary">
                      {user?.name?.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="max-w-[100px]">
                    <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {user?.name?.split(" ")[0]}
                    </p>
                    <p className="text-[9px] font-bold text-primary tracking-wide">
                      Lv. {levelData.currentLevel} {levelData.levelName}
                    </p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-white/50" />
                </button>

                <AnimatePresence>
                  {profileDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-[#08120e] border border-slate-200 dark:border-white/10 shadow-xl p-4 z-[60] overflow-hidden"
                    >
                      {/* User summary details */}
                      <div className="pb-4 mb-4 border-b border-slate-200 dark:border-white/5 flex items-center gap-3">
                        {user?.profilePictureUrl || user?.image ? (
                          <img
                            src={user.profilePictureUrl || user.image}
                            alt=""
                            className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-white/10"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center font-black text-lg text-primary">
                            {user?.name?.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h4 className="text-sm font-black text-slate-900 dark:text-white leading-none mb-1">
                            {user?.name}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-white/40 truncate w-40">
                            {user?.email}
                          </p>
                        </div>
                      </div>

                      {/* XP Progress Bar */}
                      <div className="mb-4">
                        <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider mb-1.5 text-slate-500 dark:text-white/60">
                          <span>XP: {levelData.totalXp}</span>
                          <span>Lvl {levelData.currentLevel}</span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden border border-slate-200 dark:border-white/5">
                          <div
                            className="h-full bg-gradient-to-r from-primary to-emerald-400 rounded-full"
                            style={{
                              width: `${levelData.progressPercentage}%`,
                            }}
                          />
                        </div>
                      </div>

                      {/* Links */}
                      <div className="flex flex-col gap-1 mb-4">
                        <Link
                          href="/member/profil"
                          className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-white/70 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white transition-all"
                        >
                          <User className="w-4 h-4 text-primary" />
                          Detail Profil
                        </Link>
                      </div>

                      {/* Sign out */}
                      <button
                        onClick={() => signOut({ callbackUrl: "/login" })}
                        className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-red-500 dark:text-red-400 bg-red-500/10 border border-red-500/15 hover:bg-red-500/20 font-bold transition-all text-xs"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Mobile Top Controls (No Hamburger — navigation uses Bottom Nav) */}
            <div className="flex items-center gap-2 lg:hidden">
              {/* Language Toggle (Mobile) */}
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => setLanguage(language === "id" ? "en" : "id")}
                className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-white/70 hover:bg-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors border border-slate-200 dark:border-white/5 font-bold text-xs cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>{language.toUpperCase()}</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex items-center justify-center p-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/5 transition-colors cursor-pointer"
              >
                {!mounted ? null : theme === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </motion.button>

              {/* Notification Bell (Mobile) */}
              <NotificationBell userId={user?.id} />
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Bottom Navigation Bar (Portaled to document.body so parent overflow/transform never clips it) */}
      {mounted &&
        createPortal(
          <>
            <nav
              aria-label="Navigasi Mobile"
              className="lg:hidden fixed left-0 right-0 z-[70] px-3 pointer-events-none"
              style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}
            >
              <div className="pointer-events-auto relative mx-auto max-w-md rounded-[28px] bg-white/90 dark:bg-[#081711]/90 backdrop-blur-2xl border border-slate-200/85 dark:border-emerald-400/15 shadow-[0_16px_42px_-10px_rgba(15,23,42,0.2),0_4px_16px_-4px_rgba(16,185,129,0.12)] dark:shadow-[0_18px_48px_-10px_rgba(0,0,0,0.7),0_0_24px_-8px_rgba(16,185,129,0.22)]">
                {/* Subtle glass specular highlight */}
                <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/55 to-transparent" />

                <div className="grid grid-cols-5 items-center h-[66px] px-1.5">
                  {/* 1. Home */}
                  {(() => {
                    const isActive = pathname === "/member";
                    return (
                      <Link
                        href="/member"
                        onClick={() => setIsOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-colors duration-200 ${isActive
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-slate-400 dark:text-white/45 hover:text-slate-700 dark:hover:text-white/80"
                          }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="memberBottomNavActivePill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-2xl bg-emerald-500/12 dark:bg-emerald-400/15 border border-emerald-500/20 dark:border-emerald-400/25"
                          />
                        )}
                        <Home className={`relative z-10 w-[19px] h-[19px] transition-transform duration-200 ${isActive ? "stroke-[2.5] -translate-y-0.5" : "stroke-[2]"}`} />
                        <span className={`relative z-10 mt-0.5 text-[10px] leading-none tracking-tight ${isActive ? "font-extrabold" : "font-semibold"}`}>
                          Home
                        </span>
                      </Link>
                    );
                  })()}

                  {/* 2. Material */}
                  {(() => {
                    const isActive = pathname.startsWith("/member/materi");
                    return (
                      <Link
                        href="/member/materi"
                        onClick={() => setIsOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-colors duration-200 ${isActive
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-slate-400 dark:text-white/45 hover:text-slate-700 dark:hover:text-white/80"
                          }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="memberBottomNavActivePill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-2xl bg-emerald-500/12 dark:bg-emerald-400/15 border border-emerald-500/20 dark:border-emerald-400/25"
                          />
                        )}
                        <BookOpen className={`relative z-10 w-[19px] h-[19px] transition-transform duration-200 ${isActive ? "stroke-[2.5] -translate-y-0.5" : "stroke-[2]"}`} />
                        <span className={`relative z-10 mt-0.5 text-[10px] leading-none tracking-tight ${isActive ? "font-extrabold" : "font-semibold"}`}>
                          Material
                        </span>
                      </Link>
                    );
                  })()}

                  {/* 3. Leaderboard (Elevated Center Spotlight) */}
                  {(() => {
                    const isActive = pathname.startsWith("/member/leaderboard");
                    return (
                      <Link
                        href="/member/leaderboard"
                        onClick={() => setIsOpen(false)}
                        aria-label="Leaderboard"
                        aria-current={isActive ? "page" : undefined}
                        className="relative flex flex-col items-center justify-end h-full pb-2 group"
                      >
                        <motion.div
                          whileTap={{ scale: 0.9 }}
                          transition={{ type: "spring", stiffness: 500, damping: 28 }}
                          className={`-mt-8 mb-1 relative flex items-center justify-center w-[54px] h-[54px] rounded-full bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 text-white transition-all duration-300 ${isActive
                              ? "ring-[4px] ring-emerald-400/40 dark:ring-emerald-400/35 shadow-[0_12px_30px_-2px_rgba(16,185,129,0.7)] scale-[1.05]"
                              : "ring-[4px] ring-white/95 dark:ring-[#07130e]/95 shadow-[0_10px_24px_-4px_rgba(16,185,129,0.5)] group-hover:scale-[1.04]"
                            }`}
                        >
                          <div className="pointer-events-none absolute inset-1 rounded-full border border-white/25" />
                          <Trophy className={`w-[22px] h-[22px] drop-shadow-sm ${isActive ? "stroke-[2.5]" : "stroke-[2.2]"}`} />
                        </motion.div>
                        <span
                          className={`text-[9.5px] leading-none tracking-tight whitespace-nowrap transition-colors ${isActive
                              ? "font-extrabold text-emerald-700 dark:text-emerald-300"
                              : "font-bold text-slate-500 dark:text-white/60 group-hover:text-emerald-600 dark:group-hover:text-emerald-400"
                            }`}
                        >
                          Leaderboard
                        </span>
                      </Link>
                    );
                  })()}

                  {/* 4. Quest */}
                  {(() => {
                    const isActive = pathname.startsWith("/member/tugas");
                    return (
                      <Link
                        href="/member/tugas"
                        onClick={() => setIsOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-colors duration-200 ${isActive
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-slate-400 dark:text-white/45 hover:text-slate-700 dark:hover:text-white/80"
                          }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="memberBottomNavActivePill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-2xl bg-emerald-500/12 dark:bg-emerald-400/15 border border-emerald-500/20 dark:border-emerald-400/25"
                          />
                        )}
                        <FolderKanban className={`relative z-10 w-[19px] h-[19px] transition-transform duration-200 ${isActive ? "stroke-[2.5] -translate-y-0.5" : "stroke-[2]"}`} />
                        <span className={`relative z-10 mt-0.5 text-[10px] leading-none tracking-tight ${isActive ? "font-extrabold" : "font-semibold"}`}>
                          Quest
                        </span>
                      </Link>
                    );
                  })()}

                  {/* 5. More */}
                  {(() => {
                    const isMoreRoute =
                      pathname.startsWith("/member/absensi") ||
                      pathname.startsWith("/member/quiz") ||
                      pathname.startsWith("/member/literatur") ||
                      pathname.startsWith("/member/achievement") ||
                      pathname.startsWith("/member/dokumen") ||
                      pathname.startsWith("/member/profil");
                    const isMoreActive = isOpen || isMoreRoute;
                    return (
                      <button
                        type="button"
                        onClick={() => setIsOpen((prev) => !prev)}
                        aria-expanded={isOpen}
                        aria-label="More menu"
                        className={`relative flex flex-col items-center justify-center h-[52px] rounded-2xl transition-colors duration-200 cursor-pointer ${isMoreActive
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-slate-400 dark:text-white/45 hover:text-slate-700 dark:hover:text-white/80"
                          }`}
                      >
                        {isMoreActive && (
                          <motion.span
                            layoutId="memberBottomNavActivePill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-2xl bg-emerald-500/12 dark:bg-emerald-400/15 border border-emerald-500/20 dark:border-emerald-400/25"
                          />
                        )}
                        <span className="relative z-10">
                          <LayoutGrid
                            className={`w-[19px] h-[19px] transition-transform duration-300 ${isOpen ? "rotate-90 stroke-[2.5]" : isMoreRoute ? "stroke-[2.5] -translate-y-0.5" : "stroke-[2]"}`}
                          />
                          {isMoreRoute && !isOpen && (
                            <span className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          )}
                        </span>
                        <span className={`relative z-10 mt-0.5 text-[10px] leading-none tracking-tight ${isMoreActive ? "font-extrabold" : "font-semibold"}`}>
                          More
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>
            </nav>

            {/* Mobile "Lainnya" Bottom Sheet */}
            <AnimatePresence>
              {isOpen && (
                <motion.div
                  key="mobile-sheet-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsOpen(false)}
                  className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-[90]"
                />
              )}
              {isOpen && (
                <motion.div
                  key="mobile-sheet-panel"
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", damping: 28, stiffness: 280 }}
                  className="lg:hidden fixed bottom-0 left-0 right-0 max-h-[82dvh] bg-white dark:bg-[#07130e] border-t border-slate-200 dark:border-white/10 rounded-t-3xl shadow-2xl z-[100] overflow-y-auto flex flex-col pb-[env(safe-area-inset-bottom)]"
                >
                  {/* Drag handle indicator */}
                  <div className="pt-3 pb-1 flex justify-center shrink-0">
                    <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20" />
                  </div>

                  {/* Header */}
                  <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 dark:border-white/5">
                    <div className="flex items-center gap-3 min-w-0">
                      {user?.profilePictureUrl || user?.image ? (
                        <img
                          src={user.profilePictureUrl || user.image}
                          alt=""
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-white/10 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center font-black text-sm text-primary shrink-0">
                          {user?.name?.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {user?.name}
                        </h4>
                        <p className="text-[10px] font-bold text-primary uppercase tracking-wider">
                          Lv. {levelData.currentLevel} • {levelData.levelName} • {levelData.totalXp} XP
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      aria-label="Tutup menu"
                      className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-white/60 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Secondary Menu Grid */}
                  <div className="p-4 grid grid-cols-2 gap-2.5">
                    {[
                      { label: t("member_nav.attendance") || "Presensi", href: "/member/absensi", icon: ClipboardCheck },
                      { label: t("member_nav.quiz") || "Quiz", href: "/member/quiz", icon: Award },
                      { label: t("member_nav.literature") || "Bank Literatur", href: "/member/literatur", icon: BookOpen },
                      { label: "Achievement", href: "/member/achievement", icon: Award },
                      { label: "Dokumen", href: "/member/dokumen", icon: FileText },
                      { label: "Detail Profil", href: "/member/profil", icon: User },
                    ].map((link) => {
                      const Icon = link.icon;
                      const isActive = pathname.startsWith(link.href);
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setIsOpen(false)}
                          className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border text-xs font-bold transition-all ${isActive
                              ? "bg-primary/10 border-primary/25 text-primary"
                              : "bg-slate-50 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/5 text-slate-700 dark:text-white/80 hover:bg-slate-100 dark:hover:bg-white/5"
                            }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-primary" : "text-slate-400 dark:text-white/45"}`} />
                            <span className="truncate">{link.label}</span>
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-40 shrink-0" />
                        </Link>
                      );
                    })}
                  </div>

                  {/* Sign Out */}
                  <div className="px-4 pb-5 pt-1">
                    <button
                      type="button"
                      onClick={() => signOut({ callbackUrl: "/login" })}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-xs font-bold text-red-500 dark:text-red-400 bg-red-500/10 border border-red-500/15 hover:bg-red-500/20 transition-all cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar dari Akun</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>,
          document.body
        )}
    </>
  );
}
