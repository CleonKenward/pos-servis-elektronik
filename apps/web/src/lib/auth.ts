import type { SupabaseClient } from "@supabase/supabase-js";

export type StaffRole = "ADMIN" | "TECHNICIAN";

export function staffHome(role: unknown) {
  if (role === "ADMIN") return "/admin";
  if (role === "TECHNICIAN") return "/technician";
  return null;
}

export async function findStaffRole(client: SupabaseClient, userId: string): Promise<StaffRole | null> {
  const { data } = await client.from("users").select("role").eq("id", userId).maybeSingle();
  if (data?.role === "ADMIN" || data?.role === "TECHNICIAN") return data.role;
  return null;
}

export async function findStaffHome(client: SupabaseClient, userId: string) {
  return staffHome(await findStaffRole(client, userId));
}

export function routeRedirect(path: string, home: ReturnType<typeof staffHome>) {
  if (!home) return path === "/login" ? null : "/login";
  if (path === home || path.startsWith(home + "/")) return null;
  return home;
}
