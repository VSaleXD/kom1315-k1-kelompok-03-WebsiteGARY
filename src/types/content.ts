export type Game = {
  id: string;
  title: string;
  genre: string;
  description: string;
  color: string;
  image_url: string;
  game_url: string;
};

export type Resource = {
  id: string;
  title: string;
  description: string;
  category: string;
  file_url: string;
  kind: "material" | "documentation";
};

export type Role = "member" | "pengurus" | "admin";

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  created_at: string;
};

export type AuditLog = {
  id: number;
  created_at: string;
  actor_email: string | null;
  action: string;
  target_table: string | null;
  target_id: string | null;
  detail: Record<string, unknown>;
};
