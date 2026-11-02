import dotenv from 'dotenv';
import postgres from 'postgres';
import fs from 'fs';

if (fs.existsSync('.env.local')) {
  dotenv.config({ path: '.env.local' });
} else if (fs.existsSync('.env')) {
  dotenv.config({ path: '.env' });
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not defined');
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { ssl: { rejectUnauthorized: false } });

async function runMigration() {
  console.log('Running staffTaskOrder migration...');

  await sql`
    CREATE TABLE IF NOT EXISTS "staffTaskOrder" (
      "id" serial PRIMARY KEY,
      "ticketCode" varchar(64) UNIQUE NOT NULL,
      "title" varchar(255) NOT NULL,
      "taskType" varchar(100) NOT NULL,
      "referenceUrl" text,
      "deadline" timestamp NOT NULL,
      "detailNote" text NOT NULL,
      "requesterId" integer NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "fromDepartmentId" integer NOT NULL REFERENCES "department"("id") ON DELETE CASCADE,
      "fromDivisionId" integer REFERENCES "division"("id") ON DELETE SET NULL,
      "targetDepartmentId" integer NOT NULL REFERENCES "department"("id") ON DELETE CASCADE,
      "targetDivisionId" integer REFERENCES "division"("id") ON DELETE SET NULL,
      "creativePicId" integer REFERENCES "user"("id") ON DELETE SET NULL,
      "progressPercent" integer DEFAULT 0 NOT NULL,
      "resultUrl" text,
      "creativeNote" text,
      "isAcc" boolean DEFAULT false NOT NULL,
      "accAt" timestamp,
      "accById" integer REFERENCES "user"("id") ON DELETE SET NULL,
      "revisionNote" text,
      "satisfactionRating" integer,
      "feedbackNote" text,
      "isForwardedToSosmed" boolean DEFAULT false NOT NULL,
      "sosmedDivisionId" integer REFERENCES "division"("id") ON DELETE SET NULL,
      "sosmedPicId" integer REFERENCES "user"("id") ON DELETE SET NULL,
      "postingSchedule" timestamp,
      "finalCaption" text,
      "publishedUrl" text,
      "status" varchar(50) DEFAULT 'PENDING_ASSIGN' NOT NULL,
      "createdAt" timestamp DEFAULT now() NOT NULL,
      "updatedAt" timestamp DEFAULT now() NOT NULL
    );
  `;
  console.log('✓ Table staffTaskOrder checked/created.');

  await sql`
    CREATE TABLE IF NOT EXISTS "staffTaskOrderLog" (
      "id" serial PRIMARY KEY,
      "orderId" integer NOT NULL REFERENCES "staffTaskOrder"("id") ON DELETE CASCADE,
      "userId" integer REFERENCES "user"("id") ON DELETE SET NULL,
      "action" varchar(50) NOT NULL,
      "note" text,
      "createdAt" timestamp DEFAULT now() NOT NULL
    );
  `;
  console.log('✓ Table staffTaskOrderLog checked/created.');

  await sql`CREATE INDEX IF NOT EXISTS "staffTaskOrder_ticketCode_idx" ON "staffTaskOrder" ("ticketCode");`;
  await sql`CREATE INDEX IF NOT EXISTS "staffTaskOrder_fromDept_idx" ON "staffTaskOrder" ("fromDepartmentId");`;
  await sql`CREATE INDEX IF NOT EXISTS "staffTaskOrder_targetDept_idx" ON "staffTaskOrder" ("targetDepartmentId");`;
  await sql`CREATE INDEX IF NOT EXISTS "staffTaskOrder_targetDiv_idx" ON "staffTaskOrder" ("targetDivisionId");`;
  await sql`CREATE INDEX IF NOT EXISTS "staffTaskOrder_status_idx" ON "staffTaskOrder" ("status");`;
  await sql`CREATE INDEX IF NOT EXISTS "staffTaskOrderLog_orderId_idx" ON "staffTaskOrderLog" ("orderId");`;
  console.log('✓ Indexes checked/created.');

  console.log('Migration completed successfully.');
  await sql.end();
}

runMigration().catch(async (err) => {
  console.error('Migration failed:', err);
  await sql.end();
  process.exit(1);
});

