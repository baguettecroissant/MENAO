import { GraduationCap } from "lucide-react";
import type { ReactNode } from "react";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { InView } from "@/components/pro-landing/in-view";
import { PencilTick } from "@/components/pro-landing/plans/pencil";
import { Tag, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { ArtisanProfile } from "@/lib/project/artisans";
import type { AnyRoute } from "@/lib/route";
import { formatProfileDay } from "./format";

const t = fr.search.profile;

type Check = { title: string; detail?: ReactNode; declared?: boolean };

/**
 * Garanties et assurances (F-10, F-358) : la feuille de contrôle de l'équipe, cochée au crayon et
 * tamponnée si le dossier est vérifié. Ce que l'artisan déclare lui-même n'est jamais coché.
 */
export function ProfileGuarantees({
  profile,
  verifiedOn = null,
}: {
  profile: ArtisanProfile;
  /** Date du dernier contrôle du dossier (ADR 0269). */
  verifiedOn?: string | null;
}) {
  const detail = t.verifiedDetail(profile.decennale_exempt);
  const until = (one: { valid_until: string | null; insurer: string | null } | null) =>
    one?.valid_until ? t.decennaleUntil(formatProfileDay(one.valid_until), one.insurer) : undefined;
  const checks: Check[] = [
    ...(profile.verified
      ? [
          {
            title: t.verifiedTitle,
            detail: verifiedOn ? t.verifiedOn(formatProfileDay(verifiedOn), detail) : detail,
          },
        ]
      : []),
    profile.decennale_exempt
      ? { title: t.decennaleExemptTitle, detail: t.decennaleExemptDetail }
      : { title: t.decennaleTitle, detail: until(profile.decennale) },
    ...(profile.rc_pro?.valid_until
      ? [{ title: t.rcProTitle, detail: until(profile.rc_pro) }]
      : []),
    ...(profile.diplome
      ? [
          {
            title: t.diplomaTitle(fr.diplomesMetier[profile.diplome]),
            detail: t.diplomaDetail,
            declared: true,
          },
        ]
      : []),
    ...profile.certifications.map((c) => ({
      title: t.certificationTitle(
        fr.certificationTypes[c.type as keyof typeof fr.certificationTypes] ?? c.type,
      ),
      detail: t.certificationDetail(c.numero, formatProfileDay(c.valid_until)),
    })),
    ...(profile.rge.length > 0
      ? [
          {
            title: t.rgeTitle,
            detail: (
              <>
                {t.rgeDetail}
                <span className="mt-2 flex flex-wrap gap-1.5">
                  {profile.rge.map((q) => (
                    <Tag key={q.domain}>{q.domain}</Tag>
                  ))}
                </span>
              </>
            ),
          },
        ]
      : []),
  ];

  return (
    <section aria-label={t.guarantees}>
      <InView amount={0.2}>
        <PaperSheet stamp={profile.verified ? t.verifiedBadge : null} className="fp-check">
          <h2 className="fp-heading">{t.guarantees}</h2>
          <ul>
            {checks.map(({ title, detail, declared }, i) => (
              <li key={title}>
                {declared ? (
                  <GraduationCap aria-hidden="true" className="fp-declared" />
                ) : (
                  <span aria-hidden="true" className="fp-box">
                    <PencilTick n={i} delay={250 + i * 180} />
                  </span>
                )}
                <div>
                  <p className="font-semibold">{title}</p>
                  {detail && <p className="text-[0.9375rem] text-label">{detail}</p>}
                </div>
              </li>
            ))}
          </ul>
          <TextLink href={"/garanties#guarantees-checks" as AnyRoute} className="fp-how">
            {fr.seo.artisan.controlsLink}
          </TextLink>
        </PaperSheet>
      </InView>
    </section>
  );
}
