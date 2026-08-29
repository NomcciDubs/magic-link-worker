export interface MagicToken {
  id: string;
  user_id: string;
  page_id: string;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export interface MagicTokenWithPage extends MagicToken {
  page_name: string;
  page_slug: string;
  page_post_login_url: string | null;
}

export interface Session {
  id: string;
  user_id: string;
  page_id: string;
  session_hash: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface SessionWithUser extends Session {
  email: string;
  name: string | null;
  nickname: string | null;
  country: string | null;
}
