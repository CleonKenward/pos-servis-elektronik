import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { findStaffHome, routeRedirect } from "@/lib/auth";
import { supabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const { url, key } = supabaseConfig();
  const pending: { name: string; value: string; options: CookieOptions }[] = [];
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (updates) => {
        for (const cookie of updates) request.cookies.set(cookie.name, cookie.value);
        pending.push(...updates);
      },
    },
  });
  const { data: { user } } = await client.auth.getUser();
  const home = user && await findStaffHome(client, user.id);
  const destination = routeRedirect(request.nextUrl.pathname, home);
  const response = destination
    ? NextResponse.redirect(new URL(destination, request.url))
    : NextResponse.next({ request });
  for (const { name, value, options } of pending) response.cookies.set(name, value, options);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/", "/login", "/admin/:path*", "/technician/:path*"] };
