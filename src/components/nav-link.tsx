"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const current = usePathname().startsWith(href);
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className="rounded-full px-3.5 py-1.5 font-medium whitespace-nowrap text-white outline-none hover:bg-white/15 focus-visible:ring-3 focus-visible:ring-[#ffd68a] aria-[current=page]:bg-white aria-[current=page]:text-[#1b2a6b]"
    >
      {children}
    </Link>
  );
}
