import { CARD_EDGE as EDGE, CARD_H, CARD_W, cardPlan, type CardModel } from "@menao/core";
import type { ReactNode } from "react";
import type { QrData } from "@/lib/qr";
import {
  At,
  CardCall,
  CardFace,
  CardLine,
  CardLogo,
  CardPhone,
  CardQr,
  CardTitle,
  CardVerified,
  CompanyLogo,
  INK,
  quietZone,
  type CardFaceName,
  type CardTexts,
} from "./card-kit";
import type { CardPictures } from "./card-pictures";

export type ArtisanCardData = {
  name: string;
  person: string | null;
  trade: string | null;
  phone: string | null;
  /** Logo des documents (URL signée, ADR 0038). */
  logoUrl: string | null;
  /** L'objet du métier principal, sorti du papier. */
  pictures: CardPictures;
};

export type ArtisanCardTexts = CardTexts & { verified: string };

type FaceProps = { card: ArtisanCardData; qr: QrData; texts: ArtisanCardTexts };

const SMALL_QR = 78;
const TILE_QR = 74;

// ------------------------------------------------------------------ 1. Relief
/** Papier blanc : l'objet du métier sort du papier, sans une goutte d'encre dans le fond. */
function ReliefRecto({ card, qr, texts }: FaceProps) {
  const logo = card.logoUrl;
  const corner = EDGE - quietZone(qr, SMALL_QR, true);
  return (
    <CardFace background={INK.white} picture={card.pictures.relief}>
      <At left={EDGE} top={27} width={226}>
        {logo && (
          <div style={{ marginBottom: 10 }}>
            <CompanyLogo src={logo} height={30} maxWidth={140} />
          </div>
        )}
        <CardTitle
          name={card.name}
          color={INK.night}
          width={226}
          height={logo ? 54 : 92}
          max={logo ? 25 : 30}
          min={13}
          lines={3}
        />
        <div style={{ marginTop: 8 }}>
          <CardLine color={INK.strong} weight={600}>
            {card.trade}
          </CardLine>
        </div>
      </At>
      <At left={corner} bottom={corner} display="flex" alignItems="center" gap={5}>
        <CardQr qr={qr} label={texts.qrAlt} size={SMALL_QR} small />
        <div className="flex flex-col" style={{ gap: 5 }}>
          <div style={{ maxWidth: 178 }}>
            <CardLine color={INK.muted}>{card.person}</CardLine>
          </div>
          <CardPhone phone={card.phone} color={INK.night} />
          <CardVerified label={texts.verified} color={INK.night} symbol={INK.blue} />
        </div>
      </At>
    </CardFace>
  );
}

/** Le dos bleu : la même empreinte, vue de l'autre côté du papier. */
function ReliefVerso({ card, qr, texts }: FaceProps) {
  const size = 150;
  return (
    <CardFace background={INK.blue} picture={card.pictures.creux}>
      <At right={EDGE} top={28} width={size}>
        <CardLogo height={12} color={INK.white} />
      </At>
      <At right={EDGE} top={55}>
        <CardQr qr={qr} label={texts.qrAlt} size={size} tile />
      </At>
      <At right={EDGE} top={214} width={size}>
        <CardCall color={INK.white} size={14.5}>
          {texts.scan}
        </CardCall>
      </At>
    </CardFace>
  );
}

// ------------------------------------------------------------------ 2. Nuit
function NuitRecto({ card, qr, texts }: FaceProps) {
  return (
    <CardFace background={INK.night} picture={card.pictures.nuit}>
      <At left={EDGE} top={card.logoUrl ? 24 : 28}>
        {card.logoUrl ? (
          <CompanyLogo src={card.logoUrl} height={28} maxWidth={130} tile />
        ) : (
          <CardLogo height={12} color={INK.white} />
        )}
      </At>
      <At left={EDGE} bottom={EDGE} width={250}>
        <CardTitle
          name={card.name}
          color={INK.white}
          width={238}
          height={66}
          max={31}
          min={14}
          lines={2}
        />
        <div style={{ marginTop: 7, width: 262 }}>
          <CardLine color={INK.white} weight={600}>
            {card.trade}
          </CardLine>
          <CardLine color="rgb(255 255 255 / 0.72)">{card.person}</CardLine>
        </div>
        <div className="flex items-center" style={{ marginTop: 10, gap: 14 }}>
          <CardPhone phone={card.phone} color={INK.white} />
          <CardVerified label={texts.verified} color={INK.white} symbol="#86a0fb" />
        </div>
      </At>
      <At right={26} bottom={26}>
        <CardQr qr={qr} label={texts.qrAlt} size={TILE_QR} small tile />
      </At>
    </CardFace>
  );
}

