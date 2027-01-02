"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { WorkEditor } from "@/components/pro/work-editor";
import { Alert, Button, Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { deleteWork } from "@/lib/artisan/library-actions";
import { libraryQuery } from "@/lib/artisan/library-queries";
import type { AnyRoute } from "@/lib/route";
import { Gone } from "../gone";
import type { ScreenProps } from "./registry";

const t = fr.pro.library.work;

/**
 * Un ouvrage de la bibliothèque (F-141, ADR 0293), ou « nouveau » pour en créer un, affiché par
 * le navigateur (navigation sans serveur, ADR 0415) : il vient de la Bibliothèque déjà en cache.
 * Après un enregistrement (`?enregistre=1`), on attend la bibliothèque relue.
 */
export function WorkScreen({ params }: ScreenProps) {
  const id = params.id ?? null;
  const search = useSearchParams();
  const [openedAt] = useState(() => Date.now());
  const { data, dataUpdatedAt, refetch } = useQuery(libraryQuery);
  const fresh = dataUpdatedAt >= openedAt;
  const work = id === null ? null : (data?.library.works.find((w) => w.id === id) ?? null);
  // Ouvrage absent d'une bibliothèque lue avant l'ouverture (créé ailleurs) : relecture d'abord.
  const missing = data !== undefined && id !== null && !work;
  useEffect(() => {
    if (missing && !fresh) void refetch();
  }, [missing, fresh, refetch]);

  const saved = search.has("enregistre");
  if (!data || ((saved || missing) && !fresh)) return <PageLoading />;
  if (missing) return <Gone kind="ouvrage" />;
  const { library } = data;

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/pro/bibliotheque" as AnyRoute}
          className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          ← {t.back}
        </Link>
        {saved && <Alert tone="success">{t.saved}</Alert>}
        <WorkEditor
          title={work?.designation ?? t.newTitle}
          key={work ? `${work.id}-${work.components.length}-${work.manual_price_cents}` : "nouveau"}
          work={work}
          components={work?.components ?? []}
          supplies={library.supplies}
          settings={library.settings}
        />
        {work && (
          <Card className="flex flex-col gap-3">
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-danger">
                {t.delete}
              </summary>
              <form action={deleteWork} className="mt-3 flex flex-col gap-3">
                <input type="hidden" name="id" value={work.id} />
                <p className="text-sm text-label">{t.deleteConfirm}</p>
                <Button
                  type="submit"
                  variant="danger"
                  size="sm"
                  block={false}
                  className="self-start"
                >
                  {t.deleteYes}
                </Button>
              </form>
            </details>
          </Card>
        )}
      </div>
    </main>
  );
}
