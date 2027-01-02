"use client";

import {
  FORMES_JURIDIQUES,
  apeLabel,
  artisanCallTip,
  foldSearch,
  formatFrenchPhone,
  parisToday,
  prospectTradeCodes,
  sireneDisplayName,
  skyMoment,
  type ArtisanAttention,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Check, CalendarPlus, MessageSquare, Navigation, Phone, Search, Send } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { FindPhone } from "@/components/commercial/coach/find-phone";
import { ProspectCopilot } from "@/components/commercial/prospect-copilot";
import {
  DoNotContactForm,
  FollowProspectForm,
  ProspectFollowForm,
  ReleaseProspectForm,
} from "@/components/commercial/prospect-forms";
import { RememberSeen } from "@/components/commercial/remember-seen";
import { facadeOf } from "@/components/commercial/street/facades";
import { ShopFront } from "@/components/commercial/street/street";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { tradeOf } from "@/lib/commercial/agenda-data";
import { commercialQuery } from "@/lib/commercial/queries";
import { rememberItem } from "@/lib/commercial/recent";
import type { ArtisanFiche, ArtisanRow } from "@/lib/commercial/views/artisans";
import {
  formatDay,
  formatDayMonth,
  formatDayMonthShort,
  formatDayTime,
  formatEuros,
  formatPhone,
  parisInputValues,
} from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdvisor } from "../advisor";
import { Back, H2, Head, Obj, Page, Sheet, Tag, toast, type TagTone } from "../kit";
import { dayName, sentence, useApple, wayTo, type Person } from "../people";
import { bookletOf, useSheets, type Opened } from "../sheets";
import { CallButton } from "../terrain-client";
import { TerrainNav } from "../terrain-nav";

const t = fr.advisor;
const f = t.file;
const a = fr.commercialArtisans;
const p0 = fr.commercialProspects;
const d = p0.detail;
const c = fr.commercialCopilot;
const MISSING = fr.admin.stalled.steps as Record<string, string>;

/** Ce qui a besoin d'un coup de main d'abord. */
const ORDER: readonly ArtisanAttention[] = [
  "impaye",
  "bloque",
  "invisible",
  "fin_essai",
  "verification",
  "calme",
];
const TONE: Record<ArtisanAttention, TagTone> = {
  impaye: "r",
  bloque: "r",
  invisible: "o",
  fin_essai: "o",
  verification: "b",
  calme: "",
};

// -----------------------------------------------------------------------------------------------
// Mes artisans
// -----------------------------------------------------------------------------------------------

function rowTag(row: ArtisanRow): { text: string; tone: TagTone } | null {
  const tags = t.artisans.tags;
  if (row.attention === "fin_essai") {
    return {
      text: row.trial_end
        ? tags.fin_essai(formatDayMonthShort(row.trial_end))
        : tags.fin_essai_none,
      tone: "o",
    };
  }
  if (row.attention === "calme") return { text: a.badges.calme ?? "", tone: "" };
  if (row.attention) return { text: tags[row.attention], tone: TONE[row.attention] };
  if (row.sub_status === "active") return { text: a.badges.abonne ?? "", tone: "g" };
  if (row.sub_status === "trialing") return { text: tags.essai, tone: "b" };
  return null;
}

function ArtisanLine({ row }: { row: ArtisanRow }) {
  const tag = rowTag(row);
  const name = sireneDisplayName(row.nom);
  const about = sentence(row.metier, sireneDisplayName(row.commune));
  return (
    <li className="row one-p">
      <Link href={`/commercial/artisans/${row.id}` as AnyRoute} className="t">
        <b>{name}</b>
        {about && <span>{about}</span>}
        {row.phone && <span className="n">{formatPhone(row.phone)}</span>}
      </Link>
      {tag?.text && <Tag tone={tag.tone}>{tag.text}</Tag>}
      {row.phone && (
        <CallButton
          person={{
            prospectId: null,
            artisanId: row.id,
            name,
            contact: null,
            about,
            phone: row.phone,
          }}
        />
      )}
    </li>
  );
}

