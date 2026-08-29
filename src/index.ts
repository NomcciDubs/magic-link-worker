import { clearCookie, errorResponse, getCookie, jsonResponse, readJsonObject, redirect, sessionCookie } from "./http";
import { getSessionUser, logout, requestMagicLink, verifyMagicLink } from "./services/auth-service";
import { getUserPageAccessBySlug } from "./services/page-service";
import { listPageMemberships, updatePageMembershipRole, upsertPageAuthPolicy, upsertPageMembership } from "./repositories/page-repository";
import { normalizeEmailLanguage } from "./utils/language";
import { normalizeSlug } from "./utils/slug";

const AUTH_RATE_LIMIT_WINDOW_MS = 60_000;
const AUTH_RATE_LIMIT_MAX_REQUESTS = 5;
const authRateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handleRequest(request, env);
    } catch (error) {
      console.error(JSON.stringify({ message: "Unhandled request error", error: String(error) }));
      return errorResponse("Internal server error.", 500);
    }
  },
};

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(request, env) });
  }

  if (request.method === "GET" && url.pathname === "/") {
    return jsonResponse({ name: env.APP_NAME, status: "ok" });
  }

  if (request.method === "GET" && url.pathname === "/health") {
    return handleHealth(env);
  }

  if (request.method === "POST" && url.pathname === "/auth/request") {
    return handleAuthRequest(request, env);
  }

  if (request.method === "GET" && url.pathname === "/auth/verify") {
    return handleAuthVerify(url, env);
  }

  if (request.method === "GET" && url.pathname === "/me") {
    return withCors(handleMe(request, env), request, env);
  }

  if (request.method === "GET" && url.pathname === "/authorize") {
    return withCors(handleAuthorize(request, env), request, env);
  }

  if (request.method === "POST" && url.pathname === "/admin/page-memberships") {
    return handleAdminPageMembership(request, env);
  }

  if (request.method === "POST" && url.pathname === "/admin/pages") {
    return handleAdminPage(request, env);
  }

  if (request.method === "GET" && url.pathname === "/admin/cvmaker/memberships") {
    return withCors(handleCvmakerMemberships(request, env), request, env);
  }

  if (request.method === "POST" && url.pathname === "/admin/cvmaker/memberships") {
    return withCors(updateCvmakerMembership(request, env), request, env);
  }

  if (request.method === "POST" && url.pathname === "/logout") {
    return handleLogout(request, env);
  }

  return errorResponse("Not found.", 404);
}

async function handleHealth(env: Env): Promise<Response> {
  try {
    await env.DB.prepare("SELECT 1").first();

    return jsonResponse({
      name: env.APP_NAME,
      status: "ok",
      dependencies: {
        d1: "ok",
        email: "configured",
      },
    });
  } catch (error) {
    return jsonResponse(
      {
        name: env.APP_NAME,
        status: "degraded",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 503 },
    );
  }
}

async function handleAuthRequest(request: Request, env: Env): Promise<Response> {
  const rateLimit = checkAuthRateLimit(request);
  if (!rateLimit.allowed) {
    return withCors(
      Promise.resolve(jsonResponse({ error: "Too many login requests.", retryAfter: rateLimit.retryAfter }, { status: 429 })),
      request,
      env,
    );
  }

  const body = await readJsonObject(request);
  const email = typeof body?.email === "string" ? body.email : "";
  const page = typeof body?.page === "string" ? body.page : "";
  const lang = typeof body?.lang === "string" ? body.lang : new URL(request.url).searchParams.get("lang");
  const turnstileToken = typeof body?.turnstileToken === "string" ? body.turnstileToken : "";

  const turnstile = await verifyTurnstile(request, env, turnstileToken, "login");
  if (!turnstile.ok) {
    return withCors(Promise.resolve(errorResponse(turnstile.error, 403)), request, env);
  }

  try {
    await requestMagicLink(env, email, new URL(request.url).origin, page, normalizeEmailLanguage(lang));
  } catch (error) {
    return withCors(Promise.resolve(errorResponse(error instanceof Error ? error.message : "Could not send login link.")), request, env);
  }

  return withCors(Promise.resolve(jsonResponse({ ok: true, message: "If the email is valid, a login link was sent." })), request, env);
}

function checkAuthRateLimit(request: Request): { allowed: true } | { allowed: false; retryAfter: number } {
  const now = Date.now();
  const key = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const bucket = authRateLimitBuckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    authRateLimitBuckets.set(key, { count: 1, resetAt: now + AUTH_RATE_LIMIT_WINDOW_MS });
    cleanupAuthRateLimits(now);
    return { allowed: true };
  }

  bucket.count += 1;
  if (bucket.count <= AUTH_RATE_LIMIT_MAX_REQUESTS) return { allowed: true };

  return { allowed: false, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
}

