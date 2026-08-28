import type { Page, PageMembership } from "../models";

export async function findPageBySlug(db: D1Database, slug: string): Promise<Page | null> {
  return db.prepare("SELECT * FROM pages WHERE slug = ?").bind(slug).first<Page>();
}

export async function findPageMembershipByEmailAndSlug(
  db: D1Database,
  email: string,
  slug: string,
): Promise<PageMembership | null> {
  return db
    .prepare(
      `SELECT
         pages.id AS page_id,
         pages.name AS page_name,
         pages.slug AS page_slug,
         roles.name AS role_name,
         GROUP_CONCAT(permissions.name) AS permissions
       FROM page_memberships
       INNER JOIN pages ON pages.id = page_memberships.page_id
       INNER JOIN users ON users.id = page_memberships.user_id
       INNER JOIN roles ON roles.id = page_memberships.role_id
       LEFT JOIN role_permissions ON role_permissions.role_id = roles.id
       LEFT JOIN permissions ON permissions.id = role_permissions.permission_id
       WHERE users.email = ? AND pages.slug = ?
       GROUP BY pages.id, roles.id`,
    )
    .bind(email, slug)
    .first<PageMembership>();
}

export async function findPageMembershipByUserIdAndSlug(
  db: D1Database,
  userId: string,
  slug: string,
): Promise<PageMembership | null> {
  return db
    .prepare(
      `SELECT
         pages.id AS page_id,
         pages.name AS page_name,
         pages.slug AS page_slug,
         roles.name AS role_name,
         GROUP_CONCAT(permissions.name) AS permissions
       FROM page_memberships
       INNER JOIN pages ON pages.id = page_memberships.page_id
       INNER JOIN roles ON roles.id = page_memberships.role_id
       LEFT JOIN role_permissions ON role_permissions.role_id = roles.id
       LEFT JOIN permissions ON permissions.id = role_permissions.permission_id
       WHERE page_memberships.user_id = ? AND pages.slug = ?
       GROUP BY pages.id, roles.id`,
    )
    .bind(userId, slug)
    .first<PageMembership>();
}

export async function upsertPageMembership(
  db: D1Database,
  input: { pageSlug: string; pageName: string; email: string; roleName: string; nickname: string | null; now: string },
): Promise<void> {
  const pageId = crypto.randomUUID();
  const userId = crypto.randomUUID();

  await db
    .prepare(
      `INSERT INTO pages (id, name, slug, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
    )
    .bind(pageId, input.pageName, input.pageSlug, input.now, input.now)
    .run();

  const role = await db.prepare("SELECT id FROM roles WHERE name = ?").bind(input.roleName).first<{ id: string }>();
  if (!role) throw new Error("Role not found.");

  await db
    .prepare(
      `INSERT INTO users (id, email, role_id, name, nickname, country, created_at, updated_at)
       VALUES (?, ?, 'role_default', NULL, ?, NULL, ?, ?)
       ON CONFLICT(email) DO UPDATE SET nickname = excluded.nickname, updated_at = excluded.updated_at`,
    )
    .bind(userId, input.email, input.nickname, input.now, input.now)
    .run();

  await db
    .prepare(
      `INSERT INTO page_memberships (page_id, user_id, role_id, created_at, updated_at)
       SELECT pages.id, users.id, ?, ?, ?
       FROM pages, users
       WHERE pages.slug = ? AND users.email = ?
       ON CONFLICT(page_id, user_id) DO UPDATE SET role_id = excluded.role_id, updated_at = excluded.updated_at`,
    )
    .bind(role.id, input.now, input.now, input.pageSlug, input.email)
    .run();
}
