import { google } from "googleapis";
import { getGoogleOAuth2Client } from "./googleSheets.js";
import { db } from "./db.js";
import { systemSetting, loginLog } from "../db/schema.js";
import { eq, and, gte, lte, sql } from "drizzle-orm";

const MASTER_SHEET_KEY = "LOGIN_LOGS_SPREADSHEET_ID";
const MONTHLY_FOLDER_KEY = "LOGIN_LOGS_MONTHLY_FOLDER_ID";

/**
 * Header columns for Login Audit Google Sheets
 */
export const AUDIT_SHEET_HEADERS = [
  "Timestamp (WIB)",
  "Status",
  "Alasan Gagal",
  "Email Akun",
  "Nama Pengguna",
  "Role / Hak Akses",
  "Alamat IP",
  "Kota",
  "Provinsi / Wilayah",
  "Negara",
  "ISP / Provider",
  "VPN / Proxy",
  "Tipe Perangkat",
  "Vendor / Model",
  "Sistem Operasi (OS)",
  "Browser",
  "Remember Me",
  "User ID",
  "Raw User-Agent",
];

/**
 * Retrieve or create the Realtime Master Login Audit Spreadsheet
 */
export async function getOrCreateLoginAuditSpreadsheet() {
  try {
    const auth = getGoogleOAuth2Client();
    const sheets = google.sheets({ version: "v4", auth });
    const drive = google.drive({ version: "v3", auth });

    // 1. Check if ID is stored in systemSetting
    let spreadsheetId = process.env.LOGIN_LOGS_SPREADSHEET_ID;

    if (!spreadsheetId) {
      const setting = await db.query.systemSetting.findFirst({
        where: eq(systemSetting.keyName, MASTER_SHEET_KEY),
      }).catch(() => null);

      if (setting?.valueData) {
        spreadsheetId = setting.valueData;
      }
    }

    // 2. If spreadsheetId exists, verify that it is still accessible
    if (spreadsheetId) {
      try {
        const check = await sheets.spreadsheets.get({ spreadsheetId });
        if (check.data?.spreadsheetId) {
          const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
          return { spreadsheetId, spreadsheetUrl };
        }
      } catch (err) {
        console.warn("[GoogleAudit] Existing spreadsheet not found or inaccessible, creating a new one:", err.message);
        spreadsheetId = null;
      }
    }

    // 3. Create a new Master Spreadsheet
    const title = "SRE UPNVJT - Realtime Audit & Riwayat Login (Master)";
    const createRes = await sheets.spreadsheets.create({
      requestBody: {
        properties: {
          title,
        },
        sheets: [
          {
            properties: {
              title: "Log Aktivitas Realtime",
              gridProperties: {
                frozenRowCount: 1,
              },
            },
          },
        ],
      },
    });

    spreadsheetId = createRes.data.spreadsheetId;
    const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
    const targetSheetId = createRes.data?.sheets?.[0]?.properties?.sheetId ?? 0;

    // 4. Write Header row
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "'Log Aktivitas Realtime'!A1",
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: [AUDIT_SHEET_HEADERS],
      },
    });

    // 5. Format Header (SRE Emerald theme: #047857 background, white bold text)
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              repeatCell: {
                range: {
                  sheetId: targetSheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: AUDIT_SHEET_HEADERS.length,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: {
                      red: 0.02,
                      green: 0.47,
                      blue: 0.34,
                    },
                    textFormat: {
                      bold: true,
                      foregroundColor: { red: 1, green: 1, blue: 1 },
                      fontSize: 10,
                    },
                    horizontalAlignment: "CENTER",
                  },
                },
                fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)",
              },
            },
            {
              autoResizeDimensions: {
                dimensions: {
                  sheetId: targetSheetId,
                  dimension: "COLUMNS",
                  startIndex: 0,
                  endIndex: AUDIT_SHEET_HEADERS.length,
                },
              },
            },
          ],
        },
      });
    } catch (fmtErr) {
      console.warn("[GoogleAudit] Header format warning:", fmtErr.message);
    }

    // 6. Move file to parent Google Drive folder if configured
    const parentFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
    if (parentFolderId) {
      try {
        const file = await drive.files.get({
          fileId: spreadsheetId,
          fields: "parents",
          supportsAllDrives: true,
        });

        const previousParents = (file.data.parents || []).join(",");
        await drive.files.update({
          fileId: spreadsheetId,
          addParents: parentFolderId,
          removeParents: previousParents,
          fields: "id, parents",
          supportsAllDrives: true,
        });
      } catch (moveErr) {
        console.warn("[GoogleAudit] Move to drive folder warning:", moveErr.message);
      }
    }

    // 7. Make accessible to anyone with link (viewer)
    try {
      await drive.permissions.create({
        fileId: spreadsheetId,
        requestBody: {
          role: "reader",
          type: "anyone",
        },
        supportsAllDrives: true,
      });
    } catch (permErr) {
      console.warn("[GoogleAudit] Set permissions warning:", permErr.message);
    }

    // 8. Persist to systemSetting table
    try {
      const existing = await db.query.systemSetting.findFirst({
        where: eq(systemSetting.keyName, MASTER_SHEET_KEY),
      });

      if (existing) {
        await db.update(systemSetting)
          .set({ valueData: spreadsheetId, updatedAt: new Date() })
          .where(eq(systemSetting.keyName, MASTER_SHEET_KEY));
      } else {
        await db.insert(systemSetting).values({
          keyName: MASTER_SHEET_KEY,
          valueData: spreadsheetId,
        });
      }
    } catch (dbErr) {
      console.warn("[GoogleAudit] Persist systemSetting warning:", dbErr.message);
    }

    return { spreadsheetId, spreadsheetUrl };
  } catch (error) {
    console.error("[GoogleAudit] Error getting/creating master audit spreadsheet:", error);
    throw error;
  }
}

