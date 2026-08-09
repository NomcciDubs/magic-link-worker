export interface User {
  id: string;
  email: string;
  role_id: string;
  name: string | null;
  nickname: string | null;
  country: string | null;
  created_at: string;
  updated_at: string;
}
