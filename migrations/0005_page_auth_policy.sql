ALTER TABLE pages ADD COLUMN allow_public_signup INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pages ADD COLUMN allowed_email_domains TEXT;
ALTER TABLE pages ADD COLUMN post_login_url TEXT;

UPDATE pages
SET
  allow_public_signup = 1,
  allowed_email_domains = 'gmail.com,hotmail.com',
  post_login_url = 'https://cvmaker.nomcci.com/'
WHERE slug = 'cvmaker';
