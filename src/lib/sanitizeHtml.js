/**
 * HTML Sanitizer to prevent Stored XSS in article content and rich text fields.
 * Supports both Node.js SSR and Browser DOMParser environments.
 */

const DANGEROUS_TAGS_REGEX = /<\/?(?:script|iframe|object|embed|applet|base|meta|link|form|svg|math)\b[^>]*>/gi;
const SCRIPT_BLOCK_REGEX = /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi;
const IFRAME_BLOCK_REGEX = /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi;
const OBJECT_BLOCK_REGEX = /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi;
const EVENT_HANDLER_REGEX = /\s+on[a-zA-Z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JAVASCRIPT_URL_REGEX = /(?:href|src|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html):[^"]*"|'\s*(?:javascript|vbscript|data:text\/html):[^']*'|[^\s>]*(?:javascript|vbscript):[^\s>]*)/gi;

/**
 * Server-safe regex-based sanitization
 */
function sanitizeServerHtml(html) {
  if (!html || typeof html !== "string") return "";

  let clean = html;
  // Remove entire script/iframe/object blocks including content
  clean = clean.replace(SCRIPT_BLOCK_REGEX, "");
  clean = clean.replace(IFRAME_BLOCK_REGEX, "");
  clean = clean.replace(OBJECT_BLOCK_REGEX, "");

  // Remove dangerous standalone/closing tags
  clean = clean.replace(DANGEROUS_TAGS_REGEX, "");

  // Remove all inline event handlers (onerror, onload, onclick, etc.)
  clean = clean.replace(EVENT_HANDLER_REGEX, "");

  // Remove javascript: and vbscript: URIs in links and sources
  clean = clean.replace(JAVASCRIPT_URL_REGEX, "");

  return clean;
}

/**
 * Browser-native DOMParser sanitization (exact DOM tree cleaning)
 */
function sanitizeClientHtml(html) {
  if (typeof window === "undefined" || !html) {
    return sanitizeServerHtml(html);
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const DANGEROUS_TAGS = [
      "script", "iframe", "object", "embed", "applet", 
      "base", "meta", "link", "form", "svg", "math"
    ];

    DANGEROUS_TAGS.forEach((tag) => {
      const elements = doc.querySelectorAll(tag);
      elements.forEach((el) => el.remove());
    });

    const allElements = doc.querySelectorAll("*");
    allElements.forEach((el) => {
      const attrs = Array.from(el.attributes);
      for (const attr of attrs) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim().toLowerCase();

        // Strip any attribute starting with "on" (e.g. onload, onerror, onclick)
        if (name.startsWith("on")) {
          el.removeAttribute(attr.name);
        }
        // Strip dangerous protocols in links or source attributes
        else if (
          (name === "href" || name === "src" || name === "xlink:href" || name === "action") &&
          (val.startsWith("javascript:") || val.startsWith("vbscript:") || val.startsWith("data:text/html"))
        ) {
          el.removeAttribute(attr.name);
        }
      }
    });

    return doc.body.innerHTML;
  } catch (err) {
    console.warn("Client DOMParser sanitization fallback:", err);
    return sanitizeServerHtml(html);
  }
}

/**
 * Main sanitization entrypoint. Automatically picks browser DOMParser or server fallback.
 */
export function sanitizeHtml(html) {
  if (typeof window !== "undefined") {
    return sanitizeClientHtml(html);
  }
  return sanitizeServerHtml(html);
}