function NuitVerso({ qr, texts }: FaceProps) {
  const size = 170;
  const top = (CARD_H - size) / 2;
  return (
    <CardFace background={INK.night}>
      <At left={EDGE} top={top}>
        <CardQr qr={qr} label={texts.qrAlt} size={size} tile />
      </At>
      <At
        left={EDGE + size + 26}
        right={EDGE}
        top={top + 4}
        height={size - 8}
        display="flex"
        flexDirection="column"
        justifyContent="space-between"
      >
        <CardLogo height={15} color={INK.white} />
        <CardCall color={INK.white} size={20.5}>
          {texts.scan}
        </CardCall>
      </At>
    </CardFace>
  );
}

// ------------------------------------------------------------------ 3. Affiche
function AfficheRecto({ card, qr, texts }: FaceProps) {
  return (
    <CardFace background={INK.blue}>
      <At left={EDGE - 1} top={24}>
        <CardTitle
          name={card.name}
          color={INK.white}
          width={CARD_W - 2 * EDGE + 2}
          height={128}
          max={66}
          min={20}
          lines={3}
          leading={0.97}
        />
      </At>
      {/* Avec un logo à côté du QR code, « Artisan vérifié » passe sous le téléphone. */}
      <At left={EDGE} bottom={EDGE} width={card.logoUrl ? 190 : 260}>
        <CardLine color={INK.white} weight={600}>
          {card.trade}
        </CardLine>
        <CardLine color={INK.white}>{card.person}</CardLine>
        <div className="flex flex-wrap items-center" style={{ marginTop: 9, gap: "6px 14px" }}>
          <CardPhone phone={card.phone} color={INK.white} />
          <CardVerified label={texts.verified} color={INK.white} symbol={INK.white} />
        </div>
      </At>
      <At right={26} bottom={26} display="flex" gap={8}>
        {card.logoUrl && (
          <span
            className="flex items-center"
            style={{ height: TILE_QR, padding: "0 9px", borderRadius: 9, background: INK.white }}
          >
            <CompanyLogo src={card.logoUrl} height={44} maxWidth={64} />
          </span>
        )}
        <CardQr qr={qr} label={texts.qrAlt} size={TILE_QR} small tile />
      </At>
    </CardFace>
  );
}

function AfficheVerso({ qr, texts }: FaceProps) {
  const size = 220;
  const quiet = quietZone(qr, size);
  const top = (CARD_H - size) / 2;
  return (
    <CardFace background={INK.white}>
      <At left={EDGE + 2 - quiet} top={top}>
        <CardQr qr={qr} label={texts.qrAlt} size={size} />
      </At>
      <At
        right={EDGE - 4}
        top={top + quiet}
        bottom={top + quiet}
        width={164}
        display="flex"
        flexDirection="column"
        justifyContent="space-between"
      >
        <CardCall color={INK.blue} size={19}>
          {texts.scan}
        </CardCall>
        <CardLogo height={15} color={INK.blue} />
      </At>
    </CardFace>
  );
}

// ------------------------------------------------------------------ 4. Plan
/** Les traits dépassent de la carte : la coupe les prend au bord. */
const OVER = 10;

/** Cote de plan : un trait entre deux petites barres obliques. */
function Dimension({ x1, x2, y, color }: { x1: number; x2: number; y: number; color: string }) {
  return (
    <g stroke={color} fill="none">
      <path d={`M${x1 - 5} ${y}H${x2 + 5}`} strokeWidth={0.9} />
      <path
        d={`M${x1 - 4} ${y + 4}l8 -8M${x2 - 4} ${y + 4}l8 -8`}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </g>
  );
}

function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      width={CARD_W}
      height={CARD_H}
      overflow="visible"
      style={{ position: "absolute", left: 0, top: 0 }}
    >
      {children}
    </svg>
  );
}
const across = (y: number) => `M${-OVER} ${y}H${CARD_W + OVER}`;
const along = (x: number) => `M${x} ${-OVER}V${CARD_H + OVER}`;

