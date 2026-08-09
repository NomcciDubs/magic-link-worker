import { findPageMembershipByUserIdAndSlug } from "../repositories/page-repository";
import { normalizeSlug } from "../utils/slug";

interface PageAccess {
  id: string;
  name: string;
  slug: string;
  role: string;
  permissions: string[];
}

export async function getUserPageAccessBySlug(env: Env, userId: string, pageSlug: string): Promise<PageAccess | null> {
  const normalizedSlug = normalizeSlug(pageSlug);

  if (!normalizedSlug) {
    return null;
  }

  const page = await findPageMembershipByUserIdAndSlug(env.DB, userId, normalizedSlug);

  if (!page) {
    return null;
  }

  return {
    id: page.page_id,
    name: page.page_name,
    slug: page.page_slug,
    role: page.role_name,
    permissions: page.permissions?.split(",") ?? [],
  };
}
