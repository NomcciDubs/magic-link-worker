import { addDays, addMinutes, createToken, hashValue } from "../crypto";
import { normalizeSlug } from "../utils/slug";
import {
  createMagicToken,
  createSession,
  createUser,
  findActiveSession,
  findMagicToken,
  findUserByEmail,
  markMagicTokenUsed,
  revokeSession,
} from "../repositories/auth-repository";
import { findPageMembershipByEmailAndSlug } from "../repositories/page-repository";
import { sendMagicLinkEmail } from "./email-service";
import type { EmailLanguage, SessionWithUser, User } from "../models";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function requestMagicLink(
  env: Env,
  rawEmail: string,
  origin: string,
  pageSlug: string,
  language: EmailLanguage,
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  const now = new Date();
  const normalizedPageSlug = normalizeSlug(pageSlug);

  if (!normalizedPageSlug) {
    throw new Error("Missing page.");
  }

  const pageMembership = await findPageMembershipByEmailAndSlug(env.DB, email, normalizedPageSlug);

  if (!pageMembership) {
    return;
  }

  const user = await getOrCreateUser(env, email, now.toISOString());
  const token = createToken();
  const tokenHash = await hashValue(token);
  const expiresAt = addMinutes(now, parsePositiveInt(env.MAGIC_LINK_TTL_MINUTES, 15)).toISOString();
  const magicLink = new URL("/auth/verify", origin);
  const appName = pageMembership.page_name;

  magicLink.searchParams.set("token", token);
  magicLink.searchParams.set("page", normalizedPageSlug);
  magicLink.searchParams.set("lang", language);

  await createMagicToken(env.DB, user.id, pageMembership.page_id, tokenHash, expiresAt, now.toISOString());
  await sendMagicLinkEmail(env, user, magicLink.toString(), appName, language);
}

export async function verifyMagicLink(env: Env, token: string): Promise<{ sessionToken: string; pageSlug: string; expiresAt: Date }> {
  const now = new Date();
  const nowIso = now.toISOString();
  const tokenHash = await hashValue(token);
  const magicToken = await findMagicToken(env.DB, tokenHash);

  if (!magicToken || magicToken.used_at || magicToken.expires_at <= nowIso) {
    throw new Error("Invalid or expired login link.");
  }

  const sessionToken = createToken();
  const sessionHash = await hashValue(sessionToken);
  const expiresAt = addDays(now, parsePositiveInt(env.SESSION_TTL_DAYS, 30));

  await markMagicTokenUsed(env.DB, magicToken.id, nowIso);
  await createSession(env.DB, magicToken.user_id, magicToken.page_id, sessionHash, expiresAt.toISOString(), nowIso);

  return { sessionToken, pageSlug: magicToken.page_slug, expiresAt };
}

export async function getSessionUser(env: Env, sessionToken: string | null, pageSlug: string): Promise<SessionWithUser | null> {
  const normalizedPageSlug = normalizeSlug(pageSlug);

  if (!sessionToken || !normalizedPageSlug) {
    return null;
  }

  const sessionHash = await hashValue(sessionToken);
  return findActiveSession(env.DB, sessionHash, normalizedPageSlug, new Date().toISOString());
}

export async function logout(env: Env, sessionToken: string | null): Promise<void> {
  if (!sessionToken) {
    return;
  }

  const sessionHash = await hashValue(sessionToken);
  await revokeSession(env.DB, sessionHash, new Date().toISOString());
}

export function normalizeEmail(rawEmail: string): string {
  const email = rawEmail.trim().toLowerCase();

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    throw new Error("Invalid email address.");
  }

  return email;
}

async function getOrCreateUser(env: Env, email: string, now: string): Promise<User> {
  const existingUser = await findUserByEmail(env.DB, email);
  return existingUser ?? createUser(env.DB, email, now);
}

function parsePositiveInt(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
