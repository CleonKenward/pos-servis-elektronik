import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";

export const workspaceCard = "min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6";
export const workspaceField = "min-h-12 w-full rounded-xl border border-[#788a77] bg-background px-3 py-2.5 text-base text-foreground placeholder:text-muted-foreground";
export const secondaryButton = "border border-[#788a77] bg-card text-primary hover:bg-muted";
export const backLink = "mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-primary hover:underline";

export function WorkspaceSectionHeading({ id, icon, children }: {
  id?: string;
  icon: IconName;
  children: ReactNode;
}) {
  return <div className="flex items-center gap-3">
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#e8efe5] text-primary">
      <Icon name={icon} className="size-[18px]" />
    </span>
    <h2 id={id} className="text-base font-bold leading-tight text-foreground">{children}</h2>
  </div>;
}
