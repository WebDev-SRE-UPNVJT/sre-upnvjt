"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Trophy, Star, Zap, Flame, Crown, Medal,
  ArrowUp, Shield, Users, Share2, Download, Copy, Check, X, History,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { getUserLevelData } from "@/lib/leveling";
import LevelBadge from "../components/ui/LevelBadge";
import { EmptyState } from "../components/ui/CommonUI";

// ─── Podium config ─────────────────────────────────────────────────────────
const PODIUM_CONFIG = {
  1: {
    order: 1, // center
    height: "h-44 md:h-56",
    avatarSize: "w-20 h-20 md:w-28 md:h-28",
    avatarBorder: "border-amber-400 dark:border-amber-400",
    avatarShadow: "shadow-[0_0_35px_rgba(251,191,36,0.55)]",
    pedestalBg: "from-amber-400/25 via-amber-300/10 to-transparent dark:from-amber-500/20 dark:via-amber-600/5",
    pedestalBorder: "border-amber-400/50 dark:border-amber-500/30",
    rankColor: "text-amber-500 dark:text-amber-400",
    label: "GOLD",
    labelColor: "text-amber-500 dark:text-amber-400",
    glow: "shadow-[0_0_60px_rgba(251,191,36,0.15)]",
    sweepColor: "via-amber-400/20",
  },
  2: {
    order: 0, // left
    height: "h-32 md:h-44",
    avatarSize: "w-16 h-16 md:w-22 md:h-22",
    avatarBorder: "border-slate-300 dark:border-slate-400",
    avatarShadow: "shadow-[0_0_20px_rgba(148,163,184,0.4)]",
    pedestalBg: "from-slate-300/20 via-slate-200/10 to-transparent dark:from-slate-400/15 dark:via-slate-500/5",
    pedestalBorder: "border-slate-300/50 dark:border-slate-400/20",
    rankColor: "text-slate-500 dark:text-slate-300",
    label: "SILVER",
    labelColor: "text-slate-400 dark:text-slate-300",
    glow: "",
    sweepColor: "via-slate-300/15",
  },
  3: {
    order: 2, // right
    height: "h-24 md:h-36",
    avatarSize: "w-14 h-14 md:w-20 md:h-20",
    avatarBorder: "border-orange-400 dark:border-amber-600",
    avatarShadow: "shadow-[0_0_20px_rgba(249,115,22,0.35)]",
    pedestalBg: "from-orange-400/20 via-orange-300/10 to-transparent dark:from-amber-700/15 dark:via-amber-800/5",
    pedestalBorder: "border-orange-400/40 dark:border-amber-700/25",
    rankColor: "text-orange-500 dark:text-amber-600",
    label: "BRONZE",
    labelColor: "text-orange-500 dark:text-amber-600",
    glow: "",
    sweepColor: "via-orange-300/15",
  },
};

// ─── Avatar ─────────────────────────────────────────────────────────────────
function Avatar({ name, url, size = "w-10 h-10", borderCls = "", shadowCls = "", textSize = "text-sm" }) {
  return url ? (
    <img src={url} alt={name} className={`${size} rounded-full object-cover border-4 ${borderCls} ${shadowCls} relative z-10`} />
  ) : (
    <div className={`${size} rounded-full flex items-center justify-center font-black border-4 ${borderCls} ${shadowCls} bg-gradient-to-br from-primary/20 to-emerald-500/10 text-primary relative z-10 ${textSize}`}>
      {name?.charAt(0).toUpperCase()}
    </div>
  );
}

// ─── Canvas Share Card Generator (1080x1920 IG Story 9:16 Editorial Poster) ────
function resolveProjectFonts() {
  if (typeof window === "undefined") {
    return {
      display: "Outfit, Montserrat, sans-serif",
      sans: "Inter, sans-serif",
    };
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
  const rawDisplay =
    rootStyle.getPropertyValue("--font-display").trim() ||
    bodyStyle.getPropertyValue("--font-display").trim();
  const rawSans =
    rootStyle.getPropertyValue("--font-sans").trim() ||
    bodyStyle.fontFamily;
  const h1 = document.querySelector("h1");
  const h1Font = h1 ? getComputedStyle(h1).fontFamily : "";

  return {
    display: h1Font || rawDisplay || "Outfit, Montserrat, sans-serif",
    sans: rawSans || "Inter, sans-serif",
  };
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, 2);
}

