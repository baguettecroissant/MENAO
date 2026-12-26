import { CARD_EDGE as EDGE } from "@menao/core";
import type { QrData } from "@/lib/qr";
import niceJour from "./assets/nice-jour.webp";
import niceNuit from "./assets/nice-nuit.webp";
import {
  At,
  CardCall,
  CardFace,
  CardLine,
  CardLogo,
  CardPhone,
  CardQr,
  CardTitle,
  INK,
  quietZone,
  type CardFaceName,
  type CardTexts,
} from "./card-kit";

export type AdvisorCardData = {
  name: string;
  /** « Conseiller MENAO · Code SARAH06 ». */
  role: string;
  phone: string | null;
};

/**
 * Carte du conseiller MENAO (F-379, ADR 0549) : Nice, où MENAO est né, gravée dans le papier blanc
 * au recto ; la même ville la nuit au dos, sous le QR code qui mène à l'inscription avec son code.
 */
export function AdvisorCard({
  face = "recto",
  card,
  qr,
  texts,
}: {
  face?: CardFaceName;
  card: AdvisorCardData;
  qr: QrData;
  texts: CardTexts;
}) {
  if (face === "verso") {
    return (
      <CardFace background={INK.night} picture={niceNuit.src}>
        <At left={EDGE} top={30}>
          <CardLogo height={17} color={INK.white} />
        </At>
        <At left={EDGE} top={76} width={190}>
          <CardCall color={INK.white} size={22}>
            {texts.scan}
          </CardCall>
        </At>
        <At right={EDGE} top={EDGE}>
          <CardQr qr={qr} label={texts.qrAlt} size={132} tile />
        </At>
      </CardFace>
    );
  }
  return (
    <CardFace background={INK.white} picture={niceJour.src}>
      <At left={EDGE} top={27}>
        <CardLogo height={11.5} color={INK.blue} />
      </At>
      <At left={EDGE} top={56}>
        <CardTitle
          name={card.name}
          color={INK.night}
          width={262}
          height={28}
          max={26}
          min={14}
          lines={1}
        />
        <div style={{ marginTop: 4 }}>
          <CardLine color={INK.muted} size={12}>
            {card.role}
          </CardLine>
        </div>
        <div style={{ marginTop: 7 }}>
          <CardPhone phone={card.phone} color={INK.night} size={16.5} />
        </div>
      </At>
      <At right={EDGE - quietZone(qr, 78, true)} top={EDGE - quietZone(qr, 78, true)}>
        <CardQr qr={qr} label={texts.qrAlt} size={78} small />
      </At>
    </CardFace>
  );
}
