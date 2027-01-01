"use client";

import { Feather } from "lucide-react";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { askWord, hideWord, leadBravo } from "@/lib/commercial/agenda-actions";
import type { GuestWord } from "@/lib/commercial/views/livre";
import { hand } from "@/lib/fonts-hand";
import { reachServer } from "@/lib/reach-server";
import { sireneDisplayName } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { COMMERCIAL_KEY } from "@/lib/commercial/queries";
import { useAdvisor } from "./advisor";
import { Sheet, Tag, toast } from "./kit";
import { sentence } from "./people";

const t = fr.advisor.guestbook;

/** Les pages du livre, en papier ligné. `hide` : le conseiller masque un de ses mots. */
export function Words({ words, hide = false }: { words: GuestWord[]; hide?: boolean }) {
  const { demo } = useAdvisor();
  const queryClient = useQueryClient();
  const [gone, setGone] = useState<string[]>([]);
  async function remove(id: string) {
    setGone((list) => [...list, id]);
    if (demo) return toast(t.hidden);
    const done = await reachServer(hideWord(id));
    if (!done.ok) {
      setGone((list) => list.filter((x) => x !== id));
      return toast(done.error, { error: true });
    }
    toast(t.hidden);
    await queryClient.invalidateQueries({ queryKey: COMMERCIAL_KEY });
  }
  return words
    .filter((word) => !gone.includes(word.id))
    .map((word) => (
      <article key={word.id} className={`gold ${hand.variable}`}>
        {word.new && <Tag tone="b">{t.isNew}</Tag>}
        <p>{word.body}</p>
        <footer>
          {sentence(
            word.author ?? (word.kind === "bravo" ? t.from : null),
            sireneDisplayName(word.company) || null,
            word.for ? t.for(word.for) : null,
          )}
          {hide && word.kind === "mot" && (
            <button type="button" className="lnk" onClick={() => void remove(word.id)}>
              {t.hide}
            </button>
          )}
        </footer>
      </article>
    ));
}

type Artisan = { id: string; name: string; city: string | null; phone: string | null };

/** Demander un mot : on choisit l'artisan, le message est déjà écrit. */
export function AskSheet({ artisans, onClose }: { artisans: Artisan[]; onClose: () => void }) {
  const me = useAdvisor();
  const [ready, setReady] = useState<{ name: string; phone: string | null; body: string } | null>(
    null,
  );
  const [pending, setPending] = useState<string | null>(null);
  async function choose(a: Artisan) {
    const name = sireneDisplayName(a.name);
    const write = (url: string) =>
      setReady({
        name,
        phone: a.phone,
        body: t.message({ first: null, advisor: me.firstName, url }),
      });
    if (me.demo) return write("menao.fr/mot/exemple");
    setPending(a.id);
    const done = await reachServer(askWord(a.id));
    setPending(null);
    if (!done.ok) return toast(done.error, { error: true });
    write(done.url);
  }
  return (
    <Sheet title={ready ? t.ready(ready.name) : t.choose} onClose={onClose}>
      {ready ? (
        <>
          <p className="card pad">{ready.body}</p>
          {ready.phone && (
            <a
              href={`sms:${ready.phone}?&body=${encodeURIComponent(ready.body)}`}
              className="btn p big"
              onClick={onClose}
            >
              {t.send}
            </a>
          )}
          <button
            type="button"
            className="btn w"
            onClick={() => {
              void navigator.clipboard.writeText(ready.body).then(() => toast(t.copied));
            }}
          >
            {t.copy}
          </button>
        </>
      ) : artisans.length === 0 ? (
        <p className="muted">{t.noArtisan}</p>
      ) : (
        <>
          <p className="muted">{t.receives(me.firstName)}</p>
          <div className="card">
            {artisans.map((a) => (
              <button
                key={a.id}
                type="button"
                className="row"
                disabled={pending !== null}
                onClick={() => void choose(a)}
              >
                <span className="t">
                  <b>{sireneDisplayName(a.name)}</b>
                  {a.city && <span>{sireneDisplayName(a.city)}</span>}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** Un bravo du responsable, écrit dans le livre du conseiller. */
export function BravoSheet({
  members,
  first,
  onClose,
}: {
  members: { id: string; name: string; firstName: string }[];
  first?: string;
  onClose: () => void;
}) {
  const { demo } = useAdvisor();
  const queryClient = useQueryClient();
  const l = fr.advisor.lead;
  const start = members.find((m) => m.id === first) ?? members[0];
  const [to, setTo] = useState(start?.id ?? "");
  const [body, setBody] = useState(start ? l.bravoDefault(start.firstName) : "");
  const [pending, setPending] = useState(false);
  async function send() {
    if (body.trim().length < 2) return;
    if (!demo) {
      setPending(true);
      const done = await reachServer(leadBravo(to, body.trim()));
      setPending(false);
      if (!done.ok) return toast(done.error, { error: true });
      await queryClient.invalidateQueries({ queryKey: COMMERCIAL_KEY });
    }
    onClose();
    toast(l.written);
  }
  return (
    <Sheet title={l.bravo} onClose={onClose}>
      <div className="chips wrap">
        {members.map((m) => (
          <button
            key={m.id}
            type="button"
            className="chip"
            aria-pressed={m.id === to}
            onClick={() => {
              setTo(m.id);
              // Un texte déjà personnalisé reste tel quel.
              if (members.some((x) => body === l.bravoDefault(x.firstName))) {
                setBody(l.bravoDefault(m.firstName));
              }
            }}
          >
            {m.name}
          </button>
        ))}
      </div>
      <label className="field area">
        <textarea
          rows={4}
          maxLength={400}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-label={l.bravoLabel}
        />
      </label>
      <button type="button" className="btn p big" disabled={pending} onClick={() => void send()}>
        <Feather aria-hidden="true" className="i" />
        {l.bravoSend}
      </button>
    </Sheet>
  );
}
