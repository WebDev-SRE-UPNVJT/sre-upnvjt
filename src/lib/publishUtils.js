/**
 * Helpers for Scheduled Publishing (PPT Modules & Tasks)
 *
 * Semantics:
 * - PPT Module:
 *   - DRAFT:     isPublished === false
 *   - SCHEDULED: isPublished === true && publishedAt > now
 *   - PUBLISHED: isPublished === true && (!publishedAt || publishedAt <= now)
 *
 * - Task:
 *   - SCHEDULED: publishedAt != null && publishedAt > now
 *   - PUBLISHED: !publishedAt || publishedAt <= now
 */

export function isPptModuleLive(mod, now = new Date()) {
  if (!mod || !mod.isPublished) return false;
  if (!mod.publishedAt) return true;
  const pubDate = mod.publishedAt instanceof Date ? mod.publishedAt : new Date(mod.publishedAt);
  if (isNaN(pubDate.getTime())) return true;
  return pubDate.getTime() <= now.getTime();
}

export function getPptPublishState(mod, now = new Date()) {
  if (!mod || !mod.isPublished) return "DRAFT";
  if (mod.publishedAt) {
    const pubDate = mod.publishedAt instanceof Date ? mod.publishedAt : new Date(mod.publishedAt);
    if (!isNaN(pubDate.getTime()) && pubDate.getTime() > now.getTime()) {
      return "SCHEDULED";
    }
  }
  return "PUBLISHED";
}

export function isTaskLive(tk, now = new Date()) {
  if (!tk) return false;
  if (!tk.publishedAt) return true;
  const pubDate = tk.publishedAt instanceof Date ? tk.publishedAt : new Date(tk.publishedAt);
  if (isNaN(pubDate.getTime())) return true;
  return pubDate.getTime() <= now.getTime();
}

export function getTaskPublishState(tk, now = new Date()) {
  if (!tk) return "PUBLISHED";
  if (tk.publishedAt) {
    const pubDate = tk.publishedAt instanceof Date ? tk.publishedAt : new Date(tk.publishedAt);
    if (!isNaN(pubDate.getTime()) && pubDate.getTime() > now.getTime()) {
      return "SCHEDULED";
    }
  }
  return "PUBLISHED";
}
