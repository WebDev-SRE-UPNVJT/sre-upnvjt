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
  console.log('Running loginLog table migration...');

  await sql`
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "lastLoginAt" timestamp;
  `;
  console.log('✓ Column user.lastLoginAt checked/added.');

  await sql`
    CREATE TABLE IF NOT EXISTS "loginLog" (
      "id" serial PRIMARY KEY,
      "userId" integer REFERENCES "user"("id") ON DELETE SET NULL,
      "email" varchar(255) NOT NULL,
      "name" varchar(255),
      "roleName" varchar(100),
      "status" varchar(20) NOT NULL,
      "failureReason" varchar(255),
      "ipAddress" varchar(100),
      "city" varchar(150),
      "region" varchar(150),
      "country" varchar(150),
      "isp" varchar(255),
      "isVpn" boolean DEFAULT false NOT NULL,
      "deviceType" varchar(50),
      "deviceVendor" varchar(100),
      "deviceModel" varchar(100),
      "os" varchar(100),
      "osVersion" varchar(50),
      "browser" varchar(100),
      "browserVersion" varchar(50),
      "userAgent" text,
      "rememberMe" boolean DEFAULT false NOT NULL,
      "createdAt" timestamp DEFAULT now() NOT NULL
    );
  `;
  console.log('✓ Table loginLog checked/created.');

  await sql`
    CREATE INDEX IF NOT EXISTS "loginLog_userId_idx" ON "loginLog" ("userId");
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS "loginLog_email_idx" ON "loginLog" ("email");
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS "loginLog_status_idx" ON "loginLog" ("status");
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS "loginLog_createdAt_idx" ON "loginLog" ("createdAt");
  `;
  console.log('✓ Indexes on loginLog checked/created.');

  console.log('Migration completed successfully!');
  await sql.end();
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
