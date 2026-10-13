import { UAParser } from 'ua-parser-js';
import { db } from '@/lib/db';
import { loginLog, user as userTable } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { appendLoginLogToGoogleSheet } from '@/lib/googleLoginAudit';

/**
 * Extract client IP from various HTTP headers or socket
 */
export function extractClientIp(req, nextHeaders) {
  const getHeader = (name) => {
    if (nextHeaders && typeof nextHeaders.get === 'function') {
      const val = nextHeaders.get(name);
      if (val) return val;
    }
    if (req?.headers) {
      if (typeof req.headers.get === 'function') {
        const val = req.headers.get(name);
        if (val) return val;
      }
      const val = req.headers[name.toLowerCase()] || req.headers[name];
      if (val) return val;
    }
    return null;
  };

  // 1. Standard reverse-proxy header
  const xForwardedFor = getHeader('x-forwarded-for');
  if (xForwardedFor) {
    const firstIp = xForwardedFor.split(',')[0].trim();
    if (firstIp) return cleanIp(firstIp);
  }

  // 2. Cloudflare
  const cfConnectingIp = getHeader('cf-connecting-ip');
  if (cfConnectingIp) return cleanIp(cfConnectingIp);

  // 3. Nginx / Real IP
  const xRealIp = getHeader('x-real-ip');
  if (xRealIp) return cleanIp(xRealIp);

  // 4. Socket address
  const socketIp = req?.socket?.remoteAddress;
  if (socketIp) return cleanIp(socketIp);

  return '127.0.0.1';
}

function cleanIp(ip) {
  if (!ip) return '127.0.0.1';
  // Strip IPv6-mapped IPv4 prefix (::ffff:192.168.1.1)
  if (ip.startsWith('::ffff:')) {
    return ip.replace('::ffff:', '');
  }
  return ip.trim();
}

/**
 * Check if IP is localhost or private network
 */
function isPrivateOrLocalIp(ip) {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)) return true;
  return false;
}

/**
 * Lookup IP Geolocation, ISP, and VPN/Proxy detection
 */
async function lookupIpInfo(ip, req, nextHeaders) {
  const getHeader = (name) => {
    if (nextHeaders && typeof nextHeaders.get === 'function') {
      const val = nextHeaders.get(name);
      if (val) return val;
    }
    if (req?.headers) {
      if (typeof req.headers.get === 'function') {
        const val = req.headers.get(name);
        if (val) return val;
      }
      return req.headers[name.toLowerCase()] || req.headers[name];
    }
    return null;
  };

  // If local / development IP
  if (isPrivateOrLocalIp(ip)) {
    return {
      city: 'Localhost',
      region: 'Development',
      country: 'Local Network',
      isp: 'Loopback / Internal Network',
      isVpn: false,
    };
  }

  // Check Cloudflare headers if available in production deployment
  const cfCity = getHeader('cf-ipcity');
  const cfRegion = getHeader('cf-region');
  const cfCountry = getHeader('cf-ipcountry');
  const cfAsOrg = getHeader('cf-as-organization');

  try {
    // Query fast free geolocation API with strict 2-second timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`http://ip-api.com/json/${ip}?fields=status,message,country,regionName,city,isp,org,proxy,hosting`, {
      signal: controller.signal,
      cache: 'force-cache',
      next: { revalidate: 3600 },
    });

    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (data.status === 'success') {
        return {
          city: data.city || cfCity || 'Unknown',
          region: data.regionName || cfRegion || 'Unknown',
          country: data.country || cfCountry || 'Unknown',
          isp: data.isp || cfAsOrg || data.org || 'Unknown',
          isVpn: Boolean(data.proxy || data.hosting),
        };
      }
    }
  } catch (err) {
    // Network / timeout error: silently fallback to header or unknown
  }

  return {
    city: cfCity || 'Unknown',
    region: cfRegion || 'Unknown',
    country: cfCountry || 'Unknown',
    isp: cfAsOrg || 'Unknown',
    isVpn: false,
  };
}

