"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Enlace del menú. Marca la sección en la que se está. */
export function NavLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <Link href={href} className={className}
      aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
      {children}
    </Link>
  );
}
