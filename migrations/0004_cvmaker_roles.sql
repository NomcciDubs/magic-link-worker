INSERT INTO roles (id, name, created_at, updated_at)
VALUES
  ('role_friend', 'FRIEND', '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z')
ON CONFLICT(name) DO UPDATE SET updated_at = excluded.updated_at;

INSERT INTO pages (id, name, slug, created_at, updated_at)
VALUES
  ('page_cvmaker', 'CVMaker', 'cvmaker', '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z')
ON CONFLICT(slug) DO UPDATE SET
  name = excluded.name,
  updated_at = excluded.updated_at;

INSERT INTO users (id, email, role_id, name, nickname, country, created_at, updated_at)
VALUES
  ('user_hospondres23', 'hospondres23@gmail.com', 'role_default', NULL, 'Nomcci', NULL, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z')
ON CONFLICT(email) DO UPDATE SET
  nickname = excluded.nickname,
  updated_at = excluded.updated_at;

INSERT INTO page_memberships (page_id, user_id, role_id, created_at, updated_at)
SELECT pages.id, users.id, roles.id, '2026-08-28T00:00:00.000Z', '2026-08-28T00:00:00.000Z'
FROM pages, users, roles
WHERE pages.slug = 'cvmaker'
  AND users.email = 'hospondres23@gmail.com'
  AND roles.name = 'SUPER_ADMIN'
ON CONFLICT(page_id, user_id) DO UPDATE SET
  role_id = excluded.role_id,
  updated_at = excluded.updated_at;