/** Lignes montrées d'abord dans chaque groupe. */
const SHOWN = 20;

/** « Mes artisans » (F-325, F-514) : ceux à suivre de près, puis ceux pour qui tout va bien. */
export function ArtisansScreen() {
  const { data: view } = useQuery(commercialQuery("artisans"));
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  if (!view) return <PageLoading />;
  const wanted = foldSearch(q);
  const found = wanted
    ? view.rows.filter((r) =>
        foldSearch([r.nom, r.metier, r.commune].filter(Boolean).join(" ")).includes(wanted),
      )
    : view.rows;
  const watch = found
    .filter((r) => r.attention)
    .sort(
      (x, y) =>
        ORDER.indexOf(x.attention as ArtisanAttention) -
        ORDER.indexOf(y.attention as ArtisanAttention),
    );
  const fine = found.filter((r) => !r.attention);
  const group = (title: string, rows: ArtisanRow[], empty: string) => (
    <section className="grp">
      <H2 right={<span>{rows.length}</span>}>{title}</H2>
      {rows.length === 0 ? (
        <p className="card pad muted">{empty}</p>
      ) : (
        <ul className="card">
          {(all || wanted ? rows : rows.slice(0, SHOWN)).map((row) => (
            <ArtisanLine key={row.id} row={row} />
          ))}
          {!all && !wanted && rows.length > SHOWN && (
            <li>
              <button type="button" className="rest" onClick={() => setAll(true)}>
                {t.artisans.more(rows.length - SHOWN)}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
  return (
    <Page>
      <Head title={t.artisans.title} small={t.artisans.small} />
      <div className="only-p grp">
        <TerrainNav active="mine" />
      </div>
      {view.kind === "suspended" ? (
        <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
      ) : (
        <>
          {view.rows.length > 6 && (
            <label className="field srch">
              <Search aria-hidden="true" className="i" />
              <input
                type="search"
                value={q}
                maxLength={80}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.artisans.search}
                aria-label={t.artisans.search}
              />
            </label>
          )}
          <div className="cols even">
            {group(t.artisans.watch, watch, wanted ? t.artisans.nobody : t.artisans.watchEmpty)}
            {group(t.artisans.fine, fine, wanted ? t.artisans.nobody : t.artisans.fineEmpty)}
          </div>
        </>
      )}
    </Page>
  );
}

// -----------------------------------------------------------------------------------------------
// Une fiche
// -----------------------------------------------------------------------------------------------

/** Le numéro en grand, puis les quatre gestes de tous les jours. */
function Gestures({
  person,
  way,
  open,
  findPhone,
}: {
  person: Person;
  way: string | null;
  open: (next: Opened) => void;
  /** Sans numéro : l'adresse de la recherche sur la page. */
  findPhone: string | null;
}) {
  const me = useAdvisor();
  return (
    <div className="fa">
      {person.phone ? (
        <button
          type="button"
          className="btn p big num"
          onClick={() => open({ kind: "call", person })}
        >
          <Phone aria-hidden="true" className="i" />
          <span className="sr-only">{t.call.callName(person.name)}</span>
          {formatPhone(person.phone)}
        </button>
      ) : findPhone ? (
        <a href={findPhone} className="btn p big">
          <Phone aria-hidden="true" className="i" />
          {f.findPhone}
        </a>
      ) : (
        <span className="btn w big" aria-disabled="true">
          {t.call.noPhone}
        </span>
      )}
      <div className="g2">
        <button
          type="button"
          className="btn w"
          disabled={!person.phone}
          onClick={() =>
            open({
              kind: "message",
              person,
              body: f.hello({ first: person.contact, advisor: me.firstName }),
            })
          }
        >
          <MessageSquare aria-hidden="true" className="i" />
          {f.message}
        </button>
        {way ? (
          <a href={way} target="_blank" rel="noopener noreferrer" className="btn w">
            <Navigation aria-hidden="true" className="i" />
            {f.go}
          </a>
        ) : (
          <button type="button" className="btn w" disabled>
            <Navigation aria-hidden="true" className="i" />
            {f.go}
          </button>
        )}
        <Link href={bookletOf(person) as AnyRoute} className="btn w">
          <Send aria-hidden="true" className="i" />
          {f.booklet}
        </Link>
        <button
          type="button"
          className="btn w"
          onClick={() => open({ kind: "meeting", draft: { person } })}
        >
          <CalendarPlus aria-hidden="true" className="i" />
          {f.meet}
        </button>
      </div>
    </div>
  );
}

/** « Où il en est » : six étapes, de la rencontre à l'abonnement. */
function Steps({
  steps,
  children,
}: {
  steps: { done: boolean; text?: string | null }[];
  children?: ReactNode;
}) {
  return (
    <section className="grp">
      <H2>{f.where}</H2>
      <div className="card">
        <ol>
          {f.steps.map((label, i) => (
            <li key={label} className="row stp" data-done={steps[i]?.done ? "" : undefined}>
              <span className="rnd">
                {steps[i]?.done && <Check aria-hidden="true" className="i" />}
              </span>
              <span className="t">
                <b>{label}</b>
                {steps[i]?.text && <span>{steps[i].text}</span>}
              </span>
              {steps[i]?.done && <span className="sr-only">{f.stepDone}</span>}
            </li>
          ))}
        </ol>
        {children}
      </div>
    </section>
  );
}

/** Repères d'une entreprise, sur deux colonnes. */
function Facts({ title, facts }: { title: string; facts: (readonly [string, ReactNode])[] }) {
  return (
    <section className="grp">
      <H2>{title}</H2>
      <dl className="card facts">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="row">
              <dt className="muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}

// -----------------------------------------------------------------------------------------------
// Un artisan à rencontrer
// -----------------------------------------------------------------------------------------------

/**
 * Fiche impossible à montrer : sans fiche de conseiller, suspendu, lecture en échec ou artisan
 * inconnu. Aussi rendue par la page du serveur pour une adresse qui n'est pas un identifiant.
 */
export function ProspectBlocked({
  reason,
}: {
  reason: "missing" | "suspended" | "error" | "absent";
}) {
  const text = {
    missing: fr.commercialSpace.missing,
    suspended: fr.commercialSpace.suspended,
    error: p0.errors.unavailable,
    absent: d.notFound,
  }[reason];
  return (
    <Page>
      <Back href="/commercial/prospects" />
      <Alert tone={reason === "missing" || reason === "absent" ? "info" : "error"}>{text}</Alert>
    </Page>
  );
}

/** Valeur du champ datetime-local (heure de Paris) pour un instant. */
function localInput(iso: string | null): string {
  if (!iso) return "";
  const { date, time } = parisInputValues(iso);
  return `${date}T${time}`;
}

const INTEREST: Record<string, TagTone> = { chaud: "g", tiede: "o" };

/**
 * Fiche d'un artisan à rencontrer (F-65, F-514) : son atelier, les gestes, les notes, où il en est,
 * puis le copilote (ADR 0223), l'historique, l'entreprise et le suivi. « Ne plus contacter » reste
 * définitif.
 */
export function ProspectScreen({ params }: ScreenProps) {
  const { employee } = useAdvisor();
  const apple = useApple();
  const { sheet, open } = useSheets();
  const [editing, setEditing] = useState(false);
  const { data: view } = useQuery(commercialQuery("prospect", params.id ?? ""));
  if (!view) return <PageLoading />;
  if (view.kind === "blocked") return <ProspectBlocked reason={view.reason} />;
  const { p, brief, briefAt, reports, tradeLabels, link } = view;

  const name = sireneDisplayName(p.nom);
  const trade = prospectTradeCodes(p.ape_code)[0] ?? null;
  const city = sireneDisplayName(p.commune);
  const about = sentence(tradeOf({ trade: null, ape_code: p.ape_code }), city);
  const place = [p.code_postal, city].filter(Boolean).join(" ");
  const person: Person = {
    prospectId: p.id,
    artisanId: view.myArtisanId,
    name,
    contact: null,
    about,
    phone: p.phone,
    note: p.notes,
  };
  const way = wayTo(
    { lat: p.lat, lng: p.lon, address: p.adresse ?? (place || null), city: null },
    apple,
  );
  const met =
    Boolean(p.stage) ||
    reports.length > 0 ||
    (p.mine && (p.status === "demo_faite" || p.status === "pas_interesse"));
  const free = !p.mine && !p.followed_by_other;

  return (
    <Page>
      <RememberSeen
        item={{
          kind: "prospect",
          id: p.id,
          nom: name,
          sub: [fr.commercialSearch.kinds.prospect, city].filter(Boolean).join(" · "),
        }}
      />
      <Back href="/commercial/prospects" />
      {/* Son atelier : rideau baissé tant qu'il n'est pas sur MENAO (ADR 0538). */}
      <div className="solo">
        <ShopFront
          name={name}
          facade={facadeOf(trade)}
          lift={p.stage ? 1 : 0}
          moment={skyMoment(new Date(view.now))}
        />
      </div>
      <Head
        title={name}
        small={about}
        right={
          p.stage ? (
            <Tag tone="g">{p0.stage[p.stage] ?? p.stage}</Tag>
          ) : p.mine ? (
            <Tag tone="b">{p0.status[p.status] ?? p.status}</Tag>
          ) : null
        }
        me={false}
      />
      {p.followed_by_other && (
        // Déjà vu par un collègue (ADR 0625) : dit en premier, avant toute action.
        <div className="note" data-tone={p.status === "pas_interesse" ? "r" : "o"}>
          <b>
            {p.suivi_par
              ? (d.withOther[p.status]?.(p.suivi_par) ?? p0.list.followedBy(p.suivi_par))
              : p0.list.followedByOther}
          </b>
          <span>{p.suivi_par ? d.withOtherHint(p.suivi_par) : d.followedByOther}</span>
        </div>
      )}
      {view.myArtisanId && (
        <Link
          href={`/commercial/artisans/${view.myArtisanId}` as AnyRoute}
          className="note"
          data-tone="g"
        >
          <b>{a.yours.title}</b>
          <span>{employee ? a.yours.textEmployee : a.yours.text}</span>
          <span className="lnk">{a.yours.action}</span>
        </Link>
      )}
      <Gestures
        person={person}
        way={way}
        open={open}
        findPhone={p.followed_by_other ? null : "#numero"}
      />
      <div className="cols even">
        <div>
          <section className="grp">
            <H2
              right={
                p.mine && (
                  <button type="button" onClick={() => setEditing(true)}>
                    {p.notes ? f.edit : f.add}
                  </button>
                )
              }
            >
              {f.notes}
            </H2>
            <div className="card pad grp">
              <p className="pre">{p.notes || f.noNotes}</p>
              {p.mine && p.next_action_at && (
                <p className="strong">{f.next(dayName(parisInputValues(p.next_action_at).date))}</p>
              )}
              {(p.adresse || place) && <p className="muted">{p.adresse ?? place}</p>}
            </div>
          </section>
          {!p.phone && !p.followed_by_other && (
            // Numéro absent : cherché sur le site de l'entreprise (ADR 0398).
            <div id="numero" className="anchor">
              <FindPhone prospectId={p.id} name={p.nom} commune={p.commune} />
            </div>
          )}
          {free && <FollowProspectForm id={p.id} />}
          {p.mine && (
            <ProspectCopilot
              prospectId={p.id}
              phone={p.phone}
              link={link}
              brief={brief}
              briefAt={briefAt}
              tradeLabels={tradeLabels}
            />
          )}
          {reports.length > 0 && (
            <section className="grp">
              <H2>{c.history.title}</H2>
              <ol className="card">
                {reports.map((r) => (
                  <li key={r.id} className="row hist">
                    <span className="t">
                      <span>{formatDayTime(r.created_at)}</span>
                      <p>{r.summary}</p>
                      {r.objections.length > 0 && <span>{r.objections.join(", ")}</span>}
                      {r.next_action_label && <span>{c.history.next(r.next_action_label)}</span>}
                    </span>
                    <Tag tone={INTEREST[r.interest] ?? ""}>
                      {c.report.interests[r.interest] ?? r.interest}
                    </Tag>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <div>
          <Steps
            steps={[
              { done: met },
              { done: Boolean(p.stage) },
              { done: p.stage === "valide" || p.stage === "abonne" },
              { done: p.stage === "valide" || p.stage === "abonne" },
              { done: p.stage === "abonne" },
              { done: p.stage === "abonne" },
            ]}
          >
            {!p.stage && !p.followed_by_other && (
              <div className="pad">
                <Link
                  href={`/commercial/inscrire?prospect=${p.id}` as AnyRoute}
                  className="btn p big full"
                >
                  {f.start}
                </Link>
              </div>
            )}
          </Steps>
          <div className="card tip">
            <Obj name="combine" />
            <p className="muted">{d.firstContact}</p>
          </div>
          <Facts
            title={d.company}
            facts={[
              [
                d.legalForm,
                p.nature_juridique
                  ? (FORMES_JURIDIQUES[p.nature_juridique] ?? p.nature_juridique)
                  : null,
              ],
              [d.activity, apeLabel(p.ape_code) ?? p.ape_code],
              [d.created, p.date_creation ? formatDay(p.date_creation) : null],
              [
                d.staff,
                p.tranche_effectif
                  ? (d.staffBands[p.tranche_effectif] ?? p.tranche_effectif)
                  : null,
              ],
              [d.rge, p.rge ? f.yes : null],
              [d.siret, p.siret],
            ]}
          />
          <div className="grp">
            {p.mine && <ReleaseProspectForm id={p.id} />}
            <DoNotContactForm id={p.id} />
          </div>
        </div>
      </div>
      {sheet}
      {editing && (
        <Sheet title={f.follow} onClose={() => setEditing(false)}>
          <ProspectFollowForm
            id={p.id}
            status={p.status}
            nextActionAt={localInput(p.next_action_at)}
            phone={p.phone ?? ""}
            notes={p.notes ?? ""}
            onSaved={(message) => {
              setEditing(false);
              toast(message);
            }}
          />
        </Sheet>
      )}
    </Page>
  );
}

// -----------------------------------------------------------------------------------------------
// Un artisan inscrit
// -----------------------------------------------------------------------------------------------

export function ArtisanScreen({ params }: ScreenProps) {
  const { data: view } = useQuery(commercialQuery("artisan", params.id ?? ""));
  const artisan = view?.kind === "fiche" ? view.fiche : null;
  useEffect(() => {
    if (!artisan) return;
    rememberItem({
      kind: "artisan",
      id: artisan.id,
      nom: sireneDisplayName(artisan.nom),
      sub: [fr.commercialSearch.kinds.artisan, sireneDisplayName(artisan.commune)]
        .filter(Boolean)
        .join(" · "),
    });
  }, [artisan]);
  if (!view) return <PageLoading />;
  if (view.kind === "suspended") {
    return (
      <Page>
        <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
      </Page>
    );
  }
  if (view.kind !== "fiche" || !artisan) notFound();
  return <ArtisanFile x={artisan} now={view.now} />;
}

/** Rideau de son atelier : levé une fois validé et visible, baissé s'il est suspendu. */
function shopLift(x: ArtisanFiche): number {
  if (x.status === "valide") return x.visible ? 1 : 0.6;
  return { en_verification: 0.6, brouillon: 0.24 }[x.status] ?? 0;
}

const planName = (code: string) => a.plans[code] ?? code;

function ArtisanFile({ x, now }: { x: ArtisanFiche; now: string }) {
  const { employee } = useAdvisor();
  const apple = useApple();
  const { sheet, open } = useSheets();
  const g = a.fiche;
  const name = sireneDisplayName(x.nom);
  const city = sireneDisplayName(x.commune);
  const sub = x.subscription;
  const tip = artisanCallTip({
    status: x.status,
    attention: x.attention,
    activity: x.activity,
    subscriptionStatus: sub?.status ?? null,
  });
  const person: Person = {
    prospectId: null,
    artisanId: x.id,
    name,
    contact: x.first_name,
    about: sentence(x.metier, city),
    phone: x.phone,
    note: null,
  };
  const on = (key: string) => {
    const at = x.journey[key];
    return at ? formatDayMonth(at) : null;
  };
  const levels = g.levels;
  const activity = [
    [g.activity.demandes, levels.demandes?.[x.activity.demandes], x.activity.demandes !== "aucune"],
    [
      g.activity.reponses,
      levels.reponses?.[x.activity.reponses ?? "none"],
      x.activity.reponses === null ? null : x.activity.reponses !== "en_attente",
    ],
    [g.activity.devis, levels.devis?.[x.activity.devis], x.activity.devis === "ce_mois"],
    [
      g.activity.lastSeen,
      x.activity.last_seen ? dayName(x.activity.last_seen.slice(0, 10), parisToday()) : g.never,
      x.attention !== "calme" && x.activity.last_seen !== null,
    ],
  ] as const;
  const tag = x.attention
    ? { text: a.badges[x.attention] ?? "", tone: TONE[x.attention] }
    : x.status === "valide" && x.visible
      ? { text: g.visible, tone: "g" as const }
      : { text: a.statuses[x.status] ?? x.status, tone: "" as const };
  const trialText =
    sub?.status === "trialing" && !x.journey.first_paid_at && sub.trial_end
      ? f.trialUntil(formatDayMonth(sub.trial_end))
      : null;

  return (
    <Page>
      <Back href="/commercial/artisans" />
      {/* Son atelier dans la rue : son nom sur l'enseigne, le rideau selon son état (ADR 0538). */}
      <div className="solo">
        <ShopFront
          name={name}
          facade={facadeOf(x.metier)}
          lift={shopLift(x)}
          moment={skyMoment(new Date(now))}
        />
      </div>
      <Head
        title={name}
        small={sentence(x.first_name, x.metier, city)}
        right={<Tag tone={tag.tone}>{tag.text}</Tag>}
        me={false}
      />
      <Gestures
        person={person}
        way={wayTo({ lat: null, lng: null, address: null, city: null }, apple)}
        open={open}
        findPhone={null}
      />
      <div className="cols even">
        <div>
          {tip && (
            <div className="card tip">
              <Obj name="combine" />
              <p>
                <b>{g.tipTitle}</b>
                <span className="muted">{g.tips[tip]}</span>
              </p>
            </div>
          )}
          {x.missing.length > 0 && (
            <section className="grp">
              <H2>{g.missingTitle}</H2>
              <ul className="card">
                {x.missing.map((m) => (
                  <li key={m} className="row">
                    <span aria-hidden="true" className="dot o" />
                    <span className="t cap">{MISSING[m] ?? m}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="grp">
            <H2
              right={
                x.prospect_id && (
                  <Link href={`/commercial/prospects/${x.prospect_id}` as AnyRoute}>{f.add}</Link>
                )
              }
            >
              {f.notes}
            </H2>
            <div className="card pad">
              <p className="pre">{x.notes || f.noNotes}</p>
            </div>
          </section>
          <section className="grp">
            <H2>{g.activityTitle}</H2>
            <ul className="card">
              {activity.map(([label, value, good]) => (
                <li key={label} className="row">
                  <span
                    aria-hidden="true"
                    className={`dot ${good === null ? "n" : good ? "g" : "o"}`}
                  />
                  <span className="t">{label}</span>
                  <b>{value}</b>
                </li>
              ))}
            </ul>
            <p className="muted">{g.activityNote}</p>
          </section>
          {!employee && (
            <section className="grp">
              <H2>{g.bonusesTitle}</H2>
              {x.bonuses.length === 0 ? (
                <p className="card pad muted">{g.bonusesEmpty}</p>
              ) : (
                <ul className="card">
                  {x.bonuses.map((b, i) => (
                    <li key={`${b.kind}-${i}`} className="row">
                      <span className="t">
                        <b>{g.bonusKinds[b.kind] ?? b.kind}</b>
                        <span>
                          {b.status === "payee" && b.paid_at
                            ? g.bonusStatus.payee(formatDayMonth(b.paid_at))
                            : b.status === "validee"
                              ? g.bonusStatus.validee
                              : b.validate_after
                                ? g.bonusStatus.en_attente(formatDayMonth(b.validate_after))
                                : ""}
                        </span>
                      </span>
                      <b>{formatEuros(b.amount_cents)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
        <div>
          <Steps
            steps={[
              {
                done: Boolean(x.journey.signed_up_at ?? x.journey.first_visit_at),
                text: on("first_visit_at") ?? on("prepared_at"),
              },
              { done: Boolean(x.journey.signed_up_at), text: on("signed_up_at") },
              { done: Boolean(x.journey.submitted_at), text: on("submitted_at") },
              { done: Boolean(x.journey.validated_at), text: on("validated_at") },
              { done: x.status === "valide" && x.visible },
              {
                done: Boolean(x.journey.first_paid_at),
                text: sentence(
                  sub ? planName(sub.plan_code) : null,
                  on("first_paid_at") ?? trialText,
                ),
              },
            ]}
          />
          {(x.slug || x.prospect_id) && (
            <div className="g2">
              {x.slug && (
                <a href={`/artisans/${x.slug}`} target="_blank" rel="noreferrer" className="btn w">
                  {f.publicPage}
                </a>
              )}
              {x.prospect_id && (
                <Link href={`/commercial/prospects/${x.prospect_id}` as AnyRoute} className="btn w">
                  {f.prospect}
                </Link>
              )}
            </div>
          )}
          <section className="grp">
            <H2>{g.historyTitle}</H2>
            {x.history.length === 0 ? (
              <p className="card pad muted">{g.historyEmpty}</p>
            ) : (
              <ul className="card">
                {x.history.map((h, i) => (
                  <li key={`${h.at}-${i}`} className="row hist">
                    <span className="t">
                      <span>
                        {formatDayTime(h.at)}, {g.history[h.kind] ?? h.kind}
                      </span>
                      <p>{historyText(h.kind, h.text)}</p>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Facts
            title={g.companyTitle}
            facts={[
              [g.company.legal, sireneDisplayName(x.raison_sociale)],
              [g.company.boss, [x.first_name, x.last_name].filter(Boolean).join(" ") || null],
              [g.company.phone, x.phone ? formatFrenchPhone(x.phone) : null],
              [g.company.zone, x.zone ? g.company.zoneValue(x.zone.label, x.zone.radius_km) : null],
              [g.company.created, x.creation_year ? String(x.creation_year) : null],
              [g.company.siret, x.siret],
            ]}
          />
        </div>
      </div>
      {sheet}
    </Page>
  );
}

function historyText(kind: string, text: string | null): string | null {
  const g = a.fiche;
  const key = text ?? "";
  if (kind === "alerte") return g.historyAlerts[key] ?? text;
  if (kind === "inscription") return g.historyVia[key] ?? text;
  if (kind === "visite") {
    return (fr.commercialField.stop.outcomes as Record<string, string>)[key] ?? text;
  }
  return text;
}