function generateShareCardDataUrl({ member, levelData, totalMembers }) {
  if (typeof document === "undefined" || !member || !levelData) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { display, sans } = resolveProjectFonts();
  const W = 1080;
  const H = 1920;
  const PAD = 84;
  const INNER_W = W - PAD * 2;

  // 1. Solid deep forest ground (--color-canvas dark: #07130e)
  ctx.fillStyle = "#07130e";
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural vertical column lines
  ctx.strokeStyle = "rgba(211, 224, 216, 0.045)";
  ctx.lineWidth = 1;
  for (let x = PAD; x <= W - PAD; x += INNER_W / 4) {
    ctx.beginPath();
    ctx.moveTo(x, 220);
    ctx.lineTo(x, H - 180);
    ctx.stroke();
  }

  // 2. Signature SRE Warm Cream Top Band (--color-canvas-warm: #e8ecc4)
  // Positioned so text sits cleanly below Instagram Story top chrome
  ctx.fillStyle = "#e8ecc4";
  ctx.fillRect(0, 0, W, 228);

  ctx.fillStyle = "#131f1c";
  ctx.font = `800 36px ${display}`;
  ctx.textAlign = "left";
  ctx.fillText("SRE UPNVJT", PAD, 166);

  ctx.fillStyle = "#065f46";
  ctx.font = `700 22px ${sans}`;
  ctx.textAlign = "right";
  ctx.fillText("LEADERBOARD STANDINGS", W - PAD, 164);

  // Crisp emerald rule under header band
  ctx.fillStyle = "#10b981";
  ctx.fillRect(0, 228, W, 8);

  // 3. Monumental Asymmetric Rank Block
  const rankAccent =
    member.rank === 1
      ? "#fbbf24"
      : member.rank === 2
      ? "#e2e8f0"
      : member.rank === 3
      ? "#fb923c"
      : "#34d399";

  ctx.textAlign = "left";
  ctx.fillStyle = "#98aea4";
  ctx.font = `600 24px ${sans}`;
  ctx.fillText("CURRENT STANDING", PAD, 352);

  const rankText = `#${member.rank}`;
  ctx.fillStyle = rankAccent;
  let rankFontSize = 310;
  ctx.font = `800 ${rankFontSize}px ${display}`;
  const maxRankW = INNER_W - 280;
  let rankWidth = ctx.measureText(rankText).width;
  while (rankWidth > maxRankW && rankFontSize > 160) {
    rankFontSize -= 10;
    ctx.font = `800 ${rankFontSize}px ${display}`;
    rankWidth = ctx.measureText(rankText).width;
  }
  const rankX = PAD - 8;
  ctx.fillText(rankText, rankX, 645);

  const dividerX = rankX + rankWidth + 30;
  const metaX = dividerX + 28;

  // Vertical hairline beside rank numeral (never overlaps #rank)
  ctx.fillStyle = "#1f332a";
  ctx.fillRect(dividerX, 430, 2, 215);

  ctx.fillStyle = "#e8ecc4";
  ctx.font = `800 38px ${display}`;
  ctx.fillText(`OF ${totalMembers}`, metaX, 578);
  ctx.fillStyle = "#98aea4";
  ctx.font = `500 22px ${sans}`;
  ctx.fillText("ACTIVE MEMBERS", metaX, 622);

  // Hairline divider
  ctx.fillStyle = "#1f332a";
  ctx.fillRect(PAD, 742, INNER_W, 2);

  // 4. Member Name & Division
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 74px ${display}`;
  const nameLines = wrapCanvasText(ctx, member.name || "Member", INNER_W);
  let nameY = 852;
  nameLines.forEach((line) => {
    ctx.fillText(line, PAD, nameY);
    nameY += 88;
  });

  if (member.divisionName) {
    ctx.fillStyle = "#e8ecc4";
    ctx.font = `500 32px ${sans}`;
    ctx.fillText(member.divisionName, PAD, nameY + 14);
  }

  // 5. Level Progress Track (toward 3,000 XP cap)
  const progY = 1130;
  const pct = Math.min(Math.max(levelData.progressPercentage ?? 0, 0), 100);

  ctx.fillStyle = "#98aea4";
  ctx.font = `600 22px ${sans}`;
  ctx.textAlign = "left";
  ctx.fillText(
    levelData.nextTier
      ? `PROGRESS TO LV. ${levelData.nextTier.level} (${levelData.nextTier.name.toUpperCase()})`
      : "MAX LEVEL REACHED (3,000+ XP)",
    PAD,
    progY
  );

  ctx.textAlign = "right";
  ctx.fillStyle = "#34d399";
  ctx.font = `700 24px ${display}`;
  ctx.fillText(`${Math.round(pct)}%`, W - PAD, progY);

  // Flat architectural progress track
  ctx.fillStyle = "#152921";
  ctx.fillRect(PAD, progY + 24, INNER_W, 16);
  ctx.fillStyle = rankAccent;
  ctx.fillRect(PAD, progY + 24, Math.max(16, (INNER_W * pct) / 100), 16);

  // 6. Crisp 2-Column Ledger
  const ledgerY = 1236;
  const ledgerH = 310;
  const gap = 28;
  const colW = (INNER_W - gap) / 2;

  // Left cell: Level
  ctx.fillStyle = "#0b1b14";
  ctx.fillRect(PAD, ledgerY, colW, ledgerH);
  ctx.strokeStyle = "#1f332a";
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD, ledgerY, colW, ledgerH);

  ctx.textAlign = "left";
  ctx.fillStyle = "#98aea4";
  ctx.font = `600 22px ${sans}`;
  ctx.fillText("LEVEL TIER", PAD + 40, ledgerY + 66);

  ctx.fillStyle = "#34d399";
  ctx.font = `800 84px ${display}`;
  ctx.fillText(`Lv. ${levelData.currentLevel}`, PAD + 40, ledgerY + 174);

  ctx.fillStyle = "#ffffff";
  ctx.font = `600 30px ${sans}`;
  ctx.fillText(levelData.levelName, PAD + 40, ledgerY + 244);

  // Right cell: Total XP
  const rightX = PAD + colW + gap;
  ctx.fillStyle = "#0b1b14";
  ctx.fillRect(rightX, ledgerY, colW, ledgerH);
  ctx.strokeStyle = "#1f332a";
  ctx.strokeRect(rightX, ledgerY, colW, ledgerH);

  ctx.fillStyle = "#98aea4";
  ctx.font = `600 22px ${sans}`;
  ctx.fillText("ACCUMULATED XP", rightX + 40, ledgerY + 66);

  ctx.fillStyle = "#e8ecc4";
  ctx.font = `800 84px ${display}`;
  ctx.fillText((member.xp ?? 0).toLocaleString(), rightX + 40, ledgerY + 174);

  ctx.fillStyle = "#98aea4";
  ctx.font = `500 26px ${sans}`;
  ctx.fillText(
    levelData.nextLevelXp ? `${(levelData.xpToNextLevel ?? 0).toLocaleString()} XP to next` : "Top Tier Achieved",
    rightX + 40,
    ledgerY + 244
  );

  // 7. Footer Rule & Metadata (above IG Story bottom reply bar)
  ctx.fillStyle = "#1f332a";
  ctx.fillRect(PAD, H - 230, INNER_W, 2);

  ctx.textAlign = "left";
  ctx.fillStyle = "#e8ecc4";
  ctx.font = `700 24px ${display}`;
  ctx.fillText("sreupnjatim.com", PAD, H - 172);

  ctx.textAlign = "right";
  ctx.fillStyle = "#98aea4";
  ctx.font = `500 22px ${sans}`;
  ctx.fillText("UPN VETERAN JAWA TIMUR", W - PAD, H - 172);

  return canvas.toDataURL("image/png");
}

export default function LeaderboardMemberClient({ initialLeaderboard, currentUserId }) {
  const { t } = useLanguage();
  const prefersReducedMotion = useReducedMotion();
  const leaderboard = initialLeaderboard ?? [];
  const [mounted, setMounted] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareImageUrl, setShareImageUrl] = useState(null);
  const [copiedText, setCopiedText] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // ─── Derived data ────────────────────────────────────────────────────
  const top3                  = [1, 2, 3].map((r) => leaderboard.find((i) => i.rank === r)).filter(Boolean);
  const restList              = leaderboard.filter((i) => i.rank > 3);
  const currentUser           = leaderboard.find((i) => i.id === currentUserId);
  const currentUserLevel      = currentUser ? getUserLevelData(currentUser.xp) : null;
  const isCurrentUserMaxLevel = currentUserLevel ? currentUserLevel.currentLevel >= 5 : false;
  const xpToNextRank          = currentUser && currentUser.rank > 1
    ? (leaderboard.find((i) => i.rank === currentUser.rank - 1)?.xp ?? 0) - currentUser.xp + 1
    : 0;

  const shareCaption = currentUser && currentUserLevel
    ? `Peringkat #${currentUser.rank} dari ${leaderboard.length} anggota di Leaderboard SRE UPNVJT dengan ${(currentUser.xp ?? 0).toLocaleString()} XP (Lv. ${currentUserLevel.currentLevel} ${currentUserLevel.levelName}).`
    : "";

  const handleOpenShare = async () => {
    if (!currentUser || !currentUserLevel) return;
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    const dataUrl = generateShareCardDataUrl({
      member: currentUser,
      levelData: currentUserLevel,
      totalMembers: leaderboard.length,
    });
    setShareImageUrl(dataUrl);
    setCopiedText(false);
    setShareOpen(true);
  };

  const handleDownloadCard = () => {
    if (!shareImageUrl || !currentUser) return;
    const a = document.createElement("a");
    a.href = shareImageUrl;
    a.download = `sre-leaderboard-rank-${currentUser.rank}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyCaption = async () => {
    const text = `${shareCaption}\nhttps://sreupnjatim.com/member/leaderboard`;
    await navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2500);
  };

  const handleNativeShare = async () => {
    if (!navigator.share) {
      await handleCopyCaption();
      return;
    }
    try {
      if (shareImageUrl && navigator.canShare) {
        const blob = await (await fetch(shareImageUrl)).blob();
        const file = new File([blob], `sre-rank-${currentUser?.rank || 1}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "Peringkat Leaderboard SRE UPNVJT",
            text: shareCaption,
            files: [file],
          });
          return;
        }
      }
      await navigator.share({
        title: "Peringkat Leaderboard SRE UPNVJT",
        text: shareCaption,
        url: "https://sreupnjatim.com/member/leaderboard",
      });
    } catch {
      // user cancelled share dialog
    }
  };

  useEffect(() => {
    if (!shareOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setShareOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shareOpen]);

  // ─── RENDER ──────────────────────────────────────────────────────────
  return (
    <div className="w-full relative pb-36 sm:pb-44 select-none space-y-10">

      {/* ── Ambient glows ──────────────────────────────────────────── */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[400px] bg-primary/10 dark:bg-primary/8 rounded-[100%] blur-[120px] pointer-events-none -z-10" />
      <div className="absolute top-20 right-0 w-80 h-80 bg-amber-500/8 dark:bg-amber-500/5 rounded-full blur-[100px] pointer-events-none -z-10" />

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6"
      >
        <div>
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[10px] font-black text-amber-600 dark:text-amber-400 tracking-widest uppercase">
            <Trophy className="w-3 h-3" /> {t("leaderboard.badge_hof") || "Hall of Fame"}
          </span>
          <h1 className="text-4xl md:text-5xl font-display font-black tracking-tighter text-slate-900 dark:text-white mt-4 flex items-center gap-3 leading-none">
            <Trophy className="w-9 h-9 text-amber-500 dark:text-amber-400 animate-[bounce_2s_ease-in-out_infinite]" />
            {t("leaderboard.title")}
          </h1>
          <p className="text-slate-500 dark:text-white/45 max-w-xl text-sm mt-2.5 leading-relaxed font-medium">
            {t("leaderboard.subtitle")}
          </p>
        </div>

        {currentUser && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/member/profil#riwayat-xp"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-white/85 font-bold text-xs tracking-wide transition-colors"
            >
              <History className="w-4 h-4 text-emerald-500" />
              <span>Riwayat XP</span>
            </Link>
            <button
              type="button"
              onClick={handleOpenShare}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs tracking-wide transition-colors shadow-sm cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Bagikan Peringkat (#{currentUser.rank})</span>
            </button>
          </div>
        )}

      </motion.div>

      {/* Podium Top 3 */}
      {top3.length > 0 && (
        <div className="relative">
          {/* Stage glow */}
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[500px] h-32 bg-gradient-to-t from-primary/12 dark:from-primary/8 to-transparent blur-2xl pointer-events-none" />

          {/* Floating particles */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
            {["bottom-20 left-[28%]", "bottom-36 right-[32%]", "bottom-28 left-[48%]"].map((pos, i) => (
              <div
                key={i}
                className={`absolute ${pos} w-1.5 h-1.5 rounded-full animate-ping`}
                style={{
                  background: ["#f59e0b","#10b981","#60a5fa"][i],
                  animationDuration: `${2.5 + i}s`,
                  animationDelay: `${i * 0.4}s`,
                }}
              />
            ))}
          </div>

          {/* Podium stage — sorted visually: rank2 left, rank1 center, rank3 right */}
          <div className="flex justify-center items-end gap-4 md:gap-8 pt-20 px-4">
            {[2, 1, 3].map((rankNum) => {
              const item = top3.find((p) => p.rank === rankNum);
              if (!item) return null;
              const cfg = PODIUM_CONFIG[rankNum];
              const isGold = rankNum === 1;
              const isMe   = item.id === currentUserId;

              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 40, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: 0.7,
                    delay: rankNum === 1 ? 0.1 : rankNum === 2 ? 0.25 : 0.4,
                    type: "spring",
                    stiffness: 90,
                  }}
                  className={`flex flex-col items-center w-24 md:w-40 group hover:-translate-y-3 transition-transform duration-500 cursor-default`}
                >
                  {/* Crown for #1 */}
                  {isGold && (
                    <motion.div
                      animate={{ y: [0, -8, 0] }}
                      transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
                      className="mb-2 drop-shadow-[0_0_18px_rgba(251,191,36,0.8)]"
                    >
                      <Crown className="w-10 h-10 md:w-14 md:h-14 text-amber-400 fill-amber-400" />
                    </motion.div>
                  )}

                  {/* Avatar */}
                  <div className="relative mb-4">
                    {isGold && (
                      <>
                        <div className="absolute -inset-3 rounded-full border border-dashed border-amber-400/40 animate-[spin_10s_linear_infinite]" />
                        <div className="absolute -inset-5 rounded-full border border-dashed border-amber-300/20 animate-[spin_15s_linear_infinite_reverse]" />
                      </>
                    )}
                    <Avatar
                      name={item.name}
                      url={item.profilePictureUrl}
                      size={cfg.avatarSize}
                      borderCls={cfg.avatarBorder}
                      shadowCls={cfg.avatarShadow}
                      textSize={isGold ? "text-2xl" : "text-xl"}
                    />
                    {/* Rank badge */}
                    <div className={`absolute -bottom-2 -right-2 z-20 w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black border-2 border-white dark:border-[#07130e] shadow-lg
                      ${isGold ? "bg-amber-400 text-amber-900" : rankNum === 2 ? "bg-slate-400 text-slate-900" : "bg-orange-500 text-white"}`}>
                      #{rankNum}
                    </div>
                    {/* "You" indicator */}
                    {isMe && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-primary text-white text-[8px] font-black rounded-full whitespace-nowrap z-30">
                        {t("leaderboard.you") || "Kamu"}
                      </div>
                    )}
                  </div>

                  {/* Name */}
                  <p className="text-xs md:text-sm font-black text-slate-800 dark:text-white text-center truncate w-full mb-1">
                    {item.name}
                  </p>
                  <LevelBadge xp={item.xp} size="sm" showLabel={false} animated={isGold} className="mb-3" />

                  {/* Pedestal */}
                  <div className={`w-full ${cfg.height} bg-gradient-to-b ${cfg.pedestalBg} border ${cfg.pedestalBorder} border-b-0 rounded-t-xl flex flex-col justify-end items-center p-3 relative overflow-hidden ${cfg.glow} group-hover:brightness-110 transition-all duration-500`}>
                    {/* Sweep light */}
                    <div className={`absolute top-0 left-[-120%] w-[50%] h-full bg-gradient-to-r from-transparent ${cfg.sweepColor} to-transparent skew-x-[25deg] ${isGold ? "animate-[sweep_2.5s_ease-in-out_infinite]" : "animate-[sweep_4s_ease-in-out_infinite]"}`} />

                    {/* Grid pattern */}
                    <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-5" />

                    <div className="relative z-10 text-center">
                      <div className={`text-xl md:text-2xl font-black font-mono flex items-center justify-center gap-1 ${cfg.rankColor}`}>
                        <Zap className="w-4 h-4 fill-current animate-pulse" />
                        {(item.xp ?? 0).toLocaleString()}
                      </div>
                      <div className={`text-[9px] font-black uppercase tracking-widest mt-1.5 flex items-center justify-center gap-1 ${cfg.labelColor}`}>
                        {isGold && <Trophy className="w-3 h-3 text-amber-400 fill-amber-400 inline" />}
                        {cfg.label}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rank List */}
      <div className="bg-white dark:bg-[#08120e] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden shadow-sm dark:shadow-none">

        {/* Table header */}
        <div className="grid grid-cols-[45px_1fr_100px] md:grid-cols-[60px_1fr_auto_160px] gap-2 md:gap-4 px-4 md:px-6 py-3.5 md:py-4 border-b border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-white/[0.015]">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/30">
            {t("leaderboard.table_rank") || "Rank"}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/30">
            {t("leaderboard.table_member") || "Member"}
          </span>
          <span className="hidden md:inline text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/30">
            {t("leaderboard.table_level") || "Level"}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/30 text-right md:text-left">
            {t("leaderboard.table_xp") || "XP Progress"}
          </span>
        </div>

        {/* Rows */}
        <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
          {leaderboard.length === 0 ? (
            <EmptyState
              icon={Users}
              title={t("leaderboard.empty_title") || "Belum ada data leaderboard"}
              description={t("leaderboard.empty_desc") || "Data akan muncul setelah ada member dengan XP."}
              className="py-16"
            />
          ) : leaderboard.map((item, i) => {
            const isMe        = item.id === currentUserId;
            const levelData   = getUserLevelData(item.xp);
            const isMaxLevel  = levelData.currentLevel >= 5;
            const barPct      = isMaxLevel ? 100 : Math.max(3, levelData.progressPercentage);
            const isTop3      = item.rank <= 3;

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(i * 0.04, 0.8), duration: 0.35 }}
                className={[
                  "grid grid-cols-[45px_1fr_100px] md:grid-cols-[60px_1fr_auto_160px] gap-2 md:gap-4 items-center px-4 md:px-6 py-3.5 md:py-4 transition-all duration-300",
                  "hover:bg-slate-50 dark:hover:bg-white/[0.025]",
                  isMe
                    ? "bg-emerald-500/8 dark:bg-primary/8 border-l-2 border-primary"
                    : "",
                ].join(" ")}
              >
                {/* Rank */}
                <div className="flex items-center gap-1">
                  {isTop3 ? (
                    <div className="flex items-center gap-1">
                      <Medal className={`w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0 ${item.rank === 1 ? "text-amber-500" : item.rank === 2 ? "text-slate-400" : "text-orange-500"} fill-current`} />
                      <span className={`text-xs sm:text-sm font-black ${item.rank === 1 ? "text-amber-500 dark:text-amber-400" : item.rank === 2 ? "text-slate-400 dark:text-slate-300" : "text-orange-500 dark:text-amber-600"}`}>
                        #{item.rank}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs sm:text-sm font-black text-slate-400 dark:text-white/30">#{item.rank}</span>
                  )}
                  {isMe && <Flame className="w-3 h-3 text-primary animate-pulse shrink-0 hidden sm:inline" />}
                </div>

                {/* Member */}
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <div className="relative flex-shrink-0">
                    <Avatar
                      name={item.name}
                      url={item.profilePictureUrl}
                      size="w-8 h-8 sm:w-9 sm:h-9"
                      borderCls={isMe ? "border-primary/40" : "border-slate-200 dark:border-white/10"}
                      textSize="text-xs sm:text-sm"
                    />
                    {isMe && <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-primary border-2 border-white dark:border-[#08120e]" />}
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xs sm:text-sm font-black truncate ${isMe ? "text-primary" : "text-slate-800 dark:text-white"}`}>
                      {item.name} {isMe && <span className="text-[9px] bg-primary/15 text-primary px-1.5 py-0.5 rounded-full ml-1 font-bold">{t("leaderboard.you") || "Kamu"}</span>}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <p className="text-[10px] text-slate-400 dark:text-white/30 truncate">{item.divisionName ?? item.npm ?? "Member"}</p>
                      {/* Level badge icon for mobile */}
                      <span className="md:hidden shrink-0">
                        <LevelBadge xp={item.xp} size="xs" showLabel={false} />
                      </span>
                    </div>
                  </div>
                </div>

                {/* Level Badge (Desktop Only) */}
                <div className="hidden md:block">
                  <LevelBadge xp={item.xp} size="sm" showLabel animated={false} />
                </div>

                {/* XP Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="flex items-center gap-1 text-[10px] font-black text-slate-600 dark:text-white/60 font-mono">
                      <Zap className="w-3 h-3 text-amber-500 fill-amber-500/70" />
                      {(item.xp ?? 0).toLocaleString()} XP
                    </span>
                    <span className="text-[9px] font-bold text-slate-400 dark:text-white/40">
                      {isMaxLevel ? "MAX" : `${Math.round(levelData.progressPercentage)}%`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                    <motion.div
                      className={`h-full rounded-full ${isMe ? "bg-gradient-to-r from-primary to-emerald-400" : "bg-gradient-to-r from-slate-300 to-slate-400 dark:from-white/20 dark:to-white/10"}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${barPct}%` }}
                      transition={{ duration: 0.8, delay: Math.min(i * 0.04 + 0.2, 1), ease: [0.34, 1.56, 0.64, 1] }}
                    />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Floating My Rank Widget (Portal to document.body for fixed screen position) */}
      {mounted && typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {currentUser && (
            <motion.div
              initial={{ opacity: 0, y: 60, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 60, scale: 0.92 }}
              transition={{ type: "spring", bounce: 0.45, delay: 0.4 }}
              className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 w-[92%] max-w-2xl z-[9999] pointer-events-none"
            >
              <div className="relative group pointer-events-auto">
                <div className="relative bg-white/95 dark:bg-[#07130e]/95 backdrop-blur-xl border border-slate-200 dark:border-white/10 px-4 sm:px-6 py-3.5 sm:py-4 rounded-xl shadow-xl flex items-center justify-between gap-3 sm:gap-4 hover:scale-[1.01] transition-transform duration-200">

                  {/* Left: avatar + info */}
                  <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                    <div className="relative shrink-0">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-gradient-to-br from-primary/20 to-emerald-500/10 border border-primary/30 flex items-center justify-center">
                        <Flame className="w-5 h-5 text-primary fill-primary/20" />
                      </div>
                      <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-400 text-amber-900 border border-white dark:border-[#07130e] flex items-center justify-center font-black text-[8px] sm:text-[9px] shadow-sm">
                        #{currentUser.rank}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[8px] sm:text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-white/40">{t("leaderboard.my_position") || "Posisiku"}</p>
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate max-w-[120px] sm:max-w-[200px]">{currentUser.name}</p>
                      <LevelBadge xp={currentUser.xp} size="sm" className="mt-0.5 sm:mt-1" />
                    </div>
                  </div>

                  {/* Right: XP to next level / standard tier */}
                  {!isCurrentUserMaxLevel && currentUserLevel ? (
                    <div className="flex flex-col items-end gap-1 sm:gap-1.5 shrink-0 min-w-[140px] sm:min-w-[200px] max-w-[180px] sm:max-w-[250px]">
                      <div className="flex items-center gap-1 text-[9px] sm:text-[10px] font-black text-amber-600 dark:text-amber-400 text-right leading-tight">
                        <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 fill-current" />
                        <span>
                          {t("leaderboard.need_xp_to_level", {
                            count: (currentUserLevel.xpToNextLevel ?? 0).toLocaleString(),
                            target: currentUserLevel.nextTier?.name || `Lv.${currentUserLevel.currentLevel + 1}`,
                          }) || `Butuh ${(currentUserLevel.xpToNextLevel ?? 0).toLocaleString()} XP ke ${currentUserLevel.nextTier?.name || "Next Level"}`}
                        </span>
                      </div>
                      <div className="w-full flex items-center justify-between text-[8px] sm:text-[9px] font-mono font-bold text-slate-400 dark:text-white/40">
                        <span>{(currentUserLevel.totalXp ?? 0).toLocaleString()} / {(currentUserLevel.nextLevelXp ?? 0).toLocaleString()} XP</span>
                        <span>{Math.round(currentUserLevel.progressPercentage ?? 0)}%</span>
                      </div>
                      <div className="w-full h-1.5 sm:h-2 bg-slate-100 dark:bg-white/8 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full bg-gradient-to-r from-primary via-emerald-400 to-teal-400 rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(4, currentUserLevel.progressPercentage ?? 0)}%` }}
                          transition={{ duration: 1, delay: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 shrink-0">
                      <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 fill-amber-500/50 animate-bounce" />
                      <span className="text-[11px] sm:text-xs font-black text-amber-600 dark:text-amber-400">
                        {t("leaderboard.max_level_reached") || "Level Maksimal!"}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleOpenShare}
                    aria-label="Bagikan peringkat saya"
                    title="Bagikan Peringkat"
                    className="p-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25 transition-colors cursor-pointer shrink-0"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Share Rank Modal */}
      {mounted && createPortal(
        <AnimatePresence>
          {shareOpen && currentUser && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Bagikan peringkat leaderboard"
              className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            >
              <motion.div
                key="share-rank-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
                onClick={() => setShareOpen(false)}
                className="absolute inset-0 bg-[#07130e]/75"
              />
              <motion.div
                key="share-rank-panel"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-full max-w-2xl bg-white dark:bg-[#07130e] border border-[#d3e0d8] dark:border-[#1f332a] rounded-[18px] overflow-hidden grid grid-cols-1 sm:grid-cols-[240px_1fr] max-h-[90dvh]"
              >
                {/* Left: Poster Preview Stage */}
                <div className="bg-[#f3f8f5] dark:bg-[#050e0a] border-b sm:border-b-0 sm:border-r border-[#d3e0d8] dark:border-[#1f332a] p-5 flex items-center justify-center">
                  {shareImageUrl && (
                    <div className="w-[165px] sm:w-[195px] aspect-[9/16] rounded-[11px] overflow-hidden border border-[#d3e0d8] dark:border-[#4e7a66] bg-[#07130e]">
                      <img
                        src={shareImageUrl}
                        alt={`Kartu peringkat #${currentUser.rank}`}
                        width={195}
                        height={347}
                        className="w-full h-full object-cover block"
                      />
                    </div>
                  )}
                </div>

                {/* Right: Details & Actions */}
                <div className="p-5 sm:p-6 flex flex-col justify-between gap-5 overflow-y-auto">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-[#131f1c] dark:text-white leading-snug">
                          Bagikan Peringkat
                        </h2>
                        <p className="text-xs text-[#4e635b] dark:text-[#98aea4] mt-0.5">
                          Format Story 9:16 (1080×1920) siap unggah ke Instagram & WhatsApp.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShareOpen(false)}
                        aria-label="Tutup dialog"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[11px] bg-[#f3f8f5] dark:bg-[#0f241b] border border-[#d3e0d8] dark:border-[#4e7a66] text-[#131f1c] dark:text-white hover:bg-[#e6f0eb] dark:hover:bg-[#152921] cursor-pointer shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857] dark:focus-visible:outline-[#34d399]"
                      >
                        <X aria-hidden="true" className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Caption Preview */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#4e635b] dark:text-[#98aea4] block">
                        Teks Bagikan
                      </span>
                      <div className="p-3.5 rounded-[11px] bg-[#f7fbf8] dark:bg-[#0b1b14] border border-[#d3e0d8] dark:border-[#1f332a] text-xs text-[#131f1c] dark:text-white/90 leading-relaxed select-text">
                        {shareCaption}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="space-y-2.5 pt-2 border-t border-[#e6f0eb] dark:border-[#1f332a]">
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-[11px] bg-[#047857] hover:bg-[#065f46] dark:bg-[#34d399] dark:hover:bg-[#10b981] text-white dark:text-[#07130e] text-xs font-bold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857] dark:focus-visible:outline-[#34d399]"
                    >
                      <Share2 aria-hidden="true" className="w-4 h-4 shrink-0" />
                      <span>Bagikan Poster & Teks</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleDownloadCard}
                        className="min-h-[44px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[11px] bg-white dark:bg-[#0f241b] border border-[#d3e0d8] dark:border-[#4e7a66] hover:bg-[#f3f8f5] dark:hover:bg-[#152921] text-[#131f1c] dark:text-white text-xs font-bold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857] dark:focus-visible:outline-[#34d399]"
                      >
                        <Download aria-hidden="true" className="w-4 h-4 shrink-0" />
                        <span>Simpan PNG</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyCaption}
                        className="min-h-[44px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[11px] bg-white dark:bg-[#0f241b] border border-[#d3e0d8] dark:border-[#4e7a66] hover:bg-[#f3f8f5] dark:hover:bg-[#152921] text-[#131f1c] dark:text-white text-xs font-bold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857] dark:focus-visible:outline-[#34d399]"
                      >
                        {copiedText ? (
                          <Check aria-hidden="true" className="w-4 h-4 text-[#047857] dark:text-[#34d399] shrink-0" />
                        ) : (
                          <Copy aria-hidden="true" className="w-4 h-4 shrink-0" />
                        )}
                        <span>{copiedText ? "Tersalin" : "Salin Teks"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Keyframe untuk sweep light di podium */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes sweep {
          0%   { left: -120%; }
          100% { left: 220%; }
        }
      ` }} />
    </div>
  );
}
