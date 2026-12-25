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
    console.log("Adding openAt, closeAt, and maxResponses columns to formTemplate...");
    await sql`ALTER TABLE "formTemplate" ADD COLUMN IF NOT EXISTS "openAt" timestamp`;
    await sql`ALTER TABLE "formTemplate" ADD COLUMN IF NOT EXISTS "closeAt" timestamp`;
    await sql`ALTER TABLE "formTemplate" ADD COLUMN IF NOT EXISTS "maxResponses" integer`;
    console.log("Done! Columns verified.");
  } finally {
    await sql.end();
  }
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
