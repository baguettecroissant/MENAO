"use client";

import { claimableReward, levelProgress, nextReward, type GradeLevel } from "@menao/core";
import type { Grade } from "@menao/validation";
import { Check, Gift, Target, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ring } from "@/components/pro/live/live-kit";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { markBadgesSeen } from "@/lib/artisan/grade-actions";
import { formatDateNumeric } from "@/lib/format";
import { BadgeIcon } from "./badge-icon";
import { OutfitIllustration } from "./outfit-illustration";
import { RewardForm, type DeliveryDefaults } from "./reward-form";

const t = fr.pro.grade;
type Badge = Grade["badges"][number];

/**
 * « Mon grade MENAO » (F-24, maquettes « Mon grade Menao ») : niveau et points, prochaine
 * récompense (à réclamer au niveau 5), objectifs et badges, progression d'un badge en fenêtre,
 * « Nouveau badge MENAO débloqué ! » pour un badge pas encore montré. Lot 103 (F-247, ADR 0445) :
 * bandeau doré comme l'appli, objectifs en cartes à gauche et badges en grille à droite.
 */
export function GradeScreen({ grade, delivery }: { grade: Grade; delivery: DeliveryDefaults }) {
  const levels: GradeLevel[] = grade.levels.map((l) => ({
    level: l.level,
    xpMin: l.xp_min,
    reward: l.reward,
    rewardDetail: l.reward_detail,
  }));
  const claimedLevels = grade.claims.map((c) => c.level);
  const claimable = claimableReward(levels, grade.level, claimedLevels);
  const claimed = levels.some((l) => l.reward && claimedLevels.includes(l.level));
  const [open, setOpen] = useState<Badge | null>(null);
  const [celebrate, setCelebrate] = useState<Badge | null>(
    grade.badges.find((b) => b.unlocked_at && !b.seen) ?? null,
  );
  const current = grade.objectives.filter((o) => !o.achieved_at);
  const achieved = grade.objectives.filter((o) => o.achieved_at);
  const toEarn = grade.badges.filter((b) => !b.unlocked_at);
  const earned = grade.badges.filter((b) => b.unlocked_at);

  return (
    <main className="flex-1">
      {/* Sous l'en-tête « Ma vitrine » (ADR 0250) : titre de niveau 2. */}
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-6 pb-10 sm:px-6">
        <h2 className="sr-only">{t.title}</h2>
        {claimable && (
          // Maquette du lot 37 : la récompense en grand, en haut de « Mon grade ».
          <section
            aria-labelledby="recompense-titre"
            className="grid gap-6 rounded-card border-2 border-primary bg-surface p-4 shadow-card sm:p-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-7"
          >
            <div className="flex flex-col items-center gap-3 rounded-input bg-primary-soft px-5 py-6 text-center">
              <span className="rounded-chip bg-foreground px-2.5 py-1 text-xs font-bold text-white">
                {t.reward.levelReached(claimable.level)}
              </span>
              <OutfitIllustration className="my-1 h-44" />
              <p className="text-base font-semibold">{claimable.reward}</p>
              {claimable.rewardDetail && (
                <p className="text-sm text-muted-foreground">{claimable.rewardDetail}</p>
              )}
              <p className="text-xs text-muted-foreground">{t.illustrationNote}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <p className="text-[0.8125rem] font-bold tracking-[0.04em] text-primary-strong uppercase">
                  {t.reward.waiting}
                </p>
                <h2 id="recompense-titre" className="text-[1.625rem] leading-tight font-bold">
                  {t.reward.title(delivery.firstName)}
                </h2>
                <p className="text-[0.9375rem] text-muted-foreground">
                  {t.reward.intro(claimable.level)}
                </p>
              </div>
              <RewardForm level={claimable.level} defaults={delivery} />
            </div>
          </section>
        )}
        <LevelHero xp={grade.xp} levels={levels} />
        {!claimable && claimed ? <Alert tone="success">{t.claimed}</Alert> : null}
        <div className="grid grid-cols-1 gap-[1.125rem] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            <Section title={t.board.howTitle}>
              {current.length === 0 && <Alert tone="success">{t.noObjective}</Alert>}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {current.map((o) => (
                  <Objective key={o.code} objective={o} />
                ))}
              </div>
            </Section>
            {achieved.length > 0 && (
              <Section title={t.achievedTitle}>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {achieved.map((o) => (
                    <Objective key={o.code} objective={o} />
                  ))}
                </div>
              </Section>
            )}
          </div>
          <Section
            title={t.board.badgesTitle}
            aside={t.board.badgesCount(earned.length, grade.badges.length)}
          >
            {grade.badges.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noBadge}</p>
            ) : (
              <BadgeGrid badges={[...earned, ...toEarn]} onOpen={setOpen} />
            )}
          </Section>
        </div>
      </div>

      {open && <BadgeDialog badge={open} onClose={() => setOpen(null)} />}
      {celebrate && (
        <NewBadgeDialog
          badge={celebrate}
          onClose={() => {
            setCelebrate(null);
            void markBadgesSeen();
          }}
        />
      )}
    </main>
  );
}

