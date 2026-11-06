import { NextResponse } from 'next/server';
import path from 'path';
import { uploadToR2 } from "@/lib/r2";
import { uploadFormFileToDrive } from "@/lib/googleSheets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL || "https://cdn.webly.biz.id/";

async function getSharp() {
  try {
    const importDynamic = new Function("modulePath", "return import(modulePath)");
    const sharpModule = await importDynamic('sharp');
    let fn = sharpModule?.default || sharpModule;
    if (typeof fn !== 'function' && fn?.default) {
      fn = fn.default;
    }
    if (typeof fn === 'function') {
      return fn;
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(req) {
  try {
    const data = await req.formData();
    const file = data.get('file');
    const driveFolderId = data.get('driveFolderId');

    if (!file) {
      return NextResponse.json({ error: 'Tidak ada file yang diunggah' }, { status: 400 });
    }

    // Limit size to 5MB
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Ukuran file maksimal adalah 5MB' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const folder = data.get('folder') || 'events/rsvps';
    const safeFolder = folder.split('/').map(part => part.replace(/[^a-zA-Z0-9_-]/g, '')).filter(Boolean).join('/');

    const rawBase = file.name ? path.parse(file.name).name : 'doc';
    const cleanBase = rawBase.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '') || 'doc';

    const isImage = file.type?.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '');
    const randomStr = Math.random().toString(36).substring(2, 8);

    let filename;
    let processedBuffer = buffer;
    let contentType = file.type || "application/octet-stream";

    if (isImage) {
      let webpSuccess = false;
      try {
        const sharpFn = await getSharp();
        if (sharpFn && typeof sharpFn === "function") {
          processedBuffer = await sharpFn(buffer)
            .rotate()
            .webp({ quality: 80, effort: 4 })
            .toBuffer();
          filename = `${cleanBase}_${Date.now()}_${randomStr}.webp`;
          contentType = "image/webp";
          webpSuccess = true;
        }
      } catch (sharpErr) {
        console.error("Sharp conversion error:", sharpErr);
      }

      if (!webpSuccess) {
        const ext = path.extname(file.name || '') || '.jpg';
        filename = `${cleanBase}_${Date.now()}_${randomStr}${ext}`;
        processedBuffer = buffer;
      }
    } else {
      const ext = path.extname(file.name || '') || '.pdf';
      filename = `${cleanBase}_${Date.now()}_${randomStr}${ext}`;
    }

    const r2Key = safeFolder ? `${safeFolder}/${filename}` : filename;

    // 1. Upload to Cloudflare R2 CDN
    const key = await uploadToR2(processedBuffer, r2Key, contentType);
    const base = R2_PUBLIC_URL.endsWith("/") ? R2_PUBLIC_URL : R2_PUBLIC_URL + "/";
    let finalUrl = `${base}${key}`;

    // 2. Upload to Google Drive if driveFolderId is provided or fallback to GOOGLE_DRIVE_FOLDER_ID
    let gdriveUrl = null;
    try {
      const targetDriveFolder = driveFolderId || process.env.GOOGLE_DRIVE_FOLDER_ID;
      if (targetDriveFolder && process.env.GOOGLE_CLIENT_ID) {
        const driveRes = await uploadFormFileToDrive({
          file,
          folderId: targetDriveFolder,
          customFileName: filename,
        });
        if (driveRes?.webViewLink) {
          gdriveUrl = driveRes.webViewLink;
          // Prefer Google Drive webViewLink or keep R2 as primary with drive backup
        }
      }
    } catch (driveErr) {
      console.warn("[upload] Google Drive upload warning:", driveErr.message);
    }

    return NextResponse.json({
      success: true,
      url: finalUrl,
      driveUrl: gdriveUrl,
    });
  } catch (error) {
    console.error("Public Event Upload error:", error);
    return NextResponse.json({ error: error.message || "Gagal mengunggah file" }, { status: 500 });
  }
}
