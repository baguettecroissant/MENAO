import { Clock, Lock, Mail, Navigation, PhoneCall, ShieldCheck, Sparkles } from "lucide-react";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import type { RequestDetail } from "@/lib/artisan/requests";
import { formatClock, formatDay, formatPhone } from "@/lib/format";
import { CallLink } from "./call-link";

/**
 * Contenu d'une demande, commun à la fiche d'une demande et à celle d'un chantier (F-454,
 * ADR 0616) : sans cadre, posé dans une carte ou dans une ligne qui s'ouvre. Coordonnées et adresse
 * exacte : seulement une fois le rendez-vous fixé (décision C, ADR 0014).
 */

const t = fr.pro.onboarding.requests;
const s = fr.search;
const st = fr.pro.sheet;
const l = fr.clientSpace.logement;

type Items = [string, string][];

function Facts({ items }: { items: Items }) {
  if (items.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
      {items.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Quand le client souhaite commencer. */
export const requestWhen = (r: Pick<RequestDetail, "date_mode" | "date_souhaitee">) =>
  r.date_mode === "date" && r.date_souhaitee
    ? formatDay(`${r.date_souhaitee}T12:00:00Z`)
    : s.results.date[r.date_mode === "des_que_possible" ? "des_que_possible" : "inconnue"];

const roomsLine = (r: Pick<RequestDetail, "rooms" | "surface">) =>
  [r.rooms.join(", "), r.surface ? s.surfacesShort[r.surface] : null].filter(Boolean).join(" · ");

/** Ce qu'il y a à faire, en quelques mots : travaux, sinon pièce et surface. */
export const requestWhat = (r: Pick<RequestDetail, "rooms" | "surface" | "work_types">) =>
  r.work_types.join(", ") || roomsLine(r) || null;

/** « Appartement de 78 m², 3e étage, 1968 » : le logement en une ligne. */
export function requestHomeLine(
  r: Pick<RequestDetail, "logement" | "lieu_type" | "rooms" | "surface">,
) {
  const h = r.logement;
  const type = h?.type ? (l.types[h.type] ?? h.type) : r.lieu_type ? s.lieux[r.lieu_type] : null;
  if (!type) return roomsLine(r) || null;
  return [
    st.homeLine(type, h?.surface_m2 ?? null),
    h?.type === "appartement" && h.etage != null ? l.floor(h.etage) : null,
    h?.annee_construction ? String(h.annee_construction) : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** « Le résumé de MENAO » : la demande reformulée, avec sa mise en garde. */
export function RequestBrief({ detail: r }: { detail: RequestDetail }) {
  if (!r.artisan_brief) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="leading-relaxed">{r.artisan_brief}</p>
      <p className="flex items-start gap-1.5 text-[0.8125rem] text-muted-foreground">
        <Sparkles aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {t.briefNote}
      </p>
    </div>
  );
}

/** Les mots du client, en citation, son message et ses photos. */
export function RequestWords({
  detail: r,
  photoUrls,
}: {
  detail: RequestDetail;
  photoUrls: string[];
}) {
  return (
    <>
      <blockquote className="text-[1.0625rem] leading-relaxed whitespace-pre-line sm:text-lg sm:leading-relaxed">
        {st.quoted(r.description.trim())}
      </blockquote>
      {r.message && (
        <div className="flex flex-col gap-1">
          <span className="text-[0.8125rem] text-muted-foreground">{st.messageForYou}</span>
          <p className="font-medium whitespace-pre-line">{r.message}</p>
        </div>
      )}
      {photoUrls.length > 0 && (
        <ul className="flex flex-wrap gap-2.5">
          {photoUrls.map((url, i) => (
            <li key={url}>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="block rounded-xl focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire */}
                <img
                  src={url}
                  alt={t.photoAlt(i + 1)}
                  className="size-24 rounded-xl object-cover sm:size-28"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Le chantier demandé en détail : pièces, travaux, budget, début, puis le logement (F-237). */
export function RequestDetails({
  detail: r,
  full = false,
}: {
  detail: RequestDetail;
  /** Fiche d'un chantier : budget et début compris (en tête de la fiche d'une demande). */
  full?: boolean;
}) {
  const h = st.home;
  const home = r.logement;
  const type = home?.type
    ? [
        l.types[home.type] ?? home.type,
        home.type === "appartement" && home.etage != null ? l.floor(home.etage) : null,
        home.type === "appartement" && home.ascenseur ? l.withLift : null,
      ]
        .filter(Boolean)
        .join(", ")
    : null;
  const items = [
    [st.detail.lieu, type ?? (r.lieu_type ? s.lieux[r.lieu_type] : null)],
    [h.surface, l.surfaceValue(home?.surface_m2 ?? null, home?.pieces ?? null) || null],
    [st.detail.rooms, roomsLine(r) || null],
    [st.detail.trade, r.trade],
    [st.detail.works, r.work_types.join(", ") || null],
    [h.year, home?.annee_construction ? String(home.annee_construction) : null],
    [h.heating, home?.chauffage ? (l.chauffages[home.chauffage] ?? null) : null],
    [h.status, home?.statut ? (l.statuts[home.statut] ?? null) : null],
    ...(full
      ? [
          [st.detail.budget, r.budget ? s.budgets[r.budget] : null],
          [st.detail.start, requestWhen(r)],
        ]
      : []),
  ].filter((item): item is [string, string] => Boolean(item[1]));
  return (
    <>
      <Facts items={items} />
      {full && r.autres_metiers.length > 0 && (
        // Chantier à plusieurs métiers (ADR 0167) : utile aussi au moment de préparer le devis.
        <p className="rounded-input bg-primary-softer px-4 py-3 text-sm text-primary-strong">
          {t.otherTrades(r.autres_metiers.join(", "))}
        </p>
      )}
    </>
  );
}

/** Quand rappeler le client. */
export function RequestCallback({ detail: r }: { detail: RequestDetail }) {
  return (
    <p className="flex items-start gap-2.5 text-sm text-muted-foreground">
      <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
      {r.callback_mode === "plage" && r.callback_from && r.callback_to
        ? t.callbackRange(formatClock(r.callback_from), formatClock(r.callback_to))
        : t.callbackAsap}
    </p>
  );
}

/** Tant que le rendez-vous n'est pas fixé : ce que l'artisan verra, et quand. */
export function RequestContactLocked({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2.5 text-sm text-muted-foreground ${className}`}>
      <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {t.contactAfter}
    </p>
  );
}

const contactLink =
  "inline-flex min-h-10 min-w-0 items-center gap-2.5 text-[0.9375rem] font-semibold text-primary-strong hover:underline";

const avatarUrl = (path: string) =>
  `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;

/** Photo du client, à la place de l'icône de sa ligne ; rien sans photo. */
export const clientPhoto = (r: Pick<RequestDetail, "client">) =>
  r.client.avatar_path ? (
    // eslint-disable-next-line @next/next/no-img-element -- image non optimisée par Vercel (spec §4.4)
    <img
      src={avatarUrl(r.client.avatar_path)}
      alt=""
      className="size-10 shrink-0 rounded-xl object-cover"
    />
  ) : undefined;

/**
 * Le client une fois le rendez-vous fixé : photo, téléphone, e-mail, adresse et carte. `person` à
 * `false` sous une ligne qui porte déjà son nom et son adresse (fiche d'un chantier, F-455).
 */
export function RequestContact({
  detail: r,
  person = true,
}: {
  detail: RequestDetail;
  person?: boolean;
}) {
  const name = [r.client.first_name, r.client.last_name].filter(Boolean).join(" ");
  const place = r.adresse ?? [r.code_postal, r.ville_nom].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-3">
      {person && (
        <div className="flex items-center gap-3">
          {/* Photo du client une fois la demande acceptée (ADR 0360), sinon son initiale. */}
          {r.client.avatar_path ? (
            // eslint-disable-next-line @next/next/no-img-element -- image non optimisée par Vercel (spec §4.4)
            <img
              src={avatarUrl(r.client.avatar_path)}
              alt=""
              className="size-11 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary-strong"
            >
              {(r.client.first_name ?? "?").charAt(0).toUpperCase()}
            </span>
          )}
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{name || "—"}</span>
            <span className="text-sm whitespace-pre-line text-muted-foreground">
              {place || "—"}
            </span>
          </span>
        </div>
      )}
      <div className="flex flex-col">
        {r.client.phone && (
          <CallLink requestId={r.id} phone={r.client.phone} className={contactLink}>
            <PhoneCall aria-hidden="true" className="size-4 shrink-0" />
            {formatPhone(r.client.phone)}
            {r.phone_verified && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                {fr.pro.phoneVerified}
              </span>
            )}
          </CallLink>
        )}
        {r.client.email && (
          <a href={`mailto:${r.client.email}`} className={contactLink}>
            <Mail aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{r.client.email}</span>
          </a>
        )}
        {r.lat !== null && r.lon !== null && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=17/${r.lat}/${r.lon}`}
            target="_blank"
            rel="noreferrer"
            className={contactLink}
          >
            <Navigation aria-hidden="true" className="size-4 shrink-0" />
            {t.openMap}
          </a>
        )}
      </div>
      <RequestCallback detail={r} />
      {r.hors_zone && (
        <p className="rounded-input bg-warning-soft px-3 py-2 text-sm text-warning">
          {t.outsideZone}
        </p>
      )}
    </div>
  );
}
