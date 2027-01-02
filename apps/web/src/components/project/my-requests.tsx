import { timeLeft, shortTitle } from "@menao/core";
import type { Database } from "@menao/db";
import { ArrowRight, CalendarClock, Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { ChantierCover } from "@/components/chantier/chantier-parts";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { CancelRequestButton } from "@/components/project/cancel-buttons";
import { StatusBadge, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatPhone, keepHyphens } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.myRequests;
export type RequestRow = Database["public"]["Functions"]["particulier_requests"]["Returns"][number];

const tone = {
  envoyee: "primary",
  acceptee: "success",
  refusee: "danger",
  expiree: "neutral",
  annulee: "neutral",
  a_verifier: "warning",
} as const;

/**
 * Demandes en attente (F-11) : projets dont une demande n'a pas (encore) donné de chantier. Les
 * demandes acceptées mènent à leur chantier, avec les coordonnées de l'artisan (F-17).
 */
export function PendingRequests({
  rows,
  photoUrls,
  avatarUrls,
  now,
  cancelledByClient = new Set(),
  chantierOf = new Map(),
  slotsWaiting = new Set(),
}: {
  rows: RequestRow[];
  /** Première photo de chaque projet, par identifiant de projet. */
  photoUrls: ReadonlyMap<string, string>;
  avatarUrls: ReadonlyMap<string, string>;
  now: Date;
  /** Demandes annulées par le client lui-même (motif renseigné). */
  cancelledByClient?: ReadonlySet<string>;
  /** Lots d'un chantier à plusieurs métiers (ADR 0168) : nom du chantier, par projet. */
  chantierOf?: ReadonlyMap<string, string>;
  /** Demandes acceptées dont les créneaux proposés attendent un choix (ADR 0222, 0439). */
  slotsWaiting?: ReadonlySet<string>;
}) {
  const projectIds = [...new Set(rows.filter((r) => !r.chantier_id).map((r) => r.project_id))];
  return (
    <ul className="grid gap-5 3xl:grid-cols-2">
      {projectIds.map((projectId) => {
        const items = rows.filter((r) => r.project_id === projectId);
        const head = items[0];
        if (!head) return null;
        const lead = items.find((r) => r.status === "acceptee") ?? head;
        const canChoose = items.some(
          (r) => r.status === "refusee" || r.status === "expiree" || r.status === "annulee",
        );
        return (
          <li
            key={projectId}
            className="grid overflow-hidden rounded-card border border-border bg-surface shadow-card md:grid-cols-[14rem_1fr_17rem]"
          >
            <ChantierCover
              url={photoUrls.get(projectId) ?? null}
              trade={head.trade_label}
              className="h-36 w-full md:h-full"
            />
            <div className="flex flex-col gap-3 p-5">
              <div>
                <StatusBadge tone={tone[lead.status]}>{t.status[lead.status]}</StatusBadge>
              </div>
              {/* Le sujet en titre ; le métier passe sur la ligne de la ville (ADR 0439). */}
              <h3 className="text-lg font-medium">
                {keepHyphens(head.summary ? shortTitle(head.summary) : head.trade_label)}
              </h3>
              {chantierOf.has(projectId) && (
                <p className="text-xs text-muted-foreground">
                  {t.lotOf(chantierOf.get(projectId) ?? "")}
                </p>
              )}
              {(head.ville_nom || head.summary) && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin aria-hidden="true" className="size-3.5" />
                  {[head.summary ? head.trade_label : null, head.ville_nom]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {canChoose && (
                <TextLink
                  href={`/recherche/${projectId}/artisans` as AnyRoute}
                  className="mt-auto text-sm"
                >
                  {t.chooseAnother}
                </TextLink>
              )}
            </div>
            <div className="flex flex-col gap-3 border-t border-border bg-background/60 p-5 md:border-t-0 md:border-l">
              <p className="text-xs text-muted-foreground">{t.yourArtisans}</p>
              <ul className="flex flex-col gap-3">
                {items.map((r) => {
                  const left =
                    r.status === "envoyee" ? timeLeft(new Date(r.expires_at), now) : null;
                  return (
                    <li
                      key={r.request_id}
                      className="flex flex-col gap-2 rounded-input border border-border bg-surface p-3"
                    >
                      <div className="flex items-center gap-3">
                        <ArtisanPhoto
                          url={avatarUrls.get(r.artisan_id) ?? null}
                          name={r.artisan_name}
                          className="size-10 shrink-0 rounded-full"
                          initialsClassName="text-sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{r.artisan_name}</p>
                          <p
                            className={`text-xs ${r.status === "acceptee" ? "text-success" : r.status === "refusee" ? "text-danger" : "text-muted-foreground"}`}
                          >
                            {t.status[r.status]}
                          </p>
                        </div>
                      </div>
                      {left && (
                        <p className="text-xs text-muted-foreground">
                          {t.timeLeft(left.hours, left.minutes)}
                        </p>
                      )}
                      {r.status === "acceptee" && slotsWaiting.has(r.request_id) && (
                        <p className="flex items-start gap-1.5 text-xs font-medium text-primary-strong">
                          <CalendarClock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                          {t.slotsWaiting(r.artisan_name)}
                        </p>
                      )}
                      {r.status === "a_verifier" && (
                        <p className="text-xs text-muted-foreground">{t.verificationHint}</p>
                      )}
                      {(r.status === "envoyee" || r.status === "a_verifier") && (
                        <CancelRequestButton
                          requestId={r.request_id}
                          artisanName={r.artisan_name}
                        />
                      )}
                      {r.status === "annulee" && cancelledByClient.has(r.request_id) ? (
                        <p className="text-xs text-muted-foreground">{t.cancelledByYou}</p>
                      ) : (
                        r.status === "annulee" &&
                        r.chantier_status === "annule" && (
                          <p className="text-xs text-muted-foreground">{t.cancelledByArtisan}</p>
                        )
                      )}
                      {r.status === "acceptee" && (r.artisan_phone || r.artisan_email) && (
                        <div className="flex flex-col gap-1 text-xs">
                          {r.artisan_phone && (
                            <a
                              href={`tel:${r.artisan_phone}`}
                              className="inline-flex items-center gap-1.5 font-medium text-primary-strong hover:underline"
                            >
                              <Phone aria-hidden="true" className="size-3.5" />
                              {formatPhone(r.artisan_phone)}
                            </a>
                          )}
                          {r.artisan_email && (
                            <a
                              href={`mailto:${r.artisan_email}`}
                              className="inline-flex items-center gap-1.5 font-medium text-primary-strong hover:underline"
                            >
                              <Mail aria-hidden="true" className="size-3.5" />
                              {r.artisan_email}
                            </a>
                          )}
                        </div>
                      )}
                      {r.chantier_id && r.chantier_status !== "annule" && (
                        <Link
                          href={`/mon-espace/chantiers/${r.chantier_id}` as AnyRoute}
                          className="inline-flex items-center gap-1 self-start text-xs font-medium text-primary-strong hover:underline"
                        >
                          {t.seeChantier}
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Link
                href={`/recherche/${projectId}/artisans` as AnyRoute}
                className="text-xs font-medium text-primary-strong hover:underline"
              >
                {t.seeArtisans}
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
