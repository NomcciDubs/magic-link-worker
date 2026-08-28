export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");

  return new Response(JSON.stringify(body), { ...init, headers });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, { status });
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value = await request.json();
    return isPlainObject(value) ? value : null;
  } catch {
    return null;
  }
}

export function getCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie");

  if (!cookie) {
    return null;
  }

  for (const part of cookie.split(";")) {
    const [rawName, ...rawValue] = part.trim().split("=");

    if (rawName === name) {
      return decodeURIComponent(rawValue.join("="));
    }
  }

  return null;
}

export function sessionCookie(name: string, value: string, expires: Date, domain?: string): string {
  const domainPart = domain ? ` Domain=${domain};` : "";
  return `${name}=${encodeURIComponent(value)};${domainPart} Path=/; Expires=${expires.toUTCString()}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearCookie(name: string, domain?: string): string {
  const domainPart = domain ? ` Domain=${domain};` : "";
  return `${name}=;${domainPart} Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax`;
}

export function redirect(location: string, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("location", location);

  return new Response(null, { ...init, status: init.status ?? 302, headers });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
