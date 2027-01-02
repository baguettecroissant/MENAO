import { ArrowLeft, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtisanDoor } from "@/components/artisan-profile/artisan-door";
import {
  formatProfileDay,
  profileTrade,
  profileTradeCode,
} from "@/components/artisan-profile/format";
import { ProfileBody, ProfileHeader } from "@/components/artisan-profile/profile-view";
import type { PublicReview } from "@/components/review/review-list";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getArtisanProfile, getArtisanReviews, publicUrl } from "@/lib/project/artisans";
import { sendPagePath } from "@/lib/project/paths";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.search.profile;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const publishedFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

export const metadata: Metadata = { robots: { index: false } };

/** Fiche artisan (F-10), maquette « Fiche artisan ». Jamais de téléphone ni d'e-mail. */
export default async function ArtisanProfilePage({
  params,
}: PageProps<"/recherche/[id]/artisans/[artisanId]">) {
  const { id, artisanId } = await params;
  if (!UUID.test(id) || !UUID.test(artisanId)) notFound();
  const supabase = await createClient();
  const [{ data: project }, profile, reviewRows, { data: auth }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, trade_code, ville_nom, trades(label)")
      .eq("id", id)
      .maybeSingle(),
    getArtisanProfile(supabase, artisanId),
    getArtisanReviews(supabase, artisanId),
    supabase.auth.getClaims(),
  ]);
  if (!project || !profile) notFound();
  // Signalement d'un avis depuis un compte connecté (pas une session anonyme de recherche).
  const canReport = Boolean(auth && !auth.claims.is_anonymous);
  const reviews: PublicReview[] = reviewRows.map((row) => ({
    id: row.review_id,
    author: row.author_name,
    publishedOn: publishedFormat.format(new Date(row.created_at)),
    receivedOn: formatProfileDay(row.experience_on),
    score: row.score,
    comment: row.comment,
    reply: row.reply,
  }));
  const photos = profile.photos.map((p) => publicUrl(supabase, "portfolio", p));
  const avatar = profile.avatar_path ? publicUrl(supabase, "avatars", profile.avatar_path) : null;
  const requestHref = sendPagePath(id, [profile.id]) as AnyRoute;
  // « Sélectionner cet artisan » (maquette FicheParcoursNette, lot 48) : retour aux artisans
  // trouvés avec cet artisan déjà coché.
  const selectHref = `/recherche/${id}/artisans?choisi=${profile.id}` as AnyRoute;
  const projectLine = [(project.trades as { label: string } | null)?.label, project.ville_nom]
    .filter(Boolean)
    .join(" · ");

  const selectButton = (
    <>
      <Check aria-hidden="true" className="size-4" />
      {t.select}
    </>
  );

  // Refonte « Nette » (lot 48, ADR 0317) puis ADR 0539 : retour aux artisans trouvés, le mur de
  // l'artisan, sa fiche à gauche et, à droite, sa porte avec « Votre projet ».
  return (
    <main className="fp-page bg-background">
      <ProfileHeader
        profile={profile}
        avatar={avatar}
        photos={photos}
        name={profile.display_name}
        trade={profileTrade(profile, project.trade_code)}
        tradeCode={profileTradeCode(profile, project.trade_code)}
        top={
          <Link
            href={`/recherche/${id}/artisans` as AnyRoute}
            className="inline-flex min-h-touch items-center gap-1.5 text-[0.9375rem] font-semibold hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.backToResults}
          </Link>
        }
      />
      <ProfileBody
        profile={profile}
        photos={photos}
        reviews={reviews}
        canReport={canReport}
        aside={
          <ArtisanDoor name={profile.display_name}>
            <h2 className="font-display text-xl leading-tight font-bold tracking-tight">
              {t.projectTitle}
            </h2>
            {projectLine && <p className="text-label">{projectLine}</p>}
            <ButtonLink href={selectHref} variant="dark" size="lg" className="door-card-cta">
              {selectButton}
            </ButtonLink>
            <p className="door-card-cta text-center text-sm text-muted-foreground">
              {t.selectHint}
            </p>
            <p className="border-t border-border pt-4 text-center">
              <Link
                href={requestHref}
                className="font-semibold text-primary-strong hover:underline"
              >
                {t.requestOnly}
              </Link>
            </p>
          </ArtisanDoor>
        }
        bar={
          <>
            <ButtonLink href={selectHref} variant="dark" size="lg" block>
              {selectButton}
            </ButtonLink>
            <p className="text-center text-sm text-muted-foreground">{t.selectHint}</p>
          </>
        }
      />
    </main>
  );
}
