"use client";

import { guessChatLot } from "@menao/core";
import { Plus, Trash2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Alert, Button, Field, inputClasses, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { addTenderPost, removeTenderPost } from "@/lib/artisan/tender-actions";

const t = fr.pro.tenders.addPost;
const units = Object.entries(fr.pro.quote.units);
const EMPTY = { lot: "", designation: "", quantity: "", unit: "u", price: "" };

/**
 * « Ajouter un poste » dans un DPGF reçu (F-388) : ce que l'architecte a oublié entre dans le lot,
 * avec le prix de l'artisan ou celui que MENAO propose.
 */
export function TenderAddPost({
  tenderId,
  lots,
  lot,
  found,
}: {
  tenderId: string;
  lots: { key: string; name: string }[];
  /** Lot affiché : proposé d'office. */
  lot: string | null;
  /** Ouvrage mesuré sur les plans et absent du DPGF : la fiche s'ouvre remplie. */
  found?: { designation: string; quantity: string; unit: string };
}) {
  // Une fiche par ouvrage oublié sur la même page : chaque champ a son identifiant.
  const id = useId();
  const [open, setOpen] = useState(false);
  const [post, setPost] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const set = (field: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setPost((p) => ({ ...p, [field]: e.target.value }));

  function add() {
    setError(null);
    startAdding(async () => {
      const reply = await addTenderPost({ tenderId, ...post, lot: post.lot || null });
      if (reply.error) setError(reply.error);
      else setOpen(false);
    });
  }

  function show() {
    const guess =
      found &&
      guessChatLot(
        [found.designation],
        lots.map((l) => l.key),
      );
    setPost({ ...EMPTY, ...found, lot: guess ?? lot ?? lots[0]?.key ?? "" });
    setError(null);
    setOpen(true);
  }

  return (
    <>
      {found ? (
        <Button type="button" variant="secondary" size="sm" block={false} onClick={show}>
          {t.found}
        </Button>
      ) : (
        <button
          type="button"
          onClick={show}
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary-strong"
        >
          <Plus aria-hidden="true" className="size-4" />
          {t.open}
        </button>
      )}
      <Drawer open={open} onClose={() => setOpen(false)} title={t.open} backLabel={t.cancel}>
        {/* Pas de <form> : le tableau du DPGF en est déjà un, et « Entrée » ne doit pas l'envoyer. */}
        <div
          role="group"
          aria-label={t.open}
          className="flex flex-1 flex-col gap-4"
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
            e.preventDefault();
            add();
          }}
        >
          {lots.length > 1 && (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {t.lot}
              <select
                value={post.lot}
                onChange={set("lot")}
                className={`${inputClasses} font-normal`}
              >
                {lots.map((l) => (
                  <option key={l.key} value={l.key}>
                    {l.name || l.key}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Field
            label={t.designation}
            id={`${id}-designation`}
            name="designation"
            maxLength={500}
            value={post.designation}
            onChange={set("designation")}
          />
          <div className="grid grid-cols-2 gap-4">
            <Field
              label={t.quantity}
              id={`${id}-quantity`}
              name="quantity"
              inputMode="decimal"
              value={post.quantity}
              onChange={set("quantity")}
            />
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {t.unit}
              <select
                value={post.unit}
                onChange={set("unit")}
                className={`${inputClasses} font-normal`}
              >
                {units.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Field
            label={t.price}
            id={`${id}-price`}
            name="price"
            inputMode="decimal"
            hint={t.priceHint}
            value={post.price}
            onChange={set("price")}
          />
          <DrawerFooter>
            <div className="flex flex-col gap-2.5">
              {error && <Alert tone="error">{error}</Alert>}
              <Button type="button" disabled={adding} onClick={add}>
                {adding ? t.adding : t.submit}
              </Button>
            </div>
          </DrawerFooter>
        </div>
      </Drawer>
    </>
  );
}

/** Marque d'un poste ajouté, et le retirer. */
export function TenderAddedPost({
  tenderId,
  lineId,
  name,
}: {
  tenderId: string;
  lineId: string;
  name: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [removing, startRemoving] = useTransition();
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <StatusBadge tone="primary">{t.badge}</StatusBadge>
      <button
        type="button"
        aria-label={t.remove(name)}
        title={t.remove(name)}
        disabled={removing}
        onClick={() =>
          startRemoving(async () => {
            setError((await removeTenderPost(tenderId, lineId)).error ?? null);
          })
        }
        className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger disabled:opacity-50"
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}