/** Le nom tracé comme sur un plan : ses hauteurs, ses bords, et les métiers à la place de la cote. */
function PlanRecto({ card, qr, texts }: FaceProps) {
  const { size, lines, right, rules, dashed, dimension } = cardPlan(card.name, card.trade);
  const corner = EDGE - quietZone(qr, SMALL_QR, true);
  return (
    <CardFace background={INK.white}>
      <Drawing>
        <g fill="none" stroke={INK.blue} strokeOpacity={0.32} strokeWidth={0.7}>
          <path d={rules.map(across).join("") + along(EDGE) + along(right)} />
          <path d={across(dashed)} strokeDasharray="3 3" />
        </g>
        {card.trade && <Dimension x1={EDGE} x2={right} y={dimension} color={INK.blue} />}
        <g
          fill={INK.night}
          fontSize={size}
          fontWeight={700}
          letterSpacing={-0.03 * size}
          style={{ fontFamily: "var(--font-display, 'Inter Tight', sans-serif)" }}
        >
          {lines.map((line, i) => (
            <text key={i} x={EDGE} y={line.baseline} textLength={line.width}>
              {line.text}
            </text>
          ))}
        </g>
      </Drawing>
      <At left={EDGE + 7} top={26}>
        <CardVerified label={texts.verified} color={INK.night} symbol={INK.blue} />
      </At>
      {card.logoUrl && (
        <At right={EDGE} top={22}>
          <CompanyLogo src={card.logoUrl} height={30} maxWidth={120} />
        </At>
      )}
      {card.trade && (
        <At
          left={EDGE}
          width={right - EDGE}
          top={dimension - 9.5}
          textAlign="center"
          lineHeight={1}
        >
          <span
            className="inline-block whitespace-nowrap"
            style={{
              padding: "0 8px",
              background: INK.white,
              color: INK.strong,
              fontSize: 12.5,
              fontWeight: 600,
              lineHeight: "18px",
            }}
          >
            {card.trade}
          </span>
        </At>
      )}
      <At left={EDGE + 7} bottom={EDGE} display="flex" flexDirection="column" gap={4}>
        <CardLine color={INK.muted}>{card.person}</CardLine>
        <CardPhone phone={card.phone} color={INK.night} />
      </At>
      <At right={corner} bottom={corner}>
        <CardQr qr={qr} label={texts.qrAlt} size={SMALL_QR} small />
      </At>
    </CardFace>
  );
}

function PlanVerso({ qr, texts }: FaceProps) {
  const size = 166;
  const top = 60;
  const right = EDGE + size;
  return (
    <CardFace background={INK.strong}>
      <Drawing>
        <path
          d={across(top) + across(top + size) + along(EDGE) + along(right)}
          fill="none"
          stroke={INK.white}
          strokeOpacity={0.34}
          strokeWidth={0.7}
        />
        <Dimension x1={EDGE} x2={right} y={top - 22} color={INK.white} />
      </Drawing>
      <At left={EDGE} top={top}>
        <CardQr qr={qr} label={texts.qrAlt} size={size} tile />
      </At>
      <At
        left={right + 26}
        right={EDGE}
        top={top + 12}
        height={size - 24}
        display="flex"
        flexDirection="column"
        justifyContent="space-between"
      >
        <CardCall color={INK.white} size={20.5}>
          {texts.scan}
        </CardCall>
        <CardLogo height={15} color={INK.white} />
      </At>
    </CardFace>
  );
}

const FACES: Record<CardModel, Record<CardFaceName, (props: FaceProps) => ReactNode>> = {
  relief: { recto: ReliefRecto, verso: ReliefVerso },
  nuit: { recto: NuitRecto, verso: NuitVerso },
  affiche: { recto: AfficheRecto, verso: AfficheVerso },
  plan: { recto: PlanRecto, verso: PlanVerso },
};

/**
 * Une face de la carte de l'artisan au modèle choisi (F-379, ADR 0549) : l'entreprise au recto, le
 * QR code de la fiche au dos (et en petit au recto, pour une carte imprimée sur une seule face).
 */
export function ArtisanCard({
  model,
  face = "recto",
  ...props
}: FaceProps & { model: CardModel; face?: CardFaceName }) {
  const Render = FACES[model][face];
  return <Render {...props} />;
}
