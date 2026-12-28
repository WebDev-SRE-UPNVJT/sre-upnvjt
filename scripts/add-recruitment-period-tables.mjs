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
    console.log("Creating recruitmentPeriod table and updating memberApplication columns...");

    await sql`
      CREATE TABLE IF NOT EXISTS "recruitmentPeriod" (
        "id" serial PRIMARY KEY NOT NULL,
        "slug" varchar(120) UNIQUE NOT NULL,
        "title" varchar(255) NOT NULL,
        "targetLabel" varchar(100) DEFAULT 'Member' NOT NULL,
        "description" text,
        "questions" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "isPublished" boolean DEFAULT true NOT NULL,
        "isDefault" boolean DEFAULT false NOT NULL,
        "allowDepartmentChoice" boolean DEFAULT false NOT NULL,
        "openAt" timestamp,
        "closeAt" timestamp,
        "maxApplicants" integer,
        "driveFolderId" varchar(255),
        "driveFolderUrl" varchar(500),
        "createdById" integer REFERENCES "user"("id") ON DELETE SET NULL,
        "createdAt" timestamp DEFAULT now() NOT NULL,
        "updatedAt" timestamp DEFAULT now() NOT NULL
      )
    `;

    await sql`ALTER TABLE "memberApplication" ADD COLUMN IF NOT EXISTS "periodId" integer REFERENCES "recruitmentPeriod"("id") ON DELETE SET NULL`;
    await sql`ALTER TABLE "memberApplication" ADD COLUMN IF NOT EXISTS "departmentChoice1" varchar(255)`;
    await sql`ALTER TABLE "memberApplication" ADD COLUMN IF NOT EXISTS "departmentChoice2" varchar(255)`;
    await sql`ALTER TABLE "memberApplication" ADD COLUMN IF NOT EXISTS "answers" jsonb DEFAULT '[]'::jsonb NOT NULL`;
    await sql`ALTER TABLE "memberApplication" ADD COLUMN IF NOT EXISTS "reviewNotes" text`;
    await sql`ALTER TABLE "memberApplication" ALTER COLUMN "motivation" DROP NOT NULL`;

    console.log("Done! recruitmentPeriod & memberApplication verified.");
  } finally {
    await sql.end();
  }
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
