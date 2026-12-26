"use client";

import { FileText, Plus, ScanSearch } from "lucide-react";
import { useState, useTransition } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { PlanPicker, usePlanPicker } from "@/components/pro/plan-picker";
import { ReadingScreen } from "@/components/pro/reading-screen";
import { usePlanReading } from "@/components/pro/use-plan-reading";
import { Alert, Button, FieldError } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { type PlanPages, readMorePlansInBrowser } from "@/lib/artisan/plan-reading-client";
import { addPlanFiles, dropUnreadPlans } from "@/lib/artisan/tender-actions";
import { type PlanPreparation, uploadPlans } from "@/lib/upload/plan-upload";

const d = fr.pro.tenders.plan.dossier;

/**
 * Ce que MENAO n'a pas encore lu d'un dossier de plans (F-392, ADR 0561) : un plan ajouté dont la
 * lecture n'a pas abouti, ou les dernières pages d'un long dossier. Rien ne s'affiche sinon.
 */
export function PlanUnread({
  tenderId,
  unread,
  pages,
}: {
  tenderId: string;
  /** Noms des plans déposés mais pas lus. */
  unread: string[];
  pages: PlanPages;
}) {
  const reading = usePlanReading();
  const [dropping, startDrop] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (unread.length === 0 && pages.left === 0) return null;
  const busy = reading.reading || dropping;
  return (
    <section
      aria-label={d.unreadLabel}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-3.5 shadow-card sm:flex-row sm:items-center sm:px-5"
    >
      {reading.reading && <ReadingScreen kind="plan" {...reading.progress} />}
      <span className="flex min-w-0 flex-1 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong"
        >
          {unread.length ? <FileText className="size-4" /> : <ScanSearch className="size-4" />}
        </span>
        <span className="flex min-w-0 flex-col">
          <b className="text-[0.9375rem] leading-snug break-words">
            {unread.length ? d.unread(unread) : d.partial(pages.read, pages.total)}
          </b>
          <span className="text-sm text-muted-foreground">
            {unread.length ? d.unreadText : d.partialText(pages.left)}
          </span>
          {error && <FieldError>{error}</FieldError>}
        </span>
      </span>
      <span className="flex flex-wrap gap-2 max-sm:pl-12">
        {unread.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            block={false}
            disabled={busy}
            onClick={() =>
              startDrop(async () => setError((await dropUnreadPlans(tenderId)).error ?? null))
            }
          >
            {d.drop(unread.length)}
          </Button>
        )}
        <Button
          type="button"
          block={false}
          disabled={busy}
          onClick={() =>
            reading.read(
              (options) => readMorePlansInBrowser(tenderId, unread.length ? null : pages, options),
              unread.length ? undefined : pages,
            )
          }
        >
          {unread.length ? d.readUnread(unread.length) : d.readRest(pages.left)}
        </Button>
      </span>
    </section>
  );
}

/** « Ajouter un plan » : à côté des plans déposés ; le relevé et ses corrections restent (F-392). */
export function AddPlanButton({
  tenderId,
  artisanId,
  room,
}: {
  tenderId: string;
  artisanId: string;
  /** Plans qu'on peut encore ajouter. */
  room: number;
}) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [preparing, setPreparing] = useState<PlanPreparation | null>(null);
  const picker = usePlanPicker(room);
  const reading = usePlanReading();
  if (room === 0) return null;

  async function submit() {
    picker.setError(null);
    setSending(true);
    const upload = await uploadPlans(artisanId, picker.files, picker.ready, setPreparing);
    setPreparing(null);
    const saved = "error" in upload ? upload : await addPlanFiles(tenderId, upload.files);
    setSending(false);
    if (saved.error !== undefined) {
      if ("files" in upload) await upload.discard();
      picker.setError(saved.error);
      return;
    }
    picker.clear();
    setOpen(false);
    reading.read((options) => readMorePlansInBrowser(tenderId, null, options));
  }

  return (
    <>
      {(sending || reading.reading) && (
        <ReadingScreen
          kind="plan"
          uploading={sending}
          preparing={preparing}
          {...reading.progress}
        />
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-pill px-3 text-sm font-semibold text-primary-strong hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <Plus aria-hidden="true" className="size-4" />
        {d.add}
      </button>
      <Drawer
        open={open && !sending}
        onClose={() => setOpen(false)}
        title={d.addTitle}
        backLabel={d.close}
      >
        <p className="text-sm text-muted-foreground">{d.addText}</p>
        <PlanPicker picker={picker} />
        {picker.error && <Alert tone="error">{picker.error}</Alert>}
        <DrawerFooter>
          <Button
            type="button"
            disabled={picker.files.length === 0 || sending}
            onClick={() => void submit()}
          >
            {d.readAdded(picker.files.length)}
          </Button>
        </DrawerFooter>
      </Drawer>
    </>
  );
}
