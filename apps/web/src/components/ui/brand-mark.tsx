import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      src="/icons/icon-192.png"
      alt=""
      width={192}
      height={192}
      unoptimized
      className={cn("size-10 shrink-0 rounded-xl object-cover", className)}
    />
  );
}