/**
 * Bandeau doré du niveau (lot 103, même écran que l'appli du lot 101) : anneau du niveau, points,
 * cinq paliers et la récompense suivante avec ce qu'il reste à gagner.
 */
function LevelHero({ xp, levels }: { xp: number; levels: readonly GradeLevel[] }) {
  const { current, next, progress } = levelProgress(levels, xp);
  const level = current?.level ?? 1;
  const reward = nextReward(levels, level);
  const percent = Math.round(progress * 100);
  const rewardShare = reward ? Math.min(1, xp / Math.max(1, reward.xpMin)) : 1;
  return (
    <section
      aria-label={t.levelLong(level)}
      className="relative overflow-hidden rounded-[1.625rem] border border-border bg-surface"
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(60%_120%_at_20%_0%,#fde68a_0%,rgb(253_230_138/0)_70%)]"
      />
      <div className="relative grid items-center gap-6 p-5 sm:p-7 lg:grid-cols-[auto_minmax(0,1fr)_16rem] lg:gap-7">
        <span className="relative flex size-32 items-center justify-center self-center justify-self-center">
          <Ring share={progress} size={128} stroke={11} color="#f59e0b" />
          <span className="absolute font-display text-[3.25rem] leading-none font-extrabold text-[#b45309]">
            {level}
          </span>
        </span>
        <div className="flex min-w-0 flex-col gap-3.5">
          <div className="flex flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2 text-[0.78rem] font-bold tracking-[0.08em] text-[#b45309] uppercase">
              {t.yourLevel}
              <span className="rounded-pill bg-[#fef3c7] px-2 py-0.5 tracking-normal normal-case">
                {t.level(level)}
              </span>
            </span>
            <span className="font-display text-[2.125rem] leading-none font-extrabold">
              {t.board.points(xp)}
            </span>
            <span className="text-[0.9rem] text-label">
              {next ? t.board.toNext(next.xpMin - xp, next.level) : t.maxLevel}
            </span>
          </div>
          <ol
            aria-label={t.board.levelsLabel}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="flex gap-0.5"
          >
            {levels.map((l) => {
              const reached = l.level <= level;
              return (
                <li key={l.level} className="flex flex-1 flex-col items-center gap-1.5">
                  <span
                    className={`flex size-[2.375rem] items-center justify-center rounded-full border-2 text-[0.9375rem] font-extrabold ${
                      reached
                        ? "border-[#f59e0b] bg-[#f59e0b] text-white"
                        : "border-[#f59e0b] bg-surface text-[#b45309]"
                    } ${l.level === level ? "shadow-[0_0_0_5px_#fef3c7]" : ""}`}
                  >
                    {l.level}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {t.board.threshold(l.xpMin)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        {reward && (
          <div className="flex flex-col gap-2 rounded-[1.25rem] border border-[#fde68a] bg-surface p-4">
            <span className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex size-[2.625rem] shrink-0 items-center justify-center rounded-[0.85rem] bg-[#fdf0c8] text-[#b45309]"
              >
                <Gift className="size-5" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[0.78rem] text-muted-foreground">
                  {t.board.rewardOf(reward.level)}
                </span>
                <b className="text-[0.9rem] leading-snug">{reward.reward}</b>
              </span>
            </span>
            <span
              aria-hidden="true"
              className="block h-[7px] overflow-hidden rounded-pill bg-[#fef3c7]"
            >
              <span
                className="block h-full rounded-pill bg-[#f59e0b]"
                style={{ width: `${Math.round(rewardShare * 100)}%` }}
              />
            </span>
            <span className="text-[0.78rem] text-muted-foreground">
              {t.board.unlockedAt(reward.level)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-sans text-[0.9375rem] font-semibold">{title}</h2>
        {aside && <span className="text-[0.8125rem] text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Objective({ objective: o }: { objective: Grade["objectives"][number] }) {
  const done = Boolean(o.achieved_at);
  const ratio = o.target > 0 ? Math.min(1, o.progress / o.target) : 0;
  const started = done || o.progress > 0;
  return (
    <div className="flex items-center gap-3.5 rounded-[1.125rem] border border-border bg-surface px-4 py-3.5">
      <span
        aria-hidden="true"
        className={`flex size-[2.625rem] shrink-0 items-center justify-center rounded-[0.85rem] ${
          started ? "bg-[#fdf0c8] text-[#b45309]" : "bg-background text-label"
        }`}
      >
        {done ? <Check className="size-5" strokeWidth={3} /> : <Target className="size-5" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[0.9rem] font-semibold">{o.title}</p>
          <span className="shrink-0 text-[0.8125rem] font-bold text-[#b45309]">
            {t.xpGain(o.xp)}
          </span>
        </div>
        <p className="text-[0.78rem] text-muted-foreground">
          {o.description}
          {done
            ? ` · ${t.achievedOn(formatDateNumeric(o.achieved_at!))}`
            : ` · ${t.progress(o.progress, o.target)}`}
        </p>
        {!done && (
          <div
            role="progressbar"
            aria-label={o.title}
            aria-valuemin={0}
            aria-valuemax={o.target}
            aria-valuenow={o.progress}
            className="h-1.5 overflow-hidden rounded-pill bg-[#f3f1ec]"
          >
            <div
              className="h-full rounded-pill bg-[#f59e0b]"
              style={{ width: `${ratio * 100}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function BadgeGrid({ badges, onOpen }: { badges: Badge[]; onOpen: (badge: Badge) => void }) {
  return (
    <ul className="grid grid-cols-3 gap-2.5">
      {badges.map((b) => (
        <li key={b.code}>
          <button
            type="button"
            onClick={() => onOpen(b)}
            className={`flex h-full w-full flex-col items-center gap-2 rounded-[1.125rem] border border-border bg-surface px-2 py-3.5 text-center transition-shadow hover:shadow-raised focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
              b.unlocked_at ? "" : "opacity-60 grayscale"
            }`}
          >
            <BadgeIcon code={b.code} unlocked={Boolean(b.unlocked_at)} className="size-[3.25rem]" />
            <span className="text-[0.8125rem] leading-tight font-semibold">{b.label}</span>
            {!b.unlocked_at && (
              <span className="h-1 w-full overflow-hidden rounded-pill bg-[#f3f1ec]">
                <span
                  className="block h-full rounded-pill bg-[#f59e0b]"
                  style={{ width: `${Math.min(1, b.progress / b.target) * 100}%` }}
                />
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Fenêtre native (<dialog>) : focus gardé, touche Échap, fond assombri. */
function Dialog({
  label,
  onClose,
  className = "",
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
      className={`m-auto w-[min(26rem,calc(100%-2rem))] rounded-card bg-surface p-0 shadow-raised backdrop:bg-foreground/40 ${className}`}
    >
      {children}
    </dialog>
  );
}

function BadgeDialog({ badge, onClose }: { badge: Badge; onClose: () => void }) {
  return (
    <Dialog label={badge.label} onClose={onClose}>
      <form method="dialog" className="relative flex flex-col items-center gap-3 p-6 text-center">
        <button
          type="submit"
          aria-label={t.close}
          className="absolute top-3 right-3 inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <BadgeIcon code={badge.code} unlocked={Boolean(badge.unlocked_at)} className="size-24" />
        <h2 className="text-lg font-medium">{badge.label}</h2>
        <span className="rounded-pill bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
          {badge.unlocked_at ? t.earnedOn(formatDateNumeric(badge.unlocked_at)) : t.inProgress}
        </span>
        <p className="text-sm text-muted-foreground">{badge.description}</p>
        <div className="flex w-full flex-col gap-2 text-left">
          <div className="flex justify-between text-sm">
            <span className="font-medium">{t.progression}</span>
            <span className="font-medium text-primary">
              {t.progress(badge.progress, badge.target)}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-pill bg-primary-soft">
            <div
              className="h-full rounded-pill bg-primary"
              style={{ width: `${Math.min(1, badge.progress / badge.target) * 100}%` }}
            />
          </div>
          {!badge.unlocked_at && (
            <p className="text-xs text-muted-foreground">
              {t.remaining(badge.target - badge.progress)}
            </p>
          )}
        </div>
        <Button type="submit">{t.continue}</Button>
      </form>
    </Dialog>
  );
}

function NewBadgeDialog({ badge, onClose }: { badge: Badge; onClose: () => void }) {
  return (
    <Dialog label={t.newBadge.title} onClose={onClose} className="overflow-hidden">
      <form method="dialog" className="flex flex-col">
        <div className="flex flex-col items-center gap-5 bg-primary px-6 pt-8 pb-6 text-center">
          <h2 className="text-xl font-medium text-primary-foreground">{t.newBadge.title}</h2>
          <div className="flex w-full flex-col items-center gap-3 rounded-card bg-surface px-5 py-7">
            <BadgeIcon code={badge.code} unlocked className="size-24" />
            <p className="text-lg font-medium">{badge.label}</p>
            <p className="text-sm text-muted-foreground">{badge.description}</p>
            <p className="text-sm font-medium text-primary-strong">{t.newBadge.congrats}</p>
          </div>
        </div>
        <div className="p-5">
          <Button type="submit">{t.newBadge.continue}</Button>
        </div>
      </form>
    </Dialog>
  );
}
