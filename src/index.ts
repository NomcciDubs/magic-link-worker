import { clearCookie, errorResponse, getCookie, jsonResponse, readJsonObject, redirect, sessionCookie } from "./http";
import { getSessionUser, logout, requestMagicLink, verifyMagicLink } from "./services/auth-service";
import { getUserPageAccessBySlug } from "./services/page-service";
import { normalizeEmailLanguage } from "./utils/language";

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
    return handleMe(request, env);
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
  const body = await readJsonObject(request);
  const email = typeof body?.email === "string" ? body.email : "";
  const page = typeof body?.page === "string" ? body.page : "";
  const lang = typeof body?.lang === "string" ? body.lang : new URL(request.url).searchParams.get("lang");

  try {
    await requestMagicLink(env, email, new URL(request.url).origin, page, normalizeEmailLanguage(lang));
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not send login link.");
  }

  return jsonResponse({ ok: true, message: "If the email is valid, a login link was sent." });
}

async function handleAuthVerify(url: URL, env: Env): Promise<Response> {
  const token = url.searchParams.get("token");

  if (!token) {
    return errorResponse("Missing token.");
  }

  try {
    const session = await verifyMagicLink(env, token);
    const headers = new Headers();
    headers.set("set-cookie", sessionCookie(env.SESSION_COOKIE_NAME, session.sessionToken, session.expiresAt));

    const redirectUrl = new URL("/me", url.origin);
    redirectUrl.searchParams.set("page", session.pageSlug);

    return redirect(redirectUrl.toString(), { headers });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Invalid login link.", 401);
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
        "set-cookie": clearCookie(env.SESSION_COOKIE_NAME),
      },
    },
  );
}
