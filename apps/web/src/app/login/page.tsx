"use client";

import { useActionState } from "react";
import { login } from "../actions";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, "");
  return <main className="panel">
    <h1>Masuk sebagai staf</h1>
    <form action={action} className="mt-7 grid gap-5">
      <label>Email<input type="email" name="email" autoComplete="username" required /></label>
      <label>Kata sandi<input type="password" name="password" autoComplete="current-password" required /></label>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <Button disabled={pending}>{pending ? "Memeriksa…" : "Masuk"}</Button>
    </form>
  </main>;
}
