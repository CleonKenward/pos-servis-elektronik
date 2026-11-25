import { logout } from "@/app/actions";
import { Button } from "./ui/button";

export function StaffHome({ title }: { title: string }) {
  return <main className="panel">
    <h1>{title}</h1>
    <form action={logout} className="mt-6"><Button>Keluar</Button></form>
  </main>;
}
