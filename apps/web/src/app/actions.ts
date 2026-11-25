"use server";

import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";
import { findStaffHome } from "@/lib/auth";

export async function login(_: string, form: FormData): Promise<string> {
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || typeof password !== "string") return "Lengkapi email dan kata sandi.";
  const client = await serverClient();
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) return "Gagal masuk. Periksa email dan kata sandi, lalu coba kembali.";
  const home = await findStaffHome(client, data.user.id);
  if (home) redirect(home);
  await client.auth.signOut({ scope: "local" });
  return "Profil staf belum tersedia. Hubungi admin toko.";
}

export async function logout() {
  const client = await serverClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw new Error("Gagal keluar. Silakan coba kembali.");
  redirect("/login");
}
