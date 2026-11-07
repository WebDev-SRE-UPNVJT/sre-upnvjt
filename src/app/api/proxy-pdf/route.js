import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/authOptions';

const ALLOWED_HOSTS = new Set(['drive.google.com', 'docs.google.com']);

function extractGoogleDriveFileId(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }

    // Pattern 1: /file/d/{fileId}
    const pathMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (pathMatch && pathMatch[1]) return pathMatch[1];

    // Pattern 2: ?id={fileId}
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) return idParam;

    return null;
  } catch {
    return null;
  }
}

function isSafeRedirectHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    ALLOWED_HOSTS.has(host) ||
    host.endsWith('.google.com') ||
    host.endsWith('.googleusercontent.com')
  );
}

export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return new NextResponse('Unauthorized: Silakan login terlebih dahulu.', { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const rawUrl = searchParams.get('url');

    if (!rawUrl) {
      return new NextResponse('Parameter URL wajib diisi.', { status: 400 });
    }

    const fileId = extractGoogleDriveFileId(rawUrl);
    if (!fileId) {
      return new NextResponse('URL tidak valid: Hanya URL Google Drive resmi yang diizinkan.', { status: 400 });
    }

    let targetUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;

    let response = await fetch(targetUrl, {
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    // Handle redirects safely (e.g. Google Drive redirects to drive.usercontent.google.com)
    let redirectCount = 0;
    while ([301, 302, 303, 307, 308].includes(response.status) && redirectCount < 5) {
      redirectCount++;
      const location = response.headers.get('location');
      if (!location) break;

      const redirectUrl = new URL(location, targetUrl);
      if (redirectUrl.protocol !== 'https:' || !isSafeRedirectHost(redirectUrl.hostname)) {
        return new NextResponse('Pengalihan URL tidak aman diblokir.', { status: 403 });
      }

      targetUrl = redirectUrl.toString();
      response = await fetch(targetUrl, {
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });
    }

    if (!response.ok) {
      return new NextResponse(`Gagal mengambil dokumen PDF (${response.status})`, { status: response.status });
    }

    const contentType = response.headers.get('content-type') || 'application/pdf';
    const arrayBuffer = await response.arrayBuffer();

    return new NextResponse(arrayBuffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Error proxying PDF:', error);
    return new NextResponse('Terjadi kesalahan saat memproses PDF.', { status: 500 });
  }
}
