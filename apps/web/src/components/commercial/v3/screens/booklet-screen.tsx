"use client";

import {
  emailMessageUrl,
  prospectTradeCodes,
  sireneDisplayName,
  smsMessageUrl,
  whatsAppMessageUrl,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Copy, Send } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import type { BookletPerson } from "@/lib/commercial/views/presentation";
import { formatDayTimeInline } from "@/lib/format";
import { useActs } from "../acts";
import { useAdvisor } from "../advisor";
import { Booklet } from "../booklet";
import { Back, Chip, H2, Head, Page, Sheet, Tag, toast } from "../kit";
import { capital, fileOf, type Person } from "../people";
import { PersonSearch } from "../sheets";
import { useOpen } from "../use-open";
import { Closed } from "./home-screen";

const t = fr.advisor.booklet;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Channel = "sms" | "whatsapp" | "email";

const keyOf = (p: { prospectId: string | null; artisanId: string | null }) =>
  p.artisanId ?? p.prospectId ?? "";

/** La présentation (F-514) : choisir l'artisan, relire le livret, l'envoyer. */
export function BookletScreen() {
  const me = useAdvisor();
  const acts = useActs();
  const go = useOpen();
  const search = useSearchParams();
  const { data: view } = useQuery(commercialQuery("presentation"));
  const asked = search.get("artisan") ?? search.get("prospect") ?? "";
  const known = view?.people.find((p) => keyOf(p) === asked);
  // Un artisan du registre, pas encore suivi : lu dans sa fiche.
  const prospectId = view && !known && !search.get("artisan") && UUID.test(asked) ? asked : null;
  const { data: sheet } = useQuery({
    ...commercialQuery("prospect", prospectId ?? undefined),
    enabled: prospectId !== null,
  });
  const other: BookletPerson | null =
    sheet?.kind === "prospect"
      ? {
          prospectId: sheet.p.id,
          artisanId: null,
          name: sheet.p.nom,
          trade: prospectTradeCodes(sheet.p.ape_code)[0] ?? null,
          city: sheet.p.commune,
          phone: sheet.p.phone,
        }
      : null;

  const [picked, setPicked] = useState<BookletPerson | null>(null);
  const [asking, setAsking] = useState(false);
  const person = picked ?? known ?? other ?? view?.people[0] ?? null;
  const key = person ? keyOf(person) || person.name : "";
  /** Ce que le conseiller a corrigé, pour cet artisan seulement. */
  const [typed, setTyped] = useState<{
    key: string;
    contact: string;
    trade: string | null;
    phone: string;
    body: string | null;
  }>({ key: "", contact: "", trade: null, phone: "", body: null });
  const mine = typed.key === key ? typed : null;
  const edit = (change: Partial<typeof typed>) =>
    setTyped({
      key,
      contact: mine?.contact ?? "",
      trade: mine?.trade ?? null,
      phone: mine?.phone ?? "",
      body: mine?.body ?? null,
      ...change,
    });
  const [ready, setReady] = useState<{ href: string; text: string } | null>(null);
  const [pending, setPending] = useState<Channel | null>(null);

  // Arrivé par un lien : la personne choisie est visible dans la liste.
  useEffect(() => {
    document
      .querySelector(".who [aria-pressed='true']")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [key]);

  if (!view || (prospectId && !sheet)) return <PageLoading />;
  if (!view.active) return <Closed commercial={view.commercial} />;

  const contact = mine?.contact.trim() ?? "";
  const trade = mine?.trade ?? person?.trade ?? null;
  const phone = mine?.phone.trim() || person?.phone || null;
  const name = person ? sireneDisplayName(person.name) : "";
  const body = mine?.body ?? t.text({ first: contact, advisor: me.firstName });
  const people = [
    ...(person && !view.people.some((p) => keyOf(p) === keyOf(person)) ? [person] : []),
    ...view.people,
  ];
  const shown = people.slice(0, 7);
  if (person && !shown.some((p) => keyOf(p) === keyOf(person))) shown[6] = person;

  async function send(channel: Channel) {
    if (!person) return toast(t.missing, { error: true });
    setPending(channel);
    const to: Person = {
      prospectId: person.prospectId,
      artisanId: person.artisanId,
      name,
      contact: contact || null,
      about: null,
      phone,
    };
    const url = await acts.booklet({ person: to, trade, channel });
    setPending(null);
    if (!url || me.demo) return;
    const text = `${body}\n${url}`;
    const href =
      channel === "sms"
        ? smsMessageUrl(phone, text)
        : channel === "whatsapp"
          ? whatsAppMessageUrl(phone, text)
          : emailMessageUrl(t.subject, text);
    setReady({ href, text });
    // WhatsApp s'ouvre dans un autre onglet, d'un toucher sur le bouton de la feuille.
    if (channel !== "whatsapp") window.location.assign(href);
  }

  return (
    <Page>
      <Back href="/commercial/outils" />
      <Head title={t.title} />
      <div className="cols even">
        <Booklet
          key={key}
          to={{
            company: name,
            contact,
            trade,
            advisor: me.name,
            phone: me.phone,
            signup: view.signup,
          }}
        />
        <div>
          <section className="grp">
            <H2
              right={
                <button type="button" onClick={() => setAsking(true)}>
                  {t.other}
                </button>
              }
            >
              {t.who}
            </H2>
            <div className="chips wrap who">
              {shown.map((p) => (
                <Chip key={keyOf(p)} on={p === person} onClick={() => setPicked(p)}>
                  {sireneDisplayName(p.name)}
                </Chip>
              ))}
            </div>
            <p className="muted">{t.whoHint}</p>
            <div className="g2">
              <label className="field">
                <input
                  value={mine?.contact ?? ""}
                  maxLength={60}
                  onChange={(e) => edit({ contact: e.target.value })}
                  placeholder={t.contact}
                  aria-label={t.contact}
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <select
                  value={trade ?? ""}
                  onChange={(e) => edit({ trade: e.target.value || null })}
                  aria-label={t.trade}
                >
                  {!trade && <option value="">{t.trade}</option>}
                  {Object.entries(fr.advisor.trades).map(([code, label]) => (
                    <option key={code} value={code}>
                      {capital(label.replace(/s$/, ""))}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {person && !person.phone && (
              <label className="field">
                <input
                  type="tel"
                  value={mine?.phone ?? ""}
                  onChange={(e) => edit({ phone: e.target.value })}
                  placeholder={t.phone}
                  aria-label={t.phone}
                  autoComplete="off"
                />
              </label>
            )}
          </section>
          <section className="grp">
            <H2>{t.message}</H2>
            <label className="field area">
              <textarea
                rows={5}
                maxLength={600}
                value={body}
                onChange={(e) => edit({ body: e.target.value })}
                aria-label={t.message}
              />
            </label>
            <p className="muted">{t.linkNote}</p>
            <button
              type="button"
              className="btn p big full"
              disabled={pending !== null}
              onClick={() => void send("sms")}
            >
              <Send aria-hidden="true" className="i" />
              {t.sms}
            </button>
            <div className="g2">
              <button
                type="button"
                className="btn w"
                disabled={pending !== null}
                onClick={() => void send("whatsapp")}
              >
                {t.whatsapp}
              </button>
              <button
                type="button"
                className="btn w"
                disabled={pending !== null}
                onClick={() => void send("email")}
              >
                {t.email}
              </button>
            </div>
            <p className="muted">{t.hint}</p>
          </section>
          {view.sent.length > 0 && (
            <section className="grp">
              <H2>{t.sentTitle}</H2>
              <div className="card">
                {view.sent.map((b) => {
                  const file = fileOf({ prospectId: b.prospect_id, artisanId: b.artisan_id });
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className="row"
                      disabled={!file}
                      onClick={() => file && go(file)}
                    >
                      <span className="t">
                        <b>{sireneDisplayName(b.company)}</b>
                        <span>
                          {b.last_opened_at
                            ? t.opened(formatDayTimeInline(b.last_opened_at))
                            : t.sentOn(formatDayTimeInline(b.created_at))}
                        </span>
                      </span>
                      <Tag tone={b.last_opened_at ? "g" : ""}>
                        {b.last_opened_at ? t.openedTag : t.notOpened}
                      </Tag>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
      {asking && (
        <Sheet title={t.other} onClose={() => setAsking(false)}>
          <PersonSearch
            onPick={(p) => {
              setAsking(false);
              // Ses propres artisans sont déjà dans la liste, avec leur métier et leur numéro.
              const found = view.people.find((x) => keyOf(x) === keyOf(p));
              if (found) return setPicked(found);
              setPicked({
                prospectId: p.prospectId,
                artisanId: p.artisanId,
                name: p.name,
                trade: null,
                city: null,
                phone: p.phone,
              });
            }}
          />
        </Sheet>
      )}
      {ready && (
        <Sheet title={t.ready} onClose={() => setReady(null)}>
          <p className="card pad msg">{ready.text}</p>
          <a
            href={ready.href}
            className="btn p big"
            {...(ready.href.startsWith("https:") ? { target: "_blank", rel: "noopener" } : {})}
            onClick={() => setReady(null)}
          >
            <Send aria-hidden="true" className="i" />
            {t.open}
          </a>
          <button
            type="button"
            className="btn w"
            onClick={() =>
              void navigator.clipboard
                .writeText(ready.text)
                .then(() => toast(t.copied))
                .catch(() => toast(fr.advisor.errors.unavailable, { error: true }))
            }
          >
            <Copy aria-hidden="true" className="i" />
            {t.copy}
          </button>
        </Sheet>
      )}
    </Page>
  );
}