/**
 * Parse User Agent for Device, OS, and Browser
 */
export function parseUserAgent(uaString) {
  if (!uaString) {
    return {
      deviceType: 'desktop',
      deviceVendor: null,
      deviceModel: null,
      os: 'Unknown',
      osVersion: null,
      browser: 'Unknown',
      browserVersion: null,
    };
  }

  const parser = new UAParser(uaString);
  const result = parser.getResult();

  const rawDeviceType = result.device.type; // 'mobile' | 'tablet' | undefined
  const deviceType = rawDeviceType || 'desktop';

  let deviceVendor = result.device.vendor || null;
  const osName = result.os.name || 'Unknown';
  if (!deviceVendor && (osName === 'Mac OS' || osName === 'iOS')) {
    deviceVendor = 'Apple';
  }

  return {
    deviceType,
    deviceVendor,
    deviceModel: result.device.model || null,
    os: osName,
    osVersion: result.os.version || null,
    browser: result.browser.name || 'Unknown',
    browserVersion: result.browser.version || null,
  };
}

/**
 * Record a login event into the database asynchronously.
 * Safe non-blocking execution so it never breaks the user's login experience.
 */
export async function recordLoginAttempt({
  credentials,
  user,
  status, // 'SUCCESS' | 'FAILED'
  failureReason = null,
  req = null,
  nextHeaders = null,
}) {
  try {
    const rawUa = (() => {
      if (nextHeaders && typeof nextHeaders.get === 'function') {
        const val = nextHeaders.get('user-agent');
        if (val) return val;
      }
      if (req?.headers) {
        if (typeof req.headers.get === 'function') {
          const val = req.headers.get('user-agent');
          if (val) return val;
        }
        return req.headers['user-agent'] || '';
      }
      return '';
    })();

    const ipAddress = extractClientIp(req, nextHeaders);
    const ipInfo = await lookupIpInfo(ipAddress, req, nextHeaders);
    const deviceInfo = parseUserAgent(rawUa);

    const isRememberMe = credentials?.rememberMe === true || credentials?.rememberMe === 'true';

    const logEntryData = {
      userId: user?.id ? parseInt(user.id, 10) : null,
      email: credentials?.email || user?.email || 'unknown',
      name: user?.name || null,
      roleName: user?.roleName || null,
      status,
      failureReason,
      ipAddress,
      city: ipInfo.city,
      region: ipInfo.region,
      country: ipInfo.country,
      isp: ipInfo.isp,
      isVpn: ipInfo.isVpn,
      deviceType: deviceInfo.deviceType,
      deviceVendor: deviceInfo.deviceVendor,
      deviceModel: deviceInfo.deviceModel,
      os: deviceInfo.os,
      osVersion: deviceInfo.osVersion,
      browser: deviceInfo.browser,
      browserVersion: deviceInfo.browserVersion,
      userAgent: rawUa || null,
      rememberMe: isRememberMe,
      createdAt: new Date(),
    };

    // Insert to loginLog (PostgreSQL)
    await db.insert(loginLog).values(logEntryData);

    // Non-blocking real-time append to Google Spreadsheet (immutable audit trail)
    appendLoginLogToGoogleSheet(logEntryData).catch((sheetErr) => {
      console.warn('[LoginLogger] Realtime Google Sheet append warning:', sheetErr.message);
    });

    // If login was successful and we have a valid userId, update user.lastLoginAt
    if (status === 'SUCCESS' && user?.id) {
      const uid = parseInt(user.id, 10);
      if (!isNaN(uid)) {
        await db
          .update(userTable)
          .set({ lastLoginAt: new Date() })
          .where(eq(userTable.id, uid))
          .catch((err) => console.error('[LoginLogger] Failed to update lastLoginAt:', err.message));
      }
    }
  } catch (err) {
    console.error('[LoginLogger] Error recording login attempt:', err.message);
  }
}
