export interface Page {
  id: string;
  name: string;
  slug: string;
  allow_public_signup: number;
  allowed_email_domains: string | null;
  post_login_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface PageMembership {
  page_id: string;
  page_name: string;
  page_slug: string;
  role_name: string;
  permissions: string | null;
}
