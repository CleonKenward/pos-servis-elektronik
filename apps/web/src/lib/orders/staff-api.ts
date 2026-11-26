"use client";

import { useEffect, useState } from "react";

export class StaffApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}

export async function staffRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || !("data" in body)) {
    throw new StaffApiError(body?.error?.message || "Permintaan gagal. Coba lagi.", response.status, body?.error?.code);
  }
  return body.data as T;
}

export function sendJson<T>(path: string, method: "POST" | "PATCH", body: unknown) {
  return staffRequest<T>(path, {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export function useStaffResource<T>(path: string, revision: number) {
  const [result, setResult] = useState<{ path: string; revision: number; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    void staffRequest<T>(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ path, revision, data }); },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ path, revision, error: error instanceof Error ? error.message : "Data gagal dimuat." });
        }
      },
    );
    return () => controller.abort();
  }, [path, revision]);
  return result?.path === path ? result : undefined;
}