function cleanupAuthRateLimits(now: number): void {
  if (authRateLimitBuckets.size < 5_000) return;
  for (const [key, bucket] of authRateLimitBuckets) {
    if (bucket.resetAt <= now) authRateLimitBuckets.delete(key);
  }
}

async function verifyTurnstile(
  request: Request,
  env: Env,
  token: string,
  expectedAction: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!env.TURNSTILE_SECRET) return { ok: true };
  if (!token || token.length > 2048) return { ok: false, error: "Missing CAPTCHA verification." };

  const body = new URLSearchParams({
    secret: env.TURNSTILE_SECRET,
    response: token,
  });
  const remoteIp = request.headers.get("cf-connecting-ip");
  if (remoteIp) body.set("remoteip", remoteIp);

  let result: { success?: boolean; action?: string; hostname?: string };
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!response.ok) return { ok: false, error: "CAPTCHA verification failed." };
    result = (await response.json()) as { success?: boolean; action?: string; hostname?: string };
  } catch {
    return { ok: false, error: "CAPTCHA verification failed." };
  }

  const expectedHostnames = new Set((env.TURNSTILE_HOSTNAMES || "").split(",").map((value) => value.trim()).filter(Boolean));
  if (!result.success || result.action !== expectedAction || (expectedHostnames.size > 0 && !expectedHostnames.has(result.hostname || ""))) {
    return { ok: false, error: "CAPTCHA verification failed." };
  }

  return { ok: true };
}

async function handleAuthVerify(url: URL, env: Env): Promise<Response> {
  const token = url.searchParams.get("token");

  if (!token) {
    return errorResponse("Missing token.");
  }

  try {
    const session = await verifyMagicLink(env, token);
    const headers = new Headers();
    headers.set("set-cookie", sessionCookie(env.SESSION_COOKIE_NAME, session.sessionToken, session.expiresAt, env.SESSION_COOKIE_DOMAIN));

    const redirectUrl = session.postLoginUrl ? new URL(session.postLoginUrl) : new URL("/me", url.origin);
    redirectUrl.searchParams.set("page", session.pageSlug);

    return redirect(redirectUrl.toString(), { headers });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Invalid login link.", 401);
  }
}

async function handleAuthorize(request: Request, env: Env): Promise<Response> {
  const page = new URL(request.url).searchParams.get("page");

  if (!page) {
    return errorResponse("Missing page.");
  }

  const sessionToken = getCookie(request, env.SESSION_COOKIE_NAME);
  const session = await getSessionUser(env, sessionToken, page);

  if (!session) {
    return errorResponse("Unauthenticated.", 401);
  }

  const currentPage = await getUserPageAccessBySlug(env, session.user_id, page);

  if (!currentPage) {
    return errorResponse("Forbidden for this page.", 403);
  }

  return jsonResponse({
    user: {
      id: session.user_id,
      email: session.email,
      name: session.name,
      nickname: session.nickname,
      country: session.country,
    },
    currentPage,
    session: { expiresAt: session.expires_at },
  });
}

async function handleAdminPageMembership(request: Request, env: Env): Promise<Response> {
  if (!(await isAdminAuthorized(request, env))) {
    return errorResponse("Unauthorized.", 401);
  }

  const body = await readJsonObject(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const pageSlug = normalizeSlug(typeof body?.page === "string" ? body.page : "");
  const pageName = typeof body?.pageName === "string" && body.pageName.trim() ? body.pageName.trim() : pageSlug.toUpperCase();
  const roleName = typeof body?.role === "string" ? body.role.trim().toUpperCase() : "";
  const nickname = typeof body?.nickname === "string" && body.nickname.trim() ? body.nickname.trim() : null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !pageSlug || !roleName) {
    return errorResponse("Invalid membership payload.");
  }

  await upsertPageMembership(env.DB, { pageSlug, pageName, email, roleName, nickname, now: new Date().toISOString() });
  return jsonResponse({ ok: true, page: pageSlug, email, role: roleName });
}

