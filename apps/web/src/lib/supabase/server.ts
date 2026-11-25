import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";

// Untuk Server Actions yang dapat menulis cookie sesi.
export async function serverClient() {
  const store = await cookies();
  const { url, key } = supabaseConfig();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (updates) => {
        for (const { name, value, options } of updates) store.set(name, value, options);
      },
    },
  });
}
