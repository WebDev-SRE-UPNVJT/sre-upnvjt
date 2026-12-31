import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

function calcLevel(totalXp) {
  const xp = Number(totalXp) || 0;
  if (xp >= 3000) return 5;
  if (xp >= 1800) return 4;
  if (xp >= 1000) return 3;
  if (xp >= 400) return 2;
  return 1;
}

async function run() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }

  const sql = postgres(url, {
    max: 1,
    prepare: false,
    ssl: { rejectUnauthorized: false },
  });

  try {
    const profiles = await sql`SELECT "userId", "xp", "level" FROM "memberProfile"`;
    let updated = 0;

    for (const p of profiles) {
      const expected = calcLevel(p.xp);
      if (Number(p.level) !== expected) {
        await sql`
          UPDATE "memberProfile"
          SET "level" = ${expected}
          WHERE "userId" = ${p.userId}
        `;
        updated += 1;
      }
    }

    console.log(`Checked ${profiles.length} memberProfile rows; updated ${updated} mismatched levels.`);
  } finally {
    await sql.end();
  }
}

run().catch((err) => {
  console.error("Sync error:", err);
  process.exit(1);
});
