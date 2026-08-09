import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const args = parseArgs(process.argv.slice(2));
const email = args.email?.trim().toLowerCase();
const pageName = args.page?.trim();
const nickname = args.nickname?.trim() ?? null;
const target = args.remote ? "--remote" : "--local";

if (!email || !isValidEmail(email) || !pageName) {
  throw new Error("Usage: npm run admin:page -- --page Nomcci --email user@example.com --nickname Nickname [--remote]");
}

const now = new Date().toISOString();
const sqlPath = ".wrangler/tmp/set-page-super-admin.sql";
const sql = buildSql({ email, nickname, pageName, pageSlug: slugify(pageName), now });

await mkdir(".wrangler/tmp", { recursive: true });
await writeFile(sqlPath, sql, "utf8");
await run(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "magic-link-db", target, "--file", sqlPath]);

function buildSql(input: { email: string; nickname: string | null; pageName: string; pageSlug: string; now: string }): string {
  const safeEmail = sqlString(input.email);
  const safeNickname = input.nickname ? sqlString(input.nickname) : "NULL";
  const safeNow = sqlString(input.now);
  const safePageName = sqlString(input.pageName);
  const safePageSlug = sqlString(input.pageSlug);

  return `INSERT INTO pages (id, name, slug, created_at, updated_at)
VALUES (${sqlString(randomUUID())}, ${safePageName}, ${safePageSlug}, ${safeNow}, ${safeNow})
ON CONFLICT(slug) DO UPDATE SET
  name = excluded.name,
  updated_at = excluded.updated_at;

INSERT INTO users (id, email, role_id, name, nickname, country, created_at, updated_at)
VALUES (${sqlString(randomUUID())}, ${safeEmail}, 'role_default', NULL, ${safeNickname}, NULL, ${safeNow}, ${safeNow})
ON CONFLICT(email) DO UPDATE SET
  nickname = excluded.nickname,
  updated_at = excluded.updated_at;

INSERT INTO page_memberships (page_id, user_id, role_id, created_at, updated_at)
SELECT pages.id, users.id, 'role_super_admin', ${safeNow}, ${safeNow}
FROM pages, users
WHERE pages.slug = ${safePageSlug} AND users.email = ${safeEmail}
ON CONFLICT(page_id, user_id) DO UPDATE SET
  role_id = 'role_super_admin',
  updated_at = excluded.updated_at;`;
}

function parseArgs(values: string[]): { email?: string; nickname?: string; page?: string; remote: boolean } {
  const parsed: { email?: string; nickname?: string; page?: string; remote: boolean } = { remote: false };

  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];

    if (value === "--email") {
      parsed.email = values[index + 1];
      index += 1;
    } else if (value === "--nickname") {
      parsed.nickname = values[index + 1];
      index += 1;
    } else if (value === "--page") {
      parsed.page = values[index + 1];
      index += 1;
    } else if (value === "--remote") {
      parsed.remote = true;
    }
  }

  return parsed;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

function slugify(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });

    child.on("exit", (code) => {
      code === 0 ? resolve() : reject(new Error(`${command} exited with code ${code}`));
    });

    child.on("error", reject);
  });
}
