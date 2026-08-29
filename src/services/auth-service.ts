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
import { ensureDefaultPageMembership, findPageBySlug, findPageMembershipByEmailAndSlug } from "../repositories/page-repository";
import { sendMagicLinkEmail } from "./email-service";
import type { EmailLanguage, Page, SessionWithUser } from "../models";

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

  const page = await findPageBySlug(env.DB, normalizedPageSlug);
  if (!page) throw new Error("Page is not configured.");

  let pageMembership = await findPageMembershipByEmailAndSlug(env.DB, email, normalizedPageSlug);
  let user = await findUserByEmail(env.DB, email);

  if (!pageMembership && canCreateDefaultMembership(page, email)) {
    user = user ?? (await createUser(env.DB, email, now.toISOString()));

    await ensureDefaultPageMembership(env.DB, { pageId: page.id, userId: user.id, now: now.toISOString() });
    pageMembership = await findPageMembershipByEmailAndSlug(env.DB, email, normalizedPageSlug);
  }

  if (!user || !pageMembership) return;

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

export async function verifyMagicLink(env: Env, token: string): Promise<{ sessionToken: string; pageSlug: string; postLoginUrl: string | null; expiresAt: Date }> {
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

  return { sessionToken, pageSlug: magicToken.page_slug, postLoginUrl: magicToken.page_post_login_url, expiresAt };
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

  const [local, domain] = email.split("@");
  if ((domain === "gmail.com" || domain === "hotmail.com") && local.includes("+")) {
    throw new Error("Email aliases are not allowed.");
  }

  return domain === "gmail.com" ? `${local.replaceAll(".", "")}@${domain}` : email;
}

function canCreateDefaultMembership(page: Page, email: string): boolean {
  if (!page.allow_public_signup) return false;

  const domains = parseAllowedDomains(page.allowed_email_domains);
  if (domains.size === 0) return true;

  const domain = email.split("@")[1];
  return Boolean(domain && domains.has(domain));
}

function parseAllowedDomains(value: string | null): Set<string> {
  return new Set((value || "").split(",").map((domain) => domain.trim().toLowerCase()).filter(Boolean));
}

function parsePositiveInt(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
