declare global {
  interface Env {
    APP_NAME: string;
    DB: D1Database;
    SESSION_COOKIE_NAME: string;
    MAGIC_LINK_TTL_MINUTES: string;
    SESSION_TTL_DAYS: string;
    EMAIL_FROM: string;
    EMAIL_FROM_NAME: string;
    EMAIL: SendEmail;
  }
}

export {};