/**
 * Append a single login attempt to the Google Spreadsheet in real-time
 * Independent append-only trail (immune to database row deletions)
 */
export async function appendLoginLogToGoogleSheet(logData) {
  try {
    const { spreadsheetId } = await getOrCreateLoginAuditSpreadsheet();
    if (!spreadsheetId) return null;

    const auth = getGoogleOAuth2Client();
    const sheets = google.sheets({ version: "v4", auth });

    const formattedTimestamp = new Date(logData.createdAt || Date.now()).toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "medium",
      timeStyle: "medium",
    }) + " WIB";

    const vendorModel = `${logData.deviceVendor || ""} ${logData.deviceModel || ""}`.trim() || "-";
    const osFull = `${logData.os || "Unknown"} ${logData.osVersion || ""}`.trim();
    const browserFull = `${logData.browser || "Unknown"} ${logData.browserVersion || ""}`.trim();

    const rowValues = [
      formattedTimestamp,
      logData.status || "UNKNOWN",
      logData.failureReason || "-",
      logData.email || "-",
      logData.name || "Anonim / Unregistered",
      logData.roleName || "-",
      logData.ipAddress || "127.0.0.1",
      logData.city || "Localhost",
      logData.region || "-",
      logData.country || "-",
      logData.isp || "-",
      logData.isVpn ? "YA (VPN/Proxy)" : "TIDAK",
      (logData.deviceType || "desktop").toUpperCase(),
      vendorModel,
      osFull,
      browserFull,
      logData.rememberMe ? "Aktif" : "Non-aktif",
      logData.userId ? String(logData.userId) : "-",
      logData.userAgent || "-",
    ];

    const appendRes = await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "'Log Aktivitas Realtime'!A1",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [rowValues],
      },
    });

    return appendRes.data;
  } catch (error) {
    console.warn("[GoogleAudit] Realtime append to sheet warning:", error.message);
    return null;
  }
}

/**
 * Retrieve or create dedicated Monthly Audit Archive Folder in Google Drive
 */
