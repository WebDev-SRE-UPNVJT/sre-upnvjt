"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar, MapPin, Tag, ArrowRight, Activity, Search,
  CheckCircle2, Sparkles, Users, CreditCard, Leaf
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { formatJakartaDisplay } from "@/lib/dateUtils";

// Animation Variants matching other Public Clients (ContentPublicClient, MerchPublicClient)
const staggerGrid = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

const cardVariant = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, y: -10, transition: { duration: 0.2 } },
};

const fadeUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] },
};

// Empty State matching Public Pages Style
function EmptyState({ query, onReset }) {
  const { t } = useLanguage();
  return (
    <motion.div
      key="empty"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="text-center py-12 sm:py-24 flex flex-col items-center gap-6"
    >
      <div className="relative">
        <motion.div
          animate={{ scale: [1, 1.08, 1], opacity: [0.4, 0.6, 0.4] }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 rounded-full bg-yellow-300/30 dark:bg-emerald-400/20 blur-xl"
          aria-hidden="true"
        />
        <div className="relative w-24 h-24 rounded-full bg-[#099c6d] dark:bg-emerald-950 border-2 border-yellow-300 dark:border-emerald-400 flex items-center justify-center shadow-lg">
          <Leaf className="w-10 h-10 text-yellow-300 dark:text-emerald-400" aria-hidden="true" />
        </div>
      </div>
      <div>
        <h3 className="text-2xl font-display font-black uppercase tracking-tight text-white dark:text-white mb-2 drop-shadow-sm">
          {t("visitor.events.no_events")}
        </h3>
        <p className="text-sm text-emerald-50/90 dark:text-gray-300 max-w-sm mx-auto leading-relaxed font-medium">
          {query
            ? t("visitor.events.no_results", { query })
            : t("visitor.events.no_category_events")}
        </p>
      </div>
      <button
        onClick={onReset}
        className="mt-2 px-8 py-3 rounded-full bg-yellow-300 dark:bg-emerald-500 text-slate-950 dark:text-slate-950 border-2 border-yellow-400 dark:border-emerald-600 text-xs font-black uppercase tracking-widest hover:bg-yellow-400 dark:hover:bg-emerald-400 shadow-md transition-all duration-300 cursor-pointer"
      >
        {t("visitor.events.browse_all")}
      </button>
    </motion.div>
  );
}

export default function EventsClient({ initialEvents = [] }) {
  const { t, language } = useLanguage();
  const [events] = useState(initialEvents);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  const categories = [
    "ALL",
    ...Array.from(new Set(events.map(e => e.category).filter(Boolean)))
  ];

  const getCategoryLabel = (cat) => {
    return t(`visitor.events.categories.${cat}`) || cat;
  };

  const filteredEvents = events.filter(ev => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      (ev.title || "").toLowerCase().includes(q) ||
      (ev.description || "").toLowerCase().includes(q) ||
      (ev.location || "").toLowerCase().includes(q);
    const matchCategory = selectedCategory === "ALL" || ev.category === selectedCategory;
    return matchSearch && matchCategory;
  });

  return (
    <div className="min-h-screen bg-[#0bb37e] dark:bg-[#07130e] text-white dark:text-white font-sans selection:bg-yellow-300 dark:selection:bg-emerald-400 selection:text-slate-950 transition-colors duration-300">
      
      {/* ─── Hero / Filter Section ─── */}
      <section
        id="hero"
        className="scroll-mt-20 pt-28 pb-10 sm:pt-36 sm:pb-16 px-6 relative overflow-hidden bg-[#0bb37e] dark:bg-[#07130e] transition-colors duration-300"
      >
        {/* Subtle Decorative Background Glows */}
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-yellow-300/10 dark:bg-emerald-500/10 blur-[140px] rounded-full pointer-events-none" aria-hidden="true" />
        <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-yellow-300/10 dark:bg-emerald-500/10 blur-[100px] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-0 md:px-6 relative z-10 text-center">
          <motion.div {...fadeUp} initial={fadeUp.initial} animate={fadeUp.animate} transition={fadeUp.transition}>
            {/* Eyebrow Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 dark:bg-white/5 border border-white/20 dark:border-white/10 text-yellow-300 dark:text-emerald-400 text-xs font-bold uppercase tracking-widest mt-4 sm:mt-0 mb-6 shadow-sm">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{t("visitor.events.hero_badge")}</span>
            </div>

            {/* Title */}
            <h1 className="text-3xl xs:text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tighter mb-6 text-white dark:text-white font-display uppercase">
              {t("visitor.events.title_prefix")}
              <span className="text-yellow-300 dark:text-emerald-400">
                {t("visitor.events.title_highlight")}
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-base sm:text-lg text-emerald-50/90 dark:text-white/60 max-w-2xl mx-auto mb-10 leading-relaxed font-light">
              {t("visitor.events.subtitle")}
            </p>

            {/* Search Bar */}
            <div className="relative max-w-xl mx-auto mb-8 group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-yellow-300 dark:text-emerald-400 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                placeholder={t("visitor.events.search_placeholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search events"
                className="w-full bg-[#099c6d] dark:bg-[#0a1f15] border-2 border-white/30 dark:border-white/15 rounded-2xl py-4 pl-12 pr-6 text-white dark:text-white placeholder:text-white/70 dark:placeholder:text-white/40 focus:outline-none focus:border-yellow-300 dark:focus:border-emerald-400 font-bold transition-all duration-300 shadow-md text-sm sm:text-base"
              />
            </div>

            {/* Category Filter Pills */}
            {categories.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {categories.map((cat) => {
                  const isActive = selectedCategory === cat;
                  const count = cat === "ALL" 
                    ? events.length 
                    : events.filter(e => e.category === cat).length;

                  return (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-5 py-2.5 rounded-full text-xs font-black uppercase tracking-wider transition-all duration-300 cursor-pointer flex items-center gap-2 ${
                        isActive
                          ? "bg-yellow-300 dark:bg-emerald-400 text-slate-950 font-black shadow-lg shadow-black/20 dark:shadow-emerald-500/20 scale-105"
                          : "bg-white/10 dark:bg-white/5 hover:bg-white/20 text-white border border-white/20 dark:border-white/10"
                      }`}
                    >
                      <span>{getCategoryLabel(cat)}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                        isActive 
                          ? "bg-black/15 text-slate-950 font-black" 
                          : "bg-white/15 text-white/90"
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* ─── Event Grid Section (NO BANNER, CLEAN & ELEGANT) ─── */}
      <section
        id="grid"
        aria-live="polite"
        className="scroll-mt-20 py-10 sm:py-20 px-6 bg-[#0aa373] dark:bg-[#050e0a] border-t-2 border-white/25 dark:border-transparent relative z-10 transition-colors duration-300"
      >
        <div className="max-w-7xl mx-auto px-0 md:px-6">
          <AnimatePresence mode="wait">
            {filteredEvents.length === 0 ? (
              <EmptyState
                key="empty-state"
                query={searchQuery}
                onReset={() => {
                  setSearchQuery("");
                  setSelectedCategory("ALL");
                }}
              />
            ) : (
              <motion.div
                key={`grid-${selectedCategory}-${searchQuery}`}
                variants={staggerGrid}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0 }}
                className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8"
              >
                {filteredEvents.map((ev) => {
                  const hasPricing = ev.isPaid && Array.isArray(ev.pricingTiers) && ev.pricingTiers.length > 0;
                  const minPrice = hasPricing ? Math.min(...ev.pricingTiers.map(t => parseInt(t.price) || 0)) : 0;
                  const maxPrice = hasPricing ? Math.max(...ev.pricingTiers.map(t => parseInt(t.price) || 0)) : 0;
                  const isClosed = Boolean(ev.registrationDeadline && new Date() > new Date(ev.registrationDeadline));

                  return (
                    <motion.div
                      key={ev.id}
                      variants={cardVariant}
                      layout
                      className="group"
                    >
                      <div className="bg-[#099c6d] dark:bg-[#0d1f17] border-2 border-yellow-300/60 dark:border-white/15 rounded-3xl p-6 sm:p-8 flex flex-col justify-between hover:shadow-2xl hover:border-yellow-300 hover:dark:border-emerald-400/50 hover:-translate-y-1.5 transition-all duration-300 shadow-md relative overflow-hidden h-full">
                        
                        {/* Decorative Accent Glow */}
                        <div className="absolute top-0 right-0 w-36 h-36 bg-yellow-300/10 dark:bg-emerald-500/10 rounded-full blur-2xl group-hover:bg-yellow-300/20 group-hover:dark:bg-emerald-500/20 transition-all pointer-events-none" />

                        <div>
                          {/* Header Badges & Pricing */}
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-3 py-1 rounded-full bg-white/15 dark:bg-emerald-500/10 border border-white/25 dark:border-emerald-500/20 text-yellow-300 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider shadow-sm">
                                {getCategoryLabel(ev.category || "SEMINAR")}
                              </span>
                              {ev.registrationDeadline ? (
                                isClosed ? (
                                  <span className="px-2.5 py-1 rounded-full bg-red-500/25 border border-red-500/40 text-red-200 text-[10px] font-black uppercase tracking-wider">
                                    {language === "id" ? "DITUTUP" : "CLOSED"}
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-full bg-black/20 dark:bg-white/5 border border-white/15 dark:border-white/10 text-white/90 dark:text-white/80 text-[10px] font-bold uppercase tracking-wider">
                                    {language === "id" ? "s/d " : "until "} {formatJakartaDisplay(ev.registrationDeadline, { day: "numeric", month: "short" }, language === "id" ? "id-ID" : "en-US")}
                                  </span>
                                )
                              ) : (
                                <span className="px-2.5 py-1 rounded-full bg-black/20 dark:bg-white/5 border border-white/15 dark:border-white/10 text-white/90 dark:text-white/80 text-[10px] font-bold uppercase tracking-wider">
                                  {language === "id" ? "BUKA" : "OPEN"}
                                </span>
                              )}
                            </div>

                            {/* Pricing Pill */}
                            <div>
                              {ev.isPaid ? (
                                <span className="inline-flex items-center px-3 py-1 rounded-full bg-black/20 dark:bg-emerald-500/10 border border-yellow-300/30 dark:border-emerald-500/30 text-yellow-300 dark:text-emerald-400 font-black text-xs">
                                  {hasPricing && minPrice > 0 ? (
                                    minPrice === maxPrice
                                      ? t("visitor.events.price_idr", { price: minPrice.toLocaleString("id-ID") })
                                      : t("visitor.events.from_price", { price: minPrice.toLocaleString("id-ID") })
                                  ) : t("visitor.events.paid")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-3 py-1 rounded-full bg-black/15 dark:bg-white/5 border border-white/20 dark:border-white/10 text-white dark:text-teal-300 font-black text-xs">
                                  {t("visitor.events.free_rsvp")}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Title */}
                          <h3 className="text-xl sm:text-2xl font-display font-black text-white group-hover:text-yellow-300 group-hover:dark:text-emerald-400 transition-colors line-clamp-2 leading-snug mb-3">
                            {ev.title}
                          </h3>

                          {/* Description */}
                          <p className="text-xs sm:text-sm text-emerald-50/85 dark:text-white/60 line-clamp-3 leading-relaxed mb-6 font-light">
                            {ev.description || (language === "id" 
                              ? "Klik untuk membaca detail agenda dan mengisi formulir RSVP konfirmasi kehadiran." 
                              : "Click to read agenda details and fill out the RSVP attendance confirmation form.")}
                          </p>

                          {/* Meta Information (Date & Location) */}
                          <div className="space-y-2.5 mb-6 p-4 rounded-2xl bg-[#088c62] dark:bg-black/35 border border-white/20 dark:border-white/10 text-xs text-white/90 dark:text-slate-200 transition-colors">
                            <div className="flex items-center gap-3">
                              <Calendar className="w-4 h-4 text-yellow-300 dark:text-emerald-400 shrink-0" />
                              <span className="font-bold text-white">
                                {formatJakartaDisplay(
                                  ev.eventDate,
                                  { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false },
                                  language === "id" ? "id-ID" : "en-US"
                                )} {t("visitor.events.wib")}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <MapPin className="w-4 h-4 text-yellow-300 dark:text-emerald-400 shrink-0" />
                              <span className="truncate text-white/90 dark:text-slate-300">
                                {ev.location || t("visitor.events.online_event")}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Card Action Footer */}
                        <div className="pt-4 border-t border-white/15 dark:border-white/10 flex items-center justify-between gap-4">
                          <span className="text-[11px] sm:text-xs font-semibold text-white/80 dark:text-white/50">
                            {isClosed 
                              ? (language === "id" ? "Pendaftaran Berakhir" : "Registration Ended")
                              : t("visitor.events.attendance_confirmation")}
                          </span>
                          <Link
                            href={`/rsvp/${ev.slug || ev.id}`}
                            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition-all duration-200 shrink-0 ${
                              isClosed
                                ? "bg-black/30 hover:bg-black/50 text-white border border-white/20"
                                : "bg-yellow-300 hover:bg-yellow-400 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-slate-950 group-hover:scale-105"
                            }`}
                          >
                            <span>
                              {isClosed
                                ? (language === "id" ? "Lihat Detail" : "View Details")
                                : t("visitor.events.open_rsvp")}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
