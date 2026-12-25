"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "next-themes";
import { 
  BookOpen, ClipboardCheck, X, 
  ChevronDown, LogOut, User, Globe, Moon, Sun, FileText, LayoutDashboard, Link as LinkIcon, LayoutGrid, ChevronRight
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";

export default function StaffNavbarClient({ user }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { language, setLanguage, t } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
    setProfileDropdownOpen(false);
  }, [pathname]);

  const navLinks = [
    { name: t("staff_nav.home") || "Beranda", href: "/officer", icon: LayoutDashboard },
    { name: t("staff_nav.orders") || "Task Orders", href: "/officer/orders", icon: ClipboardCheck },
    { name: t("staff_nav.links") || "SRE Links", href: "/officer/links", icon: LinkIcon },
    { name: t("staff_nav.literature") || "Literatur", href: "/officer/literatur", icon: BookOpen },
    { name: t("staff_nav.documents") || "Dokumen", href: "/officer/dokumen", icon: FileText },
  ];

  return (
    <>
      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? "bg-white/80 dark:bg-[#07130e]/80 border-b border-slate-200 dark:border-white/5 backdrop-blur-md shadow-xl"
            : "bg-white/40 dark:bg-[#07130e]/40 border-b border-transparent backdrop-blur-md"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Logo Section */}
            <div className="flex-shrink-0 flex items-center">
              <Link href="/officer" className="flex items-center gap-2 group">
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
                <span className="hidden sm:inline-block text-[10px] uppercase tracking-widest bg-blue-500/10 border border-blue-500/25 text-blue-500 font-bold px-2 py-0.5 rounded-md">
                  Officer
                </span>
              </Link>
            </div>

            {/* Center Navigation Links (Desktop) */}
            <div className="hidden lg:flex items-center space-x-1">
              {navLinks.map((link) => {
                // Determine if active. If it's "/officer", strictly match. Otherwise startsWith.
                const isActive = link.href === "/officer" 
                  ? pathname === "/officer" 
                  : pathname.startsWith(link.href);
                  
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    className={`px-4 py-2 rounded-lg text-sm font-bold tracking-wide transition-all duration-300 ${
                      isActive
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
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/5 transition-colors text-xs font-bold cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                {language.toUpperCase()}
              </motion.button>

              {/* Theme Toggle */}
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex items-center justify-center p-2 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/5 transition-colors cursor-pointer"
              >
                {!mounted ? null : theme === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </motion.button>

              {/* Profile Dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center gap-3 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 rounded-lg pl-3 pr-4 py-1.5 text-left transition-all cursor-pointer"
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
                    <p className="text-[9px] font-bold text-primary tracking-wide uppercase">
                      {user?.roleName === "STAFF" ? "Officer" : (user?.roleName || "Officer")}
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
                      className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-[#08120e] border border-slate-200 dark:border-white/5 shadow-2xl p-4 z-[60] overflow-hidden"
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

                      {/* Links */}
                      <div className="flex flex-col gap-1 mb-4">
                        <Link
                          href="/officer/profil"
                          className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold text-slate-600 dark:text-white/70 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white transition-all"
                        >
                          <User className="w-4 h-4 text-primary" />
                          {t("staff_nav.profile_detail") || "Detail Profil"}
                        </Link>
                      </div>

                      {/* Sign out */}
                      <button
                        onClick={() => signOut({ callbackUrl: "/login" })}
                        className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg text-red-400 bg-red-500/10 border border-red-500/15 hover:bg-red-500/25 font-bold transition-all text-xs cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        {t("staff_nav.sign_out") || "Sign Out"}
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
                className="flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-white/70 hover:bg-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors border border-slate-200 dark:border-white/5 font-bold text-xs cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>{language.toUpperCase()}</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex items-center justify-center p-2 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/5 transition-colors cursor-pointer"
              >
                {!mounted ? null : theme === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </motion.button>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Bottom Navigation Bar (Portaled to document.body so parent overflow/transform never clips it) */}
      {mounted &&
        createPortal(
          <>
            <nav
              aria-label="Navigasi Officer Mobile"
              className="lg:hidden fixed bottom-0 left-0 right-0 z-[70] bg-white/95 dark:bg-[#07130e]/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-white/10 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] dark:shadow-[0_-8px_30px_rgba(0,0,0,0.45)] pb-[env(safe-area-inset-bottom)]"
            >
              <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
                {[
                  { label: t("staff_nav.home") || "Beranda", href: "/officer", icon: LayoutDashboard, exact: true },
                  { label: "Orders", href: "/officer/orders", icon: ClipboardCheck },
                  { label: "Links", href: "/officer/links", icon: LinkIcon },
                  { label: t("staff_nav.literature") || "Literatur", href: "/officer/literatur", icon: BookOpen },
                ].map((item) => {
                  const Icon = item.icon;
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setIsOpen(false)}
                      className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors ${
                        isActive
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-400 dark:text-white/45 hover:text-slate-700 dark:hover:text-white/80"
                      }`}
                    >
                      {isActive && (
                        <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-emerald-500" />
                      )}
                      <Icon className={`w-5 h-5 ${isActive ? "stroke-[2.5]" : "stroke-[2]"}`} />
                      <span className="truncate max-w-full px-0.5">{item.label}</span>
                    </Link>
                  );
                })}

                {(() => {
                  const isMoreActive =
                    isOpen ||
                    pathname.startsWith("/officer/dokumen") ||
                    pathname.startsWith("/officer/profil");
                  return (
                    <button
                      type="button"
                      onClick={() => setIsOpen((prev) => !prev)}
                      className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                        isMoreActive
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-400 dark:text-white/45 hover:text-slate-700 dark:hover:text-white/80"
                      }`}
                    >
                      {isMoreActive && (
                        <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-emerald-500" />
                      )}
                      <LayoutGrid className={`w-5 h-5 ${isMoreActive ? "stroke-[2.5]" : "stroke-[2]"}`} />
                      <span>{language === "en" ? "More" : "Lainnya"}</span>
                    </button>
                  );
                })()}
              </div>
            </nav>

            {/* Mobile "Lainnya" Bottom Sheet */}
            <AnimatePresence>
              {isOpen && (
                <motion.div
                  key="staff-sheet-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsOpen(false)}
                  className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-[90]"
                />
              )}
              {isOpen && (
                <motion.div
                  key="staff-sheet-panel"
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", damping: 28, stiffness: 280 }}
                  className="lg:hidden fixed bottom-0 left-0 right-0 max-h-[80dvh] bg-white dark:bg-[#07130e] border-t border-slate-200 dark:border-white/10 rounded-t-3xl shadow-2xl z-[100] overflow-y-auto flex flex-col pb-[env(safe-area-inset-bottom)]"
                >
                  <div className="pt-3 pb-1 flex justify-center shrink-0">
                    <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20" />
                  </div>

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
                          {user?.roleName === "STAFF" ? "Officer" : (user?.roleName || "Officer")}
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

                  <div className="p-4 grid grid-cols-2 gap-2.5">
                    {[
                      { label: t("staff_nav.documents") || "Dokumen", href: "/officer/dokumen", icon: FileText },
                      { label: t("staff_nav.profile") || "Detail Profil", href: "/officer/profil", icon: User },
                    ].map((link) => {
                      const Icon = link.icon;
                      const isActive = pathname.startsWith(link.href);
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setIsOpen(false)}
                          className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border text-xs font-bold transition-all ${
                            isActive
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

                  <div className="px-4 pb-5 pt-1">
                    <button
                      type="button"
                      onClick={() => signOut({ callbackUrl: "/login" })}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-xs font-bold text-red-500 dark:text-red-400 bg-red-500/10 border border-red-500/15 hover:bg-red-500/20 transition-all cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t("staff_nav.logout") || "Keluar dari Akun"}</span>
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
