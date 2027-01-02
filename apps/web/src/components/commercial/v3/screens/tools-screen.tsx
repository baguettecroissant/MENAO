"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ObjectName } from "@/components/objects/objects";
import { PageLoading } from "@/components/page-loading";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import type { AnyRoute } from "@/lib/route";
import { H2, Head, ObjRow, Page } from "../kit";

const t = fr.advisor.tools;

function Row({
  object,
  text: [title, hint],
  href,
  newTab,
}: {
  object: ObjectName;
  text: readonly string[];
  href: string;
  newTab?: boolean;
}) {
  return <ObjRow object={object} title={title} text={hint} href={href} newTab={newTab} />;
}

/** « Outils » (F-514) : ce qu'il faut devant un artisan, puis ce qui reste toujours sur soi. */
export function ToolsScreen() {
  const { data: view } = useQuery(commercialQuery("outils"));
  if (!view) return <PageLoading />;
  const has = (key: string) => view.shown.includes(key);
  const list = fr.commercialField.tools.items.checklist;
  return (
    <Page>
      <Head title={t.title} small={t.small} />
      <div className="cols even">
        <div>
          <Link href={"/commercial/presentation" as AnyRoute} className="card hero">
            <span className="pad">
              <b className="name">{t.booklet}</b>
              <span className="muted">{t.bookletHint}</span>
              <span className="btn p">{t.bookletCta}</span>
            </span>
            <span
              className="pic"
              style={{ backgroundImage: "url(/images/metiers/couvreur.webp)" }}
            />
          </Link>
          <section className="grp">
            <H2>{t.always}</H2>
            <div className="card">
              <Row object="cartes" text={t.card} href="/commercial/cartes" />
              <Row object="chemise" text={t.memo} href="/commercial/memo" />
              <Row object="signature" text={t.printCard} href="/commercial/cartes#imprimer" />
              <Row
                object="planchette"
                text={[list.title, list.hint]}
                href="/commercial/guide/demo#inscription-accompagnee"
              />
              <Row
                object="cafe"
                text={[t.hot[0] as string, (has("hot") ? t.hot[1] : t.hotNone) as string]}
                href="/commercial/contacts-chauds"
              />
            </div>
          </section>
        </div>
        <div>
          <div className="card">
            <Row object="tablette" text={t.show} href="/commercial/montrer" />
            <Row object="micro" text={t.objection} href="/commercial/objection" />
            <Row object="recu" text={t.calc} href="/commercial/montrer?onglet=calcul" />
            <Row object="combine" text={t.scripts} href="/commercial/guide/scripts" />
          </div>
          {(has("announcements") || has("challenge") || has("planning")) && (
            <section className="grp">
              <H2>{t.team}</H2>
              <div className="card">
                {has("announcements") && (
                  <Row object="megaphone" text={t.news} href="/commercial/annonces" />
                )}
                {has("challenge") && (
                  <Row object="cible" text={t.challenge} href="/commercial/defi" />
                )}
                {has("planning") && (
                  <Row object="ephemeride" text={t.launch} href="/commercial/lancement" />
                )}
              </div>
            </section>
          )}
          <section className="grp">
            <H2>{t.learn}</H2>
            <div className="card">
              <Row object="carnet" text={t.guide} href="/commercial/guide" />
              <Row object="casque" text={t.training} href="/commercial/guide/entrainement" />
              <Row object="cocarde" text={t.start} href="/commercial/demarrer" />
              <Row object="reveil" text={t.help} href="/commercial/aide" />
            </div>
          </section>
        </div>
      </div>
    </Page>
  );
}
