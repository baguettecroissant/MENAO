"use client";

import { useState } from "react";
import { Drawer } from "@/components/drawer";
import { reprise } from "@/i18n/reprise";
import type { DataImport } from "@/lib/artisan/data-import";
import { resetRunner } from "@/lib/artisan/data-import-runner";
import { cancelImport } from "@/lib/artisan/data-import-take";
import { useImport } from "./import-kit";

const t = reprise.cancel;

/** « Annuler cette reprise ? » : tout ce que MENAO a ajouté part d'un bloc. */
export function CancelDrawer({
  target,
  onClose,
}: {
  target: DataImport | null;
  onClose: () => void;
}) {
  const { ctx, go, say } = useImport();
  const [pending, setPending] = useState(false);
  async function confirm() {
    if (!target) return;
    setPending(true);
    const kept = await cancelImport(ctx, target.id).catch(() => null);
    setPending(false);
    if (!kept) return say(reprise.failed);
    resetRunner();
    onClose();
    go("origine");
    const found = reprise.done.found;
    const parts = (["clients", "prix", "devis"] as const).flatMap((k) =>
      kept[k] ? [found[k](kept[k])] : [],
    );
    say(parts.length ? t.kept(parts) : t.done);
  }
  return (
    <Drawer open={target !== null} onClose={onClose} title={t.title} backLabel={reprise.close}>
      <div className="grp wide">
        <p className="muted">{t.text}</p>
        <button type="button" className="btn p big full" onClick={onClose} disabled={pending}>
          {t.keep}
        </button>
        <button type="button" className="btn w big full" onClick={confirm} disabled={pending}>
          {t.confirm}
        </button>
      </div>
    </Drawer>
  );
}
