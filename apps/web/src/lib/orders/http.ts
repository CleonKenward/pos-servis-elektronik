import { findStaffRole, type StaffRole } from "../auth";
import { serverClient } from "../supabase/server";

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

const noStore = { "Cache-Control": "private, no-store" };

export function apiData(data: unknown, status = 200): Response {
  return Response.json({ data }, { status, headers: noStore });
}

export async function apiRoute(operation: () => Promise<Response>): Promise<Response> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ error: { code: error.code, message: error.message } }, {
        status: error.status,
        headers: noStore,
      });
    }
    console.error("Gagal memproses API servis", error instanceof Error ? error.message : error);
    return Response.json({ error: { code: "INTERNAL_ERROR", message: "Layanan sedang bermasalah. Coba lagi nanti." } }, {
      status: 500,
      headers: noStore,
    });
  }
}

export async function requireStaff(roles?: readonly StaffRole[]) {
  const client = await serverClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (!user) {
    if (error && (error.status === 0 || (error.status ?? 0) >= 500)) {
      throw new Error("Gagal memeriksa sesi Supabase.");
    }
    throw new ApiError(401, "UNAUTHORIZED", "Silakan masuk sebagai staf.");
  }

  const role = await findStaffRole(client, user.id);
  if (!role || (roles && !roles.includes(role))) {
    throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses untuk tindakan ini.");
  }
  return { id: user.id, role };
}

export function parseOrderId(id: string): string {
  if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
    throw new ApiError(404, "NOT_FOUND", "Order servis tidak ditemukan.");
  }
  return id;
}

export function parseTrackingToken(token: string): string {
  if (!/^(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(token)) {
    throw new ApiError(404, "NOT_FOUND", "Tiket servis tidak ditemukan.");
  }
  return token;
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "INVALID_INPUT", "Kirim data dalam format objek JSON.");
  }
  return body as Record<string, unknown>;
}
