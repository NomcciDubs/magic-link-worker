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
