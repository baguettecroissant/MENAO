"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { fr } from "@/i18n/fr";
import { seeGuestbook } from "@/lib/commercial/agenda-actions";
import { commercialQuery } from "@/lib/commercial/queries";
import { useAdvisor } from "../advisor";
import { AskSheet, Words } from "../book";
import { Back, Head, Page, Tag } from "../kit";
import { Closed } from "./home-screen";

const t = fr.advisor.guestbook;

/** Livre d'or (F-514) : ce que les artisans disent du conseiller, et de quoi en demander. */
export function GuestbookScreen() {
  const { demo } = useAdvisor();
  const { data: view } = useQuery(commercialQuery("livre-dor"));
  const [asking, setAsking] = useState(false);
  const seen = useRef(false);
  const fresh = view?.words.some((w) => w.new) ?? false;
  useEffect(() => {
    if (!fresh || seen.current || demo) return;
    seen.current = true;
    void seeGuestbook().catch(() => undefined);
  }, [fresh, demo]);
  if (!view) return <PageLoading />;
  if (!view.active) return <Closed commercial={view.commercial} />;
  return (
    <Page>
      <Back href="/commercial/resultats" />
      <Head title={t.title} small={t.small} />
      <div className="g3 grp">
        <Words words={view.words} hide />
        <div className="card pad grp">
          <b className="name">{view.words.length ? t.ask : t.empty}</b>
          <p className="muted">{t.askHint}</p>
          {view.waiting > 0 && <p className="muted">{t.waiting(view.waiting)}</p>}
          <button type="button" className="btn p" onClick={() => setAsking(true)}>
            {t.choose}
          </button>
        </div>
      </div>
      {asking && <AskSheet artisans={view.artisans} onClose={() => setAsking(false)} />}
    </Page>
  );
}

/** Artisans ambassadeurs : une idée montrée telle quelle, sans rien promettre. */
export function AmbassadorsScreen() {
  const a = fr.advisor.ambassadors;
  return (
    <Page>
      <Back href="/commercial/resultats" />
      <Head title={a.title} />
      <p>
        <Tag tone="o">{a.tag}</Tag>
      </p>
      <p style={{ maxWidth: "44rem" }}>{a.text}</p>
      <div className="g3 grp">
        {a.cards.map((c) => (
          <article key={c.photo} className="card">
            <span
              className="pic wide"
              style={{ backgroundImage: `url(/images/metiers/${c.photo}.webp)` }}
            />
            <div className="pad">
              <Tag>{a.example}</Tag>
              <p className="quote">« {c.quote} »</p>
              <p className="muted">{c.who}</p>
            </div>
          </article>
        ))}
      </div>
      <p className="muted">{a.note}</p>
    </Page>
  );
}
