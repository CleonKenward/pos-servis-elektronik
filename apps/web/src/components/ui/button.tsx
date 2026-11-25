import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Button({ className, ...props }: ComponentProps<"button">) {
  return <button className={cn(
    "min-h-11 rounded-md bg-primary px-5 font-semibold text-primary-foreground hover:brightness-90 focus-visible:outline-offset-2 disabled:opacity-60",
    className
  )} {...props} />;
}
