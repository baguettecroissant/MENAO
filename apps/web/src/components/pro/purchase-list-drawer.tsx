"use client";

import { ChevronRight, ShoppingCart } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Drawer } from "@/components/drawer";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.purchases;
const PurchaseListPanel = lazy(() =>
  import("./purchase-list").then((m) => ({ default: m.PurchaseListPanel })),
);

/** Ligne « Fournitures à commander » et son tiroir (F-421) : rien n'est lu avant l'ouverture. */
export function PurchaseListRow({
  href,
  hint,
  className = "",
}: {
  href: string;
  /** Sans précision : une ligne simple, comme « Plan métré ». */
  hint?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex w-full items-center gap-3 text-left hover:border-primary/40 ${focusRing} ${className}`}
      >
        {hint ? (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
            <ShoppingCart aria-hidden="true" className="size-[1.125rem]" />
          </span>
        ) : (
          <ShoppingCart aria-hidden="true" className="size-4 shrink-0 text-primary-strong" />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={hint ? "text-[0.9375rem] font-bold" : ""}>{t.title}</span>
          {hint && <span className="text-[0.8125rem] text-muted-foreground">{hint}</span>}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
      <Drawer side open={open} onClose={() => setOpen(false)} title={t.title} backLabel={t.close}>
        {open && (
          <Suspense
            fallback={
              <p role="status" className="text-sm text-muted-foreground">
                {t.loading}
              </p>
            }
          >
            <PurchaseListPanel href={href} />
          </Suspense>
        )}
      </Drawer>
    </>
  );
}
