"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";

const noChange = () => () => {};

/**
 * Lien de la page du logiciel vers l'inscription : le code du conseiller et l'origine, dans
 * l'adresse, suivent le visiteur. La page reste la même pour tous, en cache.
 */
export function SoftwareLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const search = useSyncExternalStore(
    noChange,
    () => window.location.search,
    () => "",
  );
  return (
    <Link href={`${href}${search}` as Route} prefetch={false} className={className}>
      {children}
    </Link>
  );
}
