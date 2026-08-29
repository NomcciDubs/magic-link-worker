import type { MagicTokenWithPage, SessionWithUser, User } from "../models";

export async function findUserByEmail(db: D1Database, email: string): Promise<User | null> {
  return db.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<User>();
}

export async function createUser(db: D1Database, email: string, now: string): Promise<User> {
  const defaultRole = await findRoleByName(db, "DEFAULT");

  if (!defaultRole) {
    throw new Error("Default role is not configured.");
  }

  const user: User = {
    id: crypto.randomUUID(),
    email,
    role_id: defaultRole.id,
    name: null,
    nickname: null,
    country: null,
    created_at: now,
    updated_at: now,
  };

  await db
    .prepare(
      "INSERT INTO users (id, email, role_id, name, nickname, country, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(user.id, user.email, user.role_id, user.name, user.nickname, user.country, user.created_at, user.updated_at)
    .run();

  return user;
}

export async function createMagicToken(
  db: D1Database,
  userId: string,
  pageId: string,
  tokenHash: string,
  expiresAt: string,
  now: string,
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO magic_tokens (id, user_id, page_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(crypto.randomUUID(), userId, pageId, tokenHash, expiresAt, now)
    .run();
}

export async function findMagicToken(db: D1Database, tokenHash: string): Promise<MagicTokenWithPage | null> {
  return db
    .prepare(
      `SELECT magic_tokens.*, pages.name AS page_name, pages.slug AS page_slug, pages.post_login_url AS page_post_login_url
       FROM magic_tokens
       INNER JOIN pages ON pages.id = magic_tokens.page_id
       WHERE magic_tokens.token_hash = ?`,
    )
    .bind(tokenHash)
    .first<MagicTokenWithPage>();
}

export async function markMagicTokenUsed(db: D1Database, id: string, now: string): Promise<void> {
  await db.prepare("UPDATE magic_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL").bind(now, id).run();
}

export async function createSession(
  db: D1Database,
  userId: string,
  pageId: string,
  sessionHash: string,
  expiresAt: string,
  now: string,
): Promise<void> {
  await db
    .prepare("INSERT INTO sessions (id, user_id, page_id, session_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, pageId, sessionHash, expiresAt, now)
    .run();
}

export async function findActiveSession(
  db: D1Database,
  sessionHash: string,
  pageSlug: string,
  now: string,
): Promise<SessionWithUser | null> {
  return db
    .prepare(
      `SELECT
         sessions.*,
         users.email,
         users.name,
         users.nickname,
         users.country
       FROM sessions
       INNER JOIN users ON users.id = sessions.user_id
       INNER JOIN pages ON pages.id = sessions.page_id
       WHERE sessions.session_hash = ?
         AND pages.slug = ?
         AND sessions.expires_at > ?
         AND sessions.revoked_at IS NULL`,
    )
    .bind(sessionHash, pageSlug, now)
    .first<SessionWithUser>();
}

export async function revokeSession(db: D1Database, sessionHash: string, now: string): Promise<void> {
  await db
    .prepare("UPDATE sessions SET revoked_at = ? WHERE session_hash = ? AND revoked_at IS NULL")
    .bind(now, sessionHash)
    .run();
}

async function findRoleByName(db: D1Database, name: string): Promise<{ id: string } | null> {
  return db.prepare("SELECT id FROM roles WHERE name = ?").bind(name).first<{ id: string }>();
}
