"use client";

import {
  addressFromText,
  appendDictation,
  LETTER_MAX,
  LETTER_RECIPIENT_MAX,
  LETTER_SUBJECT_MAX,
  parisToday,
  type Letter,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { useProSpace } from "@/components/pro/app/space-context";
import { DictationButton } from "@/components/project/dictation-button";
import { Alert, Button, Field, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { lettersKey, saveLetter } from "@/lib/artisan/letters-data";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.letters;
const DICTATION = { ...fr.pro.notes.dictation, ...t.dictation };
const LABEL = "text-sm font-medium text-foreground in-[.app-nette]:font-semibold";

/** Écrire un courrier ou le corriger (F-489) : MENAO pose l'en-tête, le lieu et la signature. */
export function LetterForm({
  letter,
  onClose,
  onSaved,
}: {
  letter: Letter | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { artisanId } = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const ids = useId();
  const [values, setValues] = useState({
    recipient: letter?.recipient ?? "",
    address: (letter?.address ?? []).join("\n"),
    subject: letter?.subject ?? "",
    body: letter?.body ?? "",
    dated: letter?.dated ?? parisToday(new Date()),
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const filled = [values.recipient, values.subject, values.body].every((v) => v.trim());

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!filled || saving) return;
    setSaving(true);
    setError(null);
    const saved = await saveLetter(supabase, {
      id: letter?.id ?? null,
      recipient: values.recipient,
      address: addressFromText(values.address),
      subject: values.subject,
      body: values.body,
      dated: values.dated,
      chantierId: letter?.chantierId ?? null,
      clientId: letter?.clientId ?? null,
    }).catch(() => ({ error: fr.errors.generic }));
    if ("error" in saved) {
      setSaving(false);
      return setError(saved.error);
    }
    await queryClient.invalidateQueries({ queryKey: lettersKey(artisanId) });
    onSaved(saved.id);
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={letter ? t.editTitle : t.newTitle}
      backLabel={fr.appShell.close}
      side="wide"
      keepText
    >
      <form onSubmit={(e) => void save(e)} className="flex flex-1 flex-col gap-5">
        <Field
          label={t.recipient}
          name={`${ids}nom`}
          value={values.recipient}
          onChange={set("recipient")}
          placeholder={t.recipientHint}
          maxLength={LETTER_RECIPIENT_MAX}
          autoComplete="off"
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${ids}adresse`} className={LABEL}>
            {t.address}
          </label>
          <textarea
            id={`${ids}adresse`}
            rows={2}
            value={values.address}
            onChange={set("address")}
            placeholder={t.addressHint}
            className={`${inputClasses} py-3`}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-[1fr_11rem]">
          <Field
            label={t.subject}
            name={`${ids}objet`}
            value={values.subject}
            onChange={set("subject")}
            maxLength={LETTER_SUBJECT_MAX}
            autoComplete="off"
          />
          <Field
            label={t.dated}
            name={`${ids}date`}
            type="date"
            required
            value={values.dated}
            onChange={set("dated")}
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${ids}texte`} className={LABEL}>
              {t.body}
            </label>
            <DictationButton
              look="field"
              labels={DICTATION}
              onError={setError}
              onText={(said) => setValues((v) => ({ ...v, body: appendDictation(v.body, said) }))}
            />
          </div>
          <textarea
            id={`${ids}texte`}
            value={values.body}
            onChange={set("body")}
            placeholder={t.bodyHint}
            maxLength={LETTER_MAX}
            className={`${inputClasses} min-h-72 flex-1 resize-y py-3 leading-relaxed`}
          />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <DrawerFooter>
          <Button type="submit" size="lg" disabled={!filled || saving}>
            {saving ? t.saving : t.save}
          </Button>
        </DrawerFooter>
      </form>
    </Drawer>
  );
}