export async function getOrCreateMonthlyAuditFolder() {
  try {
    const auth = getGoogleOAuth2Client();
    const drive = google.drive({ version: "v3", auth });

    let folderId = process.env.LOGIN_LOGS_MONTHLY_FOLDER_ID;

    if (!folderId) {
      const setting = await db.query.systemSetting.findFirst({
        where: eq(systemSetting.keyName, MONTHLY_FOLDER_KEY),
      }).catch(() => null);

      if (setting?.valueData) {
        folderId = setting.valueData;
      }
    }

    if (folderId) {
      try {
        const check = await drive.files.get({
          fileId: folderId,
          fields: "id, name, mimeType, trashed, webViewLink",
          supportsAllDrives: true,
        });
        if (check.data?.id && !check.data.trashed) {
          const folderUrl = check.data.webViewLink || `https://drive.google.com/drive/folders/${folderId}`;
          return { folderId, folderUrl };
        }
      } catch (err) {
        folderId = null;
      }
    }

    // Create new folder inside GOOGLE_DRIVE_FOLDER_ID
    const parentFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
    const folderMetadata = {
      name: "📁 Laporan Audit Login Bulanan (Arsip Resmi)",
      mimeType: "application/vnd.google-apps.folder",
      ...(parentFolderId ? { parents: [parentFolderId] } : {}),
    };

    const createdFolder = await drive.files.create({
      requestBody: folderMetadata,
      fields: "id, webViewLink",
      supportsAllDrives: true,
    });

    folderId = createdFolder.data.id;
    const folderUrl = createdFolder.data.webViewLink || `https://drive.google.com/drive/folders/${folderId}`;

    // Share link viewer permission
    try {
      await drive.permissions.create({
        fileId: folderId,
        requestBody: { role: "reader", type: "anyone" },
        supportsAllDrives: true,
      });
    } catch (pErr) {
      // ignore
    }

    // Persist folderId
    try {
      const existing = await db.query.systemSetting.findFirst({
        where: eq(systemSetting.keyName, MONTHLY_FOLDER_KEY),
      });

      if (existing) {
        await db.update(systemSetting)
          .set({ valueData: folderId, updatedAt: new Date() })
          .where(eq(systemSetting.keyName, MONTHLY_FOLDER_KEY));
      } else {
        await db.insert(systemSetting).values({
          keyName: MONTHLY_FOLDER_KEY,
          valueData: folderId,
        });
      }
    } catch (e) {
      // ignore
    }

    return { folderId, folderUrl };
  } catch (error) {
    console.error("[GoogleAudit] Error getting/creating monthly audit folder:", error);
    throw error;
  }
}

/**
 * Generate Monthly Login Audit Report Spreadsheet
 * Creates a structured Google Spreadsheet in the designated Google Drive Folder
 * Tab 1: Ringkasan Eksekutif & Forensik
 * Tab 2: Seluruh Log Aktivitas Bulan Tersebut
 */
