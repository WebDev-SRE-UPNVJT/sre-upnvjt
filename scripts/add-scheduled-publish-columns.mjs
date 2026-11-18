import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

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
    console.log("Adding nullable publishedAt columns to task and pptModule...");
    await sql`ALTER TABLE "task" ADD COLUMN IF NOT EXISTS "publishedAt" timestamp`;
    await sql`ALTER TABLE "pptModule" ADD COLUMN IF NOT EXISTS "publishedAt" timestamp`;
    console.log("Done! Both columns verified.");
  } finally {
    await sql.end();
  }
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
