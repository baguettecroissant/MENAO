"use client";

import type { ConversationBlock, ConversationLock } from "@menao/core";
import { Ban, Ellipsis } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setConversationBlock } from "@/lib/messages/actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.messages;

/** Côté de la personne connectée : le particulier bloque un artisan, l'entreprise un client. */
export type BlockAudience = "client" | "artisan";

type BlockProps = {
  chantierId: string;
  otherName: string;
  audience: BlockAudience;
  /** Relecture de la conversation et de la liste ; par défaut, la page du serveur. */
  onChange?: () => void;
};

/** « Vous avez bloqué … », ou l'entreprise tout entière côté artisan. */
const blockedText = (audience: BlockAudience, name: string) =>
  audience === "artisan" ? t.block.company(name) : t.block.mine(name);

/** Envoi du blocage ou du déblocage, avec son erreur affichable. */
function useBlock(chantierId: string, onChange: (() => void) | undefined) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function set(blocked: boolean): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await reachServer(setConversationBlock(chantierId, blocked));
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return false;
    }
    if (onChange) onChange();
    else router.refresh();
    return true;
  }
  return { busy, error, set };
}

/** Confirmation « Bloquer … ? » (F-344) : ce que le blocage change, et ce qui continue. */
export function BlockDrawer({
  open,
  onClose,
  chantierId,
  otherName,
  audience,
  onChange,
}: BlockProps & { open: boolean; onClose: () => void }) {
  const { busy, error, set } = useBlock(chantierId, onChange);
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t.block.title(otherName)}
      backLabel={t.block.cancel}
    >
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-snug text-label">
        {t.block.effects[audience].map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button
          type="button"
          variant="danger"
          disabled={busy}
          onClick={async () => {
            if (await set(true)) onClose();
          }}
        >
          {t.block.confirm}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
          {t.block.cancel}
        </Button>
      </div>
    </Drawer>
  );
}

/** Menu « ⋯ » de l'en-tête de la conversation : bloquer la personne, ou la débloquer. */
export function ConversationMenu({ block, ...props }: BlockProps & { block: ConversationBlock }) {
  const [open, setOpen] = useState(false);
  const { busy, error, set } = useBlock(props.chantierId, props.onChange);
  if (!block.canBlock) return null;
  const trigger = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={t.block.menu}
      aria-haspopup="dialog"
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
    >
      <Ellipsis aria-hidden="true" className="size-5" />
    </button>
  );
  if (!block.byMe) {
    return (
      <>
        {trigger}
        <BlockDrawer {...props} open={open} onClose={() => setOpen(false)} />
      </>
    );
  }
  return (
    <>
      {trigger}
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={blockedText(props.audience, props.otherName)}
        backLabel={t.block.cancel}
      >
        {error && <Alert tone="error">{error}</Alert>}
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            if (await set(false)) setOpen(false);
          }}
        >
          {t.block.undo}
        </Button>
      </Drawer>
    </>
  );
}

/** Lien « Bloquer … » à côté du signalement d'un message. */
export function BlockLink({ otherName, onClick }: { otherName: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-danger hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
    >
      <Ban aria-hidden="true" className="size-4" />
      {t.block.action(otherName)}
    </button>
  );
}

/** Bas de la conversation quand l'écriture est fermée : raison, et « Débloquer » pour qui le peut. */
export function LockedNotice({
  lock,
  canUnblock,
  chantierId,
  otherName,
  audience,
  onChange,
}: BlockProps & { lock: NonNullable<ConversationLock>; canUnblock: boolean }) {
  const { busy, error, set } = useBlock(chantierId, onChange);
  const mine = lock === "bloque_par_moi";
  const text = mine
    ? blockedText(audience, otherName)
    : lock === "bloque"
      ? t.block.theirs
      : t.closed;
  return (
    <div
      data-dock=""
      className="sticky bottom-0 mt-auto flex flex-col gap-3 border-t border-border bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">{text}</p>
        {mine && canUnblock && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            disabled={busy}
            onClick={() => void set(false)}
          >
            {t.block.undo}
          </Button>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
