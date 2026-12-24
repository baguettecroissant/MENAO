import { CircleCheck } from "lucide-react";
import type { Shot } from "@/components/decors/page/shot";
import { EdgeBands } from "@/components/auth/edge-bands";
import { Logo } from "@/components/brand/logo";
import { CallbackLink } from "@/components/pro-landing/callback-link";
import { CampaignCodeBanner } from "@/components/pro-landing/campaign-code-banner";
import { CampaignTradePicker } from "@/components/pro-landing/campaign-trade-picker";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import mur from "../assets/mur-metiers.avif";
import { ClipBoard } from "../paper";
import "../pro/pro.css";
import { ScenePicture } from "../scene-picture";
import "../site-decors.css";
import murLarge from "./assets/mur-large.avif";
import "./join-head.css";

const t = fr.pro.landing;
const WALL: Shot = { wide: murLarge, tall: mur };

/**
 * Haut de la page des campagnes (ADR 0266, F-348) : les outils de tous les métiers au pied d'un mur
 * au soleil, et la première question de l'inscription sur une feuille accrochée au mur.
 */
export function JoinHead({
  trades,
}: {
  trades: readonly { readonly code: string; readonly label: string }[];
}) {
  return (
    <header className="jn-head" data-edge-top="#f4dcba">
      <EdgeBands />
      <ScenePicture shot={WALL} priority className="jn-picture" photoClassName="jn-photo" />
      <div className="sd-wrap jn-bar">
        <span className="flex items-center gap-2.5">
          <Logo className="jn-logo" />
          <span className="rounded-chip bg-foreground px-2 py-0.5 text-xs font-bold text-white">
            {t.campaign.badge}
          </span>
        </span>
        <CallbackLink className="max-sm:hidden" />
      </div>
      <div className="sd-wrap jn-body">
        <div className="jn-text">
          <CampaignCodeBanner />
          <h1 className="sd-title">
            {frenchSpacing(t.hero.titleLead)} {frenchSpacing(t.hero.titleAccent)}
          </h1>
          <p className="sd-lead">{frenchSpacing(t.campaign.subtitle)}</p>
        </div>
        <div className="pl-grow jn-sheet">
          <ClipBoard>
            <CampaignTradePicker trades={trades} />
          </ClipBoard>
        </div>
        {/* Sur téléphone, les mêmes engagements suivent en grands chiffres. */}
        <ul className="sd-checks jn-checks">
          {t.hero.proofs.map((proof) => (
            <li key={proof}>
              <CircleCheck aria-hidden="true" />
              {proof}
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}
