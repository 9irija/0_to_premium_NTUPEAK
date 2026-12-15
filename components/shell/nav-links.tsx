"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1 text-sm">
      {items.map((i) => {
        const root = i.href.split("/").length === 2;
        const active = root ? path === i.href : path === i.href || path.startsWith(`${i.href}/`);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1.5 hover:bg-canvas",
              active ? "bg-brand-50 font-medium text-brand-700" : "text-ink-muted",
            )}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
