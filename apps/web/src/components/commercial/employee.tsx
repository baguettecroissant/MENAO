"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { EMPLOYEE_RESULTS } from "@/components/app-shell/nav-config";

const EmployeeContext = createContext(false);

/** Conseiller salarié (F-484, ADR 0645) : ses écrans ne parlent ni de primes ni de factures. */
export function EmployeeProvider({
  employee,
  children,
}: {
  employee: boolean;
  children: ReactNode;
}) {
  return <EmployeeContext value={employee}>{children}</EmployeeContext>;
}

export const useEmployee = () => useContext(EmployeeContext);

/** Écran d'argent des indépendants, ouvert par un salarié (ancien lien) : ses résultats. */
export function EmployeeRedirect() {
  const router = useRouter();
  useEffect(() => router.replace(EMPLOYEE_RESULTS as Route), [router]);
  return <PageLoading />;
}
