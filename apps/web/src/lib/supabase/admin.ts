import "server-only";
import { createClient } from "@supabase/supabase-js";

export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Lengkapi konfigurasi Supabase server di apps/web/.env.local.");

  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
