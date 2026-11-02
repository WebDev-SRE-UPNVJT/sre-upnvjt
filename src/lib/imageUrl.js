/**
 * Utility to resolve image URLs properly across public and dashboard pages.
 * If the URL points to Cloudflare R2 bucket (r2.dev or cdn.webly.biz.id), 
 * it routes through the internal proxy /api/cdn/[key] so private/R2 images 
 * are fetched seamlessly via S3 credentials.
 */
export function resolveImageUrl(url) {
  if (!url || typeof url !== "string") return "";

  const trimmed = url.trim();
  if (!trimmed) return "";

  // Return early if data URL or blob URL (for local previews)
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return trimmed;
  }

  // If it's a full URL pointing to our internal CDN proxy (e.g. https://sreupnjatim.com/api/cdn/... or http://localhost:3000/api/cdn/...)
  let cleaned = trimmed.replace(/^https?:\/\/[^\/]+\/api\/cdn\//, "/api/cdn/");

  // Strip erroneous relative route prefix if present (e.g. /articles/api/cdn/ or articles/api/cdn/)
  cleaned = cleaned.replace(/^\/?(?:articles|dashboard|member|staff)\/api\/cdn\//, "/api/cdn/");

  // If it already points to internal CDN proxy (handles /api/cdn/... or api/cdn/... or duplicate /api/cdn/api/cdn/...)
  if (/^\/?api\/cdn\//.test(cleaned)) {
    return "/" + cleaned.replace(/^(\/?api\/cdn\/)+/, "api/cdn/");
  }

  // Strip known R2 hostnames / domains to get the object key
  cleaned = cleaned
    .replace(/^https?:\/\/pub-[a-zA-Z0-9]+\.r2\.dev\//, "")
    .replace(/^https?:\/\/cdn\.webly\.biz\.id\//, "")
    .replace(/^https?:\/\/[a-zA-Z0-9]+\.r2\.cloudflarestorage\.com\/[^\/]+\//, "");

  // If it's another absolute external URL (Unsplash, Supabase, Cloudinary, etc.)
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }

  // If it's a local public asset like /images/..., /icons/..., etc.
  if (cleaned.startsWith("/")) {
    if (
      cleaned.startsWith("/images/") ||
      cleaned.startsWith("/icons/") ||
      cleaned.startsWith("/logo") ||
      cleaned.startsWith("/favicon") ||
      cleaned.startsWith("/apple-icon")
    ) {
      return cleaned;
    }
    return `/api/cdn/${cleaned.replace(/^\/+/, "")}`;
  }

  // Default: treat as R2 key and route via /api/cdn/
  return `/api/cdn/${cleaned.replace(/^\/+/, "")}`;
}

export function resolveLogoUrl(url) {
  return resolveImageUrl(url);
}

/**
 * Normalizes all <img> src attributes and dimensions in rich HTML content (e.g. from TinyMCE).
 * - Fixes relative api/cdn/... paths, strips hostnames for R2 images, and routes them via /api/cdn/...
 * - Strips hardcoded inline `height` styles so images are fully responsive and keep their natural aspect ratio.
 */
export function normalizeHtmlImages(html) {
  if (!html || typeof html !== "string") return html || "";
  
  // Helper to strip fixed height from inline style attributes on images
  const stripFixedHeight = (attrs) => {
    if (!attrs) return "";
    return attrs.replace(/style=(["'])([\s\S]*?)\1/gi, (sMatch, sQuote, sContent) => {
      const keptRules = sContent
        .split(";")
        .map((r) => r.trim())
        .filter((r) => {
          if (!r) return false;
          const prop = r.split(":")[0]?.trim().toLowerCase();
          return prop !== "height";
        });
      return keptRules.length > 0 ? `style="${keptRules.join("; ")}"` : "";
    });
  };

  return html.replace(/<img\b([^>]*?)\bsrc\s*=\s*(["'])(.*?)\2([^>]*?)>/gi, (match, before, quote, src, after) => {
    const resolved = resolveImageUrl(src);
    const beforeClean = before ? stripFixedHeight(before).trimEnd() : "";
    const afterClean = after ? stripFixedHeight(after) : "";
    return `<img${beforeClean} src="${resolved}"${afterClean}>`;
  });
}