export async function generateMonthlyLoginAuditReport({ targetMonth, targetYear, triggeredBy = "System Automated" }) {
  try {
    const auth = getGoogleOAuth2Client();
    const sheets = google.sheets({ version: "v4", auth });
    const drive = google.drive({ version: "v3", auth });

    // Determine target month & year (default: previous month or current month)
    const now = new Date();
    const year = targetYear || (targetMonth === undefined ? (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()) : now.getFullYear());
    const month = targetMonth !== undefined ? targetMonth : (now.getMonth() === 0 ? 12 : now.getMonth()); // 1 to 12

    const monthNames = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    const monthName = monthNames[month - 1];
    const periodLabel = `${monthName} ${year}`;

    // Calculate start & end date for the target month in UTC/WIB
    const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    // 1. Fetch all logs for this month from DB
    const monthLogs = await db
      .select()
      .from(loginLog)
      .where(and(
        gte(loginLog.createdAt, startDate),
        lte(loginLog.createdAt, endDate)
      ))
      .orderBy(sql`${loginLog.createdAt} DESC`);

    // Calculate metrics
    const totalCount = monthLogs.length;
    const successCount = monthLogs.filter(l => l.status === "SUCCESS").length;
    const failedCount = monthLogs.filter(l => l.status === "FAILED").length;
    const vpnCount = monthLogs.filter(l => l.isVpn).length;
    const successRate = totalCount > 0 ? `${Math.round((successCount / totalCount) * 100)}%` : "100%";

    // Failed targets summary (brute-force)
    const failedEmailMap = {};
    monthLogs.filter(l => l.status === "FAILED").forEach(l => {
      failedEmailMap[l.email] = (failedEmailMap[l.email] || 0) + 1;
    });
    const topFailedTargets = Object.entries(failedEmailMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    // Device distribution
    const deviceMap = {};
    monthLogs.forEach(l => {
      const d = (l.deviceType || "desktop").toLowerCase();
      deviceMap[d] = (deviceMap[d] || 0) + 1;
    });

    // 2. Ensure Monthly Archive Folder exists
    const { folderId, folderUrl } = await getOrCreateMonthlyAuditFolder();

    // 3. Create Monthly Spreadsheet
    const title = `Laporan Audit Login - ${periodLabel}`;
    const createRes = await sheets.spreadsheets.create({
      requestBody: {
        properties: { title },
        sheets: [
          {
            properties: {
              title: "Ringkasan & Forensik",
              gridProperties: { frozenRowCount: 4 },
            },
          },
          {
            properties: {
              title: "Seluruh Log Aktivitas",
              gridProperties: { frozenRowCount: 1 },
            },
          },
        ],
      },
    });

    const spreadsheetId = createRes.data.spreadsheetId;
    const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
    const summarySheetId = createRes.data.sheets[0].properties.sheetId;
    const logSheetId = createRes.data.sheets[1].properties.sheetId;

    const exportTimeWIB = new Date().toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "full",
      timeStyle: "medium",
    }) + " WIB";

    // 4. Fill Tab 1: Ringkasan & Forensik
    const summaryRows = [
      ["SRE UPN VETERAN JAWA TIMUR - LAPORAN BULANAN AUDIT LOGIN"],
      [`PERIODE: ${periodLabel.toUpperCase()} | WAKTU ARSIP: ${exportTimeWIB}`],
      [`Dibuat Otomatis Oleh: ${triggeredBy} | Folder Arsip ID: ${folderId}`],
      [],
      ["METRIK UTAMA", "JUMLAH", "PERSENTASE / KETERANGAN"],
      ["Total Percobaan Login", totalCount, "100% Seluruh Sesi"],
      ["Login Berhasil (SUCCESS)", successCount, `Tingkat Berhasil: ${successRate}`],
      ["Percobaan Gagal (FAILED)", failedCount, failedCount > 0 ? "Peringatan Keamanan" : "Aman"],
      ["Deteksi Akses VPN / Proxy", vpnCount, "Privasi / Anonimitas Jaringan"],
      [],
      ["MITIGASI KEAMANAN: TOP TARGET PERCOBAAN GAGAL", "JUMLAH GAGAL", "STATUS RISIKO"],
      ...(topFailedTargets.length > 0 
        ? topFailedTargets.map(([email, count]) => [email, count, count >= 3 ? "RISIKO TINGGI (Indikasi Brute-Force)" : "Risiko Sedang"])
        : [["Tidak terdeteksi serangan berulang", 0, "Aman"]]),
      [],
      ["DISTRIBUSI PERANGKAT", "JUMLAH", "PERSENTASE"],
      ...Object.entries(deviceMap).map(([dev, count]) => [
        dev.toUpperCase(),
        count,
        totalCount > 0 ? `${Math.round((count / totalCount) * 100)}%` : "0%"
      ]),
    ];

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "'Ringkasan & Forensik'!A1",
      valueInputOption: "USER_ENTERED",
      requestBody: { values: summaryRows },
    });

    // 5. Fill Tab 2: Seluruh Log Aktivitas
    const logRows = [
      AUDIT_SHEET_HEADERS,
      ...monthLogs.map(l => {
        const timeWIB = new Date(l.createdAt).toLocaleString("id-ID", {
          timeZone: "Asia/Jakarta",
          dateStyle: "medium",
          timeStyle: "medium",
        }) + " WIB";
        const vModel = `${l.deviceVendor || ""} ${l.deviceModel || ""}`.trim() || "-";
        const osF = `${l.os || "Unknown"} ${l.osVersion || ""}`.trim();
        const bF = `${l.browser || "Unknown"} ${l.browserVersion || ""}`.trim();

        return [
          timeWIB,
          l.status,
          l.failureReason || "-",
          l.email,
          l.name || "Anonim / Unregistered",
          l.roleName || "-",
          l.ipAddress || "127.0.0.1",
          l.city || "Localhost",
          l.region || "-",
          l.country || "-",
          l.isp || "-",
          l.isVpn ? "YA (VPN)" : "TIDAK",
          (l.deviceType || "desktop").toUpperCase(),
          vModel,
          osF,
          bF,
          l.rememberMe ? "Aktif" : "Non-aktif",
          l.userId ? String(l.userId) : "-",
          l.userAgent || "-",
        ];
      })
    ];

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "'Seluruh Log Aktivitas'!A1",
      valueInputOption: "USER_ENTERED",
      requestBody: { values: logRows },
    });

    // 6. Format Header on Tab 2
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            // Format Tab 2 Header Row
            {
              repeatCell: {
                range: {
                  sheetId: logSheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: AUDIT_SHEET_HEADERS.length,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.02, green: 0.47, blue: 0.34 },
                    textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 }, fontSize: 10 },
                    horizontalAlignment: "CENTER",
                  },
                },
                fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)",
              },
            },
            // Format Tab 1 Banner Title
            {
              repeatCell: {
                range: {
                  sheetId: summarySheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: 3,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.02, green: 0.47, blue: 0.34 },
                    textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 }, fontSize: 12 },
                    horizontalAlignment: "CENTER",
                  },
                },
                fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)",
              },
            },
          ],
        },
      });
    } catch (fmtErr) {
      console.warn("[GoogleAudit] Monthly format warning:", fmtErr.message);
    }

    // 7. Move Spreadsheet into the Monthly Archive Folder
    try {
      const file = await drive.files.get({
        fileId: spreadsheetId,
        fields: "parents",
        supportsAllDrives: true,
      });

      const previousParents = (file.data.parents || []).join(",");
      await drive.files.update({
        fileId: spreadsheetId,
        addParents: folderId,
        removeParents: previousParents,
        fields: "id, parents",
        supportsAllDrives: true,
      });
    } catch (moveErr) {
      console.warn("[GoogleAudit] Move monthly sheet to archive folder warning:", moveErr.message);
    }

    // 8. Set link viewer permission
    try {
      await drive.permissions.create({
        fileId: spreadsheetId,
        requestBody: { role: "reader", type: "anyone" },
        supportsAllDrives: true,
      });
    } catch (pErr) {
      // ignore
    }

    return {
      success: true,
      spreadsheetId,
      spreadsheetUrl,
      folderId,
      folderUrl,
      period: periodLabel,
      totalLogsArchived: totalCount,
    };
  } catch (error) {
    console.error("[GoogleAudit] Error generating monthly login report:", error);
    throw error;
  }
}

