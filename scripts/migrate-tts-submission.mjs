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
  console.log('Running ttsSubmission table migration...');

  await sql`
    CREATE TABLE IF NOT EXISTS "ttsSubmission" (
      "id" serial PRIMARY KEY,
      "crosswordId" integer NOT NULL REFERENCES "ttsCrossword"("id") ON DELETE CASCADE,
      "memberId" integer NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "taskId" integer REFERENCES "task"("id") ON DELETE SET NULL,
      "taskSubmissionId" integer REFERENCES "taskSubmission"("id") ON DELETE SET NULL,
      "score" integer NOT NULL,
      "correctCount" integer NOT NULL,
      "wrongCount" integer NOT NULL,
      "mistakeAttempts" integer DEFAULT 0 NOT NULL,
      "totalQuestions" integer NOT NULL,
      "xpEarned" integer DEFAULT 0 NOT NULL,
      "timeTakenSeconds" integer DEFAULT 0,
      "answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "status" varchar(50) DEFAULT 'COMPLETED' NOT NULL,
      "submittedAt" timestamp DEFAULT now() NOT NULL
    );
  `;
  console.log('✓ Table ttsSubmission checked/created.');

  await sql`
    CREATE INDEX IF NOT EXISTS "ttsSubmission_crosswordId_idx" ON "ttsSubmission" ("crosswordId");
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS "ttsSubmission_memberId_idx" ON "ttsSubmission" ("memberId");
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS "ttsSubmission_taskId_idx" ON "ttsSubmission" ("taskId");
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS "ttsSubmission_submittedAt_idx" ON "ttsSubmission" ("submittedAt");
  `;
  console.log('✓ Indexes on ttsSubmission created.');

  console.log('TTS Submission migration completed successfully!');
  await sql.end();
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
