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
    console.log("Adding ssoSub column to user table...");
    await sql`ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "ssoSub" varchar(120)`;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS "user_ssoSub_unique" ON "user" ("ssoSub")`;
    console.log("Done! user.ssoSub verified.");
  } finally {
    await sql.end();
  }
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