/**
 * Get current Google Drive & Sheets Integration status
 */
export async function getLoginAuditIntegrationStatus() {
  try {
    let masterSheetId = process.env.LOGIN_LOGS_SPREADSHEET_ID;
    let monthlyFolderId = process.env.LOGIN_LOGS_MONTHLY_FOLDER_ID;

    if (!masterSheetId) {
      const setting = await db.query.systemSetting.findFirst({
        where: eq(systemSetting.keyName, MASTER_SHEET_KEY),
      }).catch(() => null);
      if (setting?.valueData) masterSheetId = setting.valueData;
    }

    if (!monthlyFolderId) {
      const setting = await db.query.systemSetting.findFirst({
        where: eq(systemSetting.keyName, MONTHLY_FOLDER_KEY),
      }).catch(() => null);
      if (setting?.valueData) monthlyFolderId = setting.valueData;
    }

    return {
      isConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN),
      masterSheetId: masterSheetId || null,
      masterSheetUrl: masterSheetId ? `https://docs.google.com/spreadsheets/d/${masterSheetId}/edit` : null,
      monthlyFolderId: monthlyFolderId || process.env.GOOGLE_DRIVE_FOLDER_ID || null,
      monthlyFolderUrl: (monthlyFolderId || process.env.GOOGLE_DRIVE_FOLDER_ID) ? `https://drive.google.com/drive/folders/${monthlyFolderId || process.env.GOOGLE_DRIVE_FOLDER_ID}` : null,
    };
  } catch (err) {
    return {
      isConfigured: false,
      error: err.message,
    };
  }
}
