import { displayPoints, type StandOutItem, type StandOutKey, type standOut } from "@menao/core";
import {
  Camera,
  Check,
  GraduationCap,
  ImageIcon,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { ButtonLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.onboarding.dossier.standOut;

const ICONS: Record<StandOutKey, LucideIcon> = {
  image: ImageIcon,
  savoir_faire: GraduationCap,
  certifications: ShieldCheck,
  realisations: Camera,
};

const LINKS: Record<StandOutKey, Route> = {
  image: "/pro/onboarding/profil#image" as AnyRoute,
  savoir_faire: "/pro/onboarding/metiers" as AnyRoute,
  certifications: "/pro/onboarding/metiers#certif-titre" as AnyRoute,
  realisations: "/pro/onboarding/profil#portfolio-title" as AnyRoute,
};

export type StandOutPreview = {
  name: string;
  subtitle: string;
  imageUrl: string | null;
  diplomaLabel: string | null;
  certificationLabel: string | null;
  specialitesCount: number;
  photoUrls: string[];
  presentation: string | null;
};

export type StandOutCardProps = {
  summary: ReturnType<typeof standOut>;
  photoCount: number;
  certificationCount: number;
  budgetLabel: string | null;
  preview: StandOutPreview;
};

/**
 * « Pour vous démarquer » (lot 81, ADR 0391) : quatre atouts facultatifs avec les
 * points qu'ils rapportent au Score MENAO (calculés par `standOut`), la jauge des points à gagner,
 * l'aperçu de la fiche qui se remplit, et le budget minimum en simple ligne de réglage.
 */
export function StandOutCard({
  summary,
  photoCount,
  certificationCount,
  budgetLabel,
  preview,
}: StandOutCardProps) {
  const remaining = displayPoints(summary.remaining);
  const share = summary.max > 0 ? Math.round((summary.earned / summary.max) * 100) : 0;
  return (
    <section aria-labelledby="stand-out-title" className="flex flex-col gap-4 pt-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="stand-out-title" className="text-2xl font-bold tracking-tight">
            {t.title}
          </h2>
          <span className="text-sm font-semibold text-muted-foreground">{t.optional}</span>
        </div>
        <p className="text-[0.9375rem] text-label">{t.lead}</p>
      </div>

      {/* Les points de ce bloc déjà gagnés et ceux qui restent. */}
      <div className="flex flex-col gap-2 rounded-[1.5rem] bg-[#f1ebdc] px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
          <span className="font-semibold">{t.score}</span>
          <span className="text-label">
            {remaining > 0 ? (
              <>
                {t.toWinBefore} <b className="text-foreground">{t.points(remaining)}</b>{" "}
                {t.toWinAfter}
              </>
            ) : (
              t.allWon
            )}
          </span>
        </div>
        <div
          className="h-2.5 overflow-hidden rounded-full bg-foreground/10"
          role="img"
          aria-label={`${t.score} : ${t.points(displayPoints(summary.earned))} / ${t.points(displayPoints(summary.max))}`}
        >
          <span className="block h-full rounded-full bg-success" style={{ width: `${share}%` }} />
        </div>
        <p className="text-[0.8125rem] text-label">{t.scoreHint}</p>
      </div>

      <ul className="grid grid-cols-2 gap-2.5">
        {summary.items.map((item) => (
          <li key={item.key} className="flex">
            <Tile
              item={item}
              doneLabel={
                item.key === "realisations"
                  ? t.photosDone(photoCount)
                  : item.key === "certifications"
                    ? t.certsDone(certificationCount)
                    : t.items[item.key].done
              }
            />
          </li>
        ))}
      </ul>

      <Link
        href={"/pro/onboarding/metiers" as AnyRoute}
        className={`ob-sheet flex items-center gap-4 px-4 py-3.5 ${focusRing}`}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-sm font-semibold">{t.budgetTitle}</b>
          <span className="text-[0.8125rem] text-muted-foreground">
            {budgetLabel ? t.budgetSet(budgetLabel) : t.budgetAll}
          </span>
        </span>
        <span className="text-sm font-semibold text-primary-strong">{t.modify}</span>
      </Link>

      <FichePreview preview={preview} />
    </section>
  );
}

function Tile({ item, doneLabel }: { item: StandOutItem; doneLabel: string }) {
  const Icon = ICONS[item.key];
  const texts = t.items[item.key];
  const gain = displayPoints(item.gain);
  const earned = displayPoints(item.earned);
  return (
    <div className="ob-sheet flex w-full flex-col gap-2.5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Icon
          aria-hidden="true"
          className={`size-6 shrink-0 ${item.done ? "text-success" : "text-primary"}`}
        />
        {item.done ? (
          <span className="rounded-pill bg-success-soft px-2.5 py-1 text-xs font-bold whitespace-nowrap text-success">
            {t.gained(earned)}
          </span>
        ) : gain > 0 ? (
          <span className="rounded-pill bg-primary-soft px-2.5 py-1 text-xs font-bold whitespace-nowrap text-primary-strong">
            {item.key === "savoir_faire" ? t.upTo(gain) : t.points(gain)}
          </span>
        ) : null}
      </div>
      <h3 className="text-[1.0625rem] leading-tight font-bold tracking-tight">{texts.title}</h3>
      <p className="text-sm leading-snug text-label max-sm:hidden">{texts.text}</p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2.5 pt-1">
        {item.done ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-success">
              <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
              {doneLabel}
            </span>
            <Link
              href={LINKS[item.key]}
              aria-label={`${t.modify} : ${texts.title}`}
              className={`rounded-sm text-sm font-semibold text-muted-foreground hover:text-foreground ${focusRing}`}
            >
              {t.modify}
            </Link>
          </>
        ) : (
          <ButtonLink
            href={LINKS[item.key]}
            variant="secondary"
            size="sm"
            className="!rounded-pill"
            aria-label={`${texts.action} : ${texts.title}`}
          >
            <Plus aria-hidden="true" className="size-4" />
            {texts.action}
          </ButtonLink>
        )}
      </div>
    </div>
  );
}

/** Ce qui manque encore : une pastille grise, avec un « + ». */
function Slot({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-pill bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground">
      <Plus aria-hidden="true" className="size-3" />
      {label}
    </span>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <span className="rounded-pill bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary-strong">
      {label}
    </span>
  );
}

function FichePreview({ preview }: { preview: StandOutPreview }) {
  const photos = preview.photoUrls.slice(0, 3);
  return (
    <aside aria-label={t.preview} className="ob-sheet ob-fiche flex flex-col gap-3 p-5">
      <span className="text-[0.8125rem] font-semibold text-muted-foreground">{t.preview}</span>
      <div className="flex items-center gap-3">
        {preview.imageUrl ? (
          <Image
            src={preview.imageUrl}
            alt=""
            width={112}
            height={112}
            className="size-14 shrink-0 rounded-full border border-border object-cover"
          />
        ) : (
          <span
            role="img"
            aria-label={t.previewImage}
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong"
          >
            <ImageIcon aria-hidden="true" className="size-6" />
          </span>
        )}
        <span className="flex min-w-0 flex-col">
          <b className="truncate">{preview.name || fr.pro.onboarding.guide.path.company}</b>
          <span className="truncate text-sm text-muted-foreground">{preview.subtitle}</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {preview.diplomaLabel ? (
          <Badge label={preview.diplomaLabel} />
        ) : (
          <Slot label={t.slots.diploma} />
        )}
        {preview.certificationLabel ? (
          <Badge label={preview.certificationLabel} />
        ) : (
          <Slot label={t.slots.certification} />
        )}
        {preview.specialitesCount > 0 ? (
          <Badge label={t.specialites(preview.specialitesCount)} />
        ) : (
          <Slot label={t.slots.specialites} />
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) =>
          photos[i] ? (
            <Image
              key={i}
              src={photos[i]}
              alt={t.previewPhoto(i + 1)}
              width={200}
              height={150}
              className="h-18 w-full rounded-2xl object-cover"
            />
          ) : (
            <span
              key={i}
              role="img"
              aria-label={t.slots.photo}
              className="flex h-18 items-center justify-center rounded-2xl bg-background text-muted-foreground"
            >
              <Camera aria-hidden="true" className="size-5" />
            </span>
          ),
        )}
      </div>
      {preview.presentation && (
        <p className="line-clamp-2 text-[0.8125rem] text-label">{preview.presentation}</p>
      )}
      <p className="text-[0.8125rem] text-muted-foreground">{t.previewHint}</p>
    </aside>
  );
}
