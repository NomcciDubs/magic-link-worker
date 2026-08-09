CREATE TABLE roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE permissions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE role_permissions (
  role_id TEXT NOT NULL,
  permission_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role_id TEXT NOT NULL,
  name TEXT,
  nickname TEXT,
  country TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (role_id) REFERENCES roles(id)
);

CREATE INDEX users_role_id_idx ON users(role_id);

CREATE TABLE magic_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX magic_tokens_token_hash_idx ON magic_tokens(token_hash);
CREATE INDEX magic_tokens_user_id_idx ON magic_tokens(user_id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  session_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX sessions_session_hash_idx ON sessions(session_hash);
CREATE INDEX sessions_user_id_idx ON sessions(user_id);

INSERT INTO roles (id, name, created_at, updated_at) VALUES
  ('role_default', 'DEFAULT', '2026-08-09T00:00:00.000Z', '2026-08-09T00:00:00.000Z'),
  ('role_super_admin', 'SUPER_ADMIN', '2026-08-09T00:00:00.000Z', '2026-08-09T00:00:00.000Z');

INSERT INTO permissions (id, name, created_at) VALUES
  ('permission_all', '*', '2026-08-09T00:00:00.000Z');

INSERT INTO role_permissions (role_id, permission_id, created_at) VALUES
  ('role_super_admin', 'permission_all', '2026-08-09T00:00:00.000Z');
