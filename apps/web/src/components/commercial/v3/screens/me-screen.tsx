"use client";

import { upcomingTotal } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatEuros, formatMonthName } from "@/lib/format";
import { useAdvisor } from "../advisor";
import { Back, H2, Head, ObjRow, Page, Tag } from "../kit";

const t = fr.advisor.me;
type Pair = readonly string[];

/** « Mon espace » (F-514) : l'argent et les réglages, que personne d'autre ne voit. */
export function MeScreen() {
  const me = useAdvisor();
  const row = (
    object: Parameters<typeof ObjRow>[0]["object"],
    [title, text]: Pair,
    href: string,
  ) => <ObjRow object={object} title={title} text={text} href={href} />;
  return (
    <Page>
      <Back href={me.lead ? "/commercial/equipe" : "/commercial/journee"} />
      <Head
        title={t.title}
        small={t.small}
        right={
          <span className="only-p">
            <NotificationBell />
          </span>
        }
      />
      <div className="cols even">
        <div>
          {me.direction ? (
            <div className="card">{row("cafe", t.admin, "/admin")}</div>
          ) : me.employee ? (
            <div className="card pad">
              <p className="name">{t.employee}</p>
              <p className="muted">{t.employeeText}</p>
            </div>
          ) : (
            <Money />
          )}
          {(me.lead || me.demo) && (
            <div className="card">
              {me.lead && row("cocarde", t.leadSpace, "/commercial/equipe")}
              {me.lead && row("cafe", t.ownSpace, "/commercial/journee")}
              {me.demo && !me.lead && row("cocarde", t.leadDemo, "/commercial/equipe")}
            </div>
          )}
        </div>
        <section className="grp">
          <H2>{t.things}</H2>
          <div className="card">
            {!me.employee && row("recu", t.invoices, "/commercial/facturation")}
            {row("cartes", t.card, "/commercial/cartes")}
            {row("cocarde", t.start, "/commercial/demarrer")}
            {row("carnet", t.guide, "/commercial/guide")}
            {row("casque", t.training, "/commercial/guide/entrainement")}
            {row("reveil", t.notifications, "/commercial/notifications")}
            {row("chemise", t.account, "/compte")}
            {row("combine", t.help, "/commercial/aide")}
          </div>
        </section>
      </div>
    </Page>
  );
}

/** Ce qu'il a gagné, et d'où viennent ses primes. */
function Money() {
  const { data: view } = useQuery(commercialQuery("gains"));
  const gains = view?.kind === "ok" ? view.gains : null;
  if (!view) return <div className="card pad" style={{ minHeight: "11rem" }} />;
  if (view.kind !== "ok" || !gains) return null;
  const bonuses = view.bonuses.filter((b) => b.status !== "annulee").slice(0, 5);
  const upcoming = upcomingTotal(gains.a_venir);
  return (
    <>
      <div className="card pad">
        <p className="muted">{t.earned(formatMonthName(view.today.slice(0, 7)))}</p>
        <p className="big-n">{formatEuros(gains.mois_centimes)}</p>
        <p className="muted">
          {[
            upcoming > 0 ? t.pending(formatEuros(upcoming)) : null,
            gains.payes_annee_centimes > 0 ? t.paid(formatEuros(gains.payes_annee_centimes)) : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      </div>
      <section className="grp">
        <H2>{t.bonuses}</H2>
        <div className="card">
          {bonuses.map((b) => {
            const waiting = b.status === "en_attente";
            return (
              <div key={b.id} className="row">
                <span className="t">
                  <b>{b.artisan || fr.commercialSpace.signups.unnamed}</b>
                  <span>{t.bonusKinds[b.kind] ?? b.kind}</span>
                </span>
                <Tag tone={waiting ? "o" : "g"}>{waiting ? t.waiting : t.validated}</Tag>
                {b.amount_cents != null && <b className="num">{formatEuros(b.amount_cents)}</b>}
              </div>
            );
          })}
          {bonuses.length === 0 && <p className="pad muted">{t.noBonus}</p>}
          <ObjRow object="recu" title={t.allGains} href="/commercial/gains" />
        </div>
      </section>
    </>
  );
}