async function handleAdminPage(request: Request, env: Env): Promise<Response> {
  if (!(await isAdminAuthorized(request, env))) {
    return errorResponse("Unauthorized.", 401);
  }

  const body = await readJsonObject(request);
  const pageSlug = normalizeSlug(typeof body?.page === "string" ? body.page : "");
  const pageName = typeof body?.pageName === "string" && body.pageName.trim() ? body.pageName.trim() : pageSlug.toUpperCase();
  const allowPublicSignup = Boolean(body?.allowPublicSignup);
  const allowedEmailDomains = normalizeEmailDomains(body?.allowedEmailDomains);
  const postLoginUrl = normalizeOptionalUrl(body?.postLoginUrl);

  if (!pageSlug || allowedEmailDomains === undefined || postLoginUrl === undefined) {
    return errorResponse("Invalid page payload.");
  }

  await upsertPageAuthPolicy(env.DB, {
    pageSlug,
    pageName,
    allowPublicSignup,
    allowedEmailDomains,
    postLoginUrl,
    now: new Date().toISOString(),
  });

  return jsonResponse({ ok: true, page: pageSlug });
}

async function handleCvmakerMemberships(request: Request, env: Env): Promise<Response> {
  if (!(await isCvmakerSuperAdmin(request, env))) return errorResponse("Forbidden.", 403);
  return jsonResponse({ members: await listPageMemberships(env.DB, "cvmaker") });
}

async function updateCvmakerMembership(request: Request, env: Env): Promise<Response> {
  if (!(await isCvmakerSuperAdmin(request, env))) return errorResponse("Forbidden.", 403);
  const body = await readJsonObject(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = typeof body?.role === "string" ? body.role.trim().toUpperCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (role !== "DEFAULT" && role !== "FRIEND")) return errorResponse("Invalid membership payload.");
  if (!(await updatePageMembershipRole(env.DB, { pageSlug: "cvmaker", email, roleName: role, now: new Date().toISOString() }))) return errorResponse("User is not registered for CVMaker.", 404);
  return jsonResponse({ ok: true, email, role });
}

function normalizeEmailDomains(value: unknown): string | null | undefined {
  if (value == null || value === "") return null;

  const domains = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : null;
  if (!domains) return undefined;

  const normalized = domains.map((domain) => String(domain).trim().toLowerCase()).filter(Boolean);
  if (normalized.some((domain) => !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain))) return undefined;

  return normalized.join(",");
}

function normalizeOptionalUrl(value: unknown): string | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function handleMe(request: Request, env: Env): Promise<Response> {
  const sessionToken = getCookie(request, env.SESSION_COOKIE_NAME);
  const page = new URL(request.url).searchParams.get("page");

  if (!page) {
    return errorResponse("Missing page.");
  }

  const session = await getSessionUser(env, sessionToken, page);

  if (!session) {
    return errorResponse("Unauthenticated.", 401);
  }

  const currentPage = await getUserPageAccessBySlug(env, session.user_id, page);

  if (!currentPage) {
    return errorResponse("Forbidden for this page.", 403);
  }

  return jsonResponse({
    user: {
      id: session.user_id,
      email: session.email,
      name: session.name,
      nickname: session.nickname,
      country: session.country,
    },
    currentPage,
    session: { expiresAt: session.expires_at },
  });
}

async function handleLogout(request: Request, env: Env): Promise<Response> {
  const sessionToken = getCookie(request, env.SESSION_COOKIE_NAME);
  await logout(env, sessionToken);

  return jsonResponse(
    { ok: true },
    {
      headers: {
        "set-cookie": clearCookie(env.SESSION_COOKIE_NAME, env.SESSION_COOKIE_DOMAIN),
      },
    },
  );
}

async function isAdminAuthorized(request: Request, env: Env): Promise<boolean> {
  const expected = env.ADMIN_API_TOKEN;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (!expected || !token) return false;
  if (expected.length !== token.length) return false;

  const encoder = new TextEncoder();
  const left = encoder.encode(expected);
  const right = encoder.encode(token);

  return timingSafeEqual(left, right);
}

async function isCvmakerSuperAdmin(request: Request, env: Env): Promise<boolean> {
  const session = await getSessionUser(env, getCookie(request, env.SESSION_COOKIE_NAME), "cvmaker");
  if (!session) return false;
  const page = await getUserPageAccessBySlug(env, session.user_id, "cvmaker");
  return page?.role === "SUPER_ADMIN";
}

function timingSafeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index];
  return diff === 0;
}

async function withCors(responsePromise: Promise<Response>, request: Request, env: Env): Promise<Response> {
  const response = await responsePromise;
  const headers = new Headers(response.headers);
  for (const [name, value] of corsHeaders(request, env)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function corsHeaders(request: Request, env: Env): Headers {
  const origin = request.headers.get("origin") || "";
  const allowed = (env.AUTH_ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
  const headers = new Headers({
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "authorization,content-type",
    "access-control-max-age": "86400",
  });

  if (allowed.includes(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-credentials", "true");
    headers.set("vary", "origin");
  }

  return headers;
}
