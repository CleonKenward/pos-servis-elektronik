import type { SupabaseClient } from "@supabase/supabase-js";

export function staffHome(role: unknown) {
  if (role === "ADMIN") return "/admin";
  if (role === "TECHNICIAN") return "/technician";
  return null;
}

export async function findStaffHome(client: SupabaseClient, userId: string) {
  const { data } = await client.from("users").select("role").eq("id", userId).maybeSingle();
  return staffHome(data?.role);
}

export function routeRedirect(path: string, home: ReturnType<typeof staffHome>) {
  if (!home) return path === "/login" ? null : "/login";
  if (path === home || path.startsWith(home + "/")) return null;
  return home;
}
