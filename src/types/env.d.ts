declare global {
  interface Env {
    APP_NAME: string;
    DB: D1Database;
    SESSION_COOKIE_NAME: string;
    SESSION_COOKIE_DOMAIN?: string;
    MAGIC_LINK_TTL_MINUTES: string;
    SESSION_TTL_DAYS: string;
    AUTH_ALLOWED_ORIGINS?: string;
    ADMIN_API_TOKEN?: string;
    TURNSTILE_SECRET?: string;
    TURNSTILE_HOSTNAMES?: string;
    CVMAKER_PAGE_URL?: string;
    EMAIL_FROM: string;
    EMAIL_FROM_NAME: string;
    EMAIL: SendEmail;
  }
}

export {};
