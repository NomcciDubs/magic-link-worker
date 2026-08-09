ALTER TABLE magic_tokens ADD COLUMN page_id TEXT;
ALTER TABLE sessions ADD COLUMN page_id TEXT;

CREATE INDEX magic_tokens_page_id_idx ON magic_tokens(page_id);
CREATE INDEX sessions_page_id_idx ON sessions(page_id);

UPDATE magic_tokens SET used_at = created_at WHERE page_id IS NULL AND used_at IS NULL;
UPDATE sessions SET revoked_at = created_at WHERE page_id IS NULL AND revoked_at IS NULL;
