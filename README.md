# Magic Link Worker

Passwordless authentication service for apps that need secure login without passwords.

Users request access with their email, receive a one-time login link, and get a secure session after opening it. Each page has isolated sessions, roles, and permissions, so access to one page does not grant access to another.

This project is useful as a small auth backend for dashboards, private tools, client portals, admin panels, or portfolio projects that need real authentication without managing passwords.

## How It Works

1. A user submits their email.
2. The Worker creates a one-time login token.
3. The token is stored as a hash in D1.
4. The user receives the login email in Spanish or English.
5. Opening the link validates the token and creates a session.
6. The session is linked to the page used during login.
7. The session is stored in a secure HTTP-only cookie.
8. The app calls `/me?page=<slug>` to verify access for that page.
9. If the session belongs to another page, the API returns `401`.
10. If the user is not a member of that page, the API returns `403`.

## Setup

Install dependencies:

```bash
npm install
```

Create the D1 database:

```bash
npx wrangler d1 create magic-link-db
```

Update the D1 binding in `wrangler.toml` with the returned id:

```toml
[[d1_databases]]
binding = "DB"
database_name = "magic-link-db"
database_id = "your-d1-database-id"
```

Apply migrations locally:

```bash
npm run db:migrate:local
```

Apply migrations to Cloudflare:

```bash
npm run db:migrate:remote
```

Enable email sending for your domain:

```bash
npx wrangler email sending enable yourdomain.com
```

Create a local `.env` file from the example:

```bash
cp .env.example .env
```

Set the app identity and email sender in `.env`:

```env
APP_NAME="Your Authentication Name"
EMAIL_FROM="login@yourdomain.com"
EMAIL_FROM_NAME="Your Authentication Name"
```

Push those values to Cloudflare secrets:

```bash
npm run secrets:push
```

For a personal deployment, update only bindings, routes, and app config in `wrangler.toml`:

```toml
SESSION_COOKIE_NAME = "ml_session"
MAGIC_LINK_TTL_MINUTES = "15"
SESSION_TTL_DAYS = "30"

routes = [
  { pattern = "auth.yourdomain.com", custom_domain = true }
]
```

For local development, copy `.env` to `.dev.vars` so `wrangler dev` can read the same identity values locally.

## Create A Page Admin

Create or update a page and assign its first super admin:

```bash
npm run admin:page -- --page Nomcci --email user@example.com --nickname Nickname
```

For the remote D1 database:

```bash
npm run admin:page -- --page Nomcci --email user@example.com --nickname Nickname --remote
```

## Run Locally

```bash
npm run dev
```

Request a login link:

```bash
curl -X POST http://localhost:8787/auth/request \
  -H "content-type: application/json" \
  -d '{"email":"you@example.com"}'
```

Request a login link for a specific page:

```bash
curl -X POST http://localhost:8787/auth/request \
  -H "content-type: application/json" \
  -d '{"email":"you@example.com","page":"nomcci","lang":"es"}'
```

If the email is not assigned to that page, no login email is sent.

A session created for one page cannot be used on another page.

## Deploy

Check types:

```bash
npm run typecheck
```

Validate the Worker bundle:

```bash
npx wrangler deploy --dry-run
```

Deploy:

```bash
npm run deploy
```

## API

Request a magic link:

```http
POST /auth/request
Content-Type: application/json

{
  "email": "user@example.com",
  "page": "nomcci",
  "lang": "es"
}
```

Use `"lang":"en"` for English emails. Spanish is used by default.

Verify a magic link:

```http
GET /auth/verify?token=<token>
```

Get the current session:

```http
GET /me
```

Get the current session for a page:

```http
GET /me?page=nomcci
```

This returns `401` when the session was created for another page, and `403` when the authenticated user does not belong to that page.

Logout:

```http
POST /logout
```
