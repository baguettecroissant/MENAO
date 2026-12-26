import {
  CARD_EDGE as EDGE,
  CARD_H,
  CARD_W,
  cardPlan,
  type CardModel,
  type CardObject,
} from "@menao/core";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Text as SvgText } from "react-native-svg";
import { theme } from "@/ui/theme";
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
  useUnits,
  type CardFaceName,
  type CardQrData,
} from "./card-kit";
import { CARD_PICTURES } from "./card-pictures";

const { font } = theme;

export type ArtisanCardData = {
  name: string;
  person: string | null;
  trade: string | null;
  phone: string | null;
  /** Logo des documents (URL signée, ADR 0038). */
  logoUrl: string | null;
  /** Objet du métier principal. */
  object: CardObject;
  /** « Artisan vérifié », sinon rien. */
  verified: string | null;
  /** Phrase du verso. */
  scan: string;
};

type FaceProps = { card: ArtisanCardData; qr: CardQrData; width: number };

const SMALL_QR = 78;
const TILE_QR = 74;

// ------------------------------------------------------------------ 1. Relief
function ReliefRecto({ card, qr, width }: FaceProps) {
  const logo = card.logoUrl;
  const corner = EDGE - quietZone(qr, SMALL_QR, true);
  return (
    <CardFace width={width} background={INK.white} picture={CARD_PICTURES[card.object].relief}>
      <At left={EDGE} top={27} width={240} gap={8}>
        {logo ? <CompanyLogo uri={logo} height={30} maxWidth={140} /> : null}
        <CardTitle
          name={card.name}
          color={INK.night}
          width={226}
          height={logo ? 54 : 92}
          max={logo ? 25 : 30}
          min={13}
          lines={3}
        />
        <CardLine color={INK.strong} strong>
          {card.trade}
        </CardLine>
      </At>
      <At left={corner} bottom={corner} gap={5} style={styles.row}>
        <CardQr qr={qr} size={SMALL_QR} small />
        <Column gap={5} width={178}>
          <CardLine color={INK.muted}>{card.person}</CardLine>
          <CardPhone phone={card.phone} color={INK.night} />
          <CardVerified label={card.verified} color={INK.night} symbol={INK.blue} />
        </Column>
      </At>
    </CardFace>
  );
}

function ReliefVerso({ card, qr, width }: FaceProps) {
  const size = 150;
  return (
    <CardFace width={width} background={INK.blue} picture={CARD_PICTURES[card.object].creux}>
      <At right={EDGE} top={28} width={size}>
        <CardLogo height={12} color={INK.white} />
      </At>
      <At right={EDGE} top={55}>
        <CardQr qr={qr} size={size} tile />
      </At>
      {/* Un peu moins large que le QR code : la phrase se coupe en deux lignes égales. */}
      <At left={CARD_W - EDGE - size} top={214} width={140}>
        <CardCall color={INK.white} size={14.5}>
          {card.scan}
        </CardCall>
      </At>
    </CardFace>
  );
}

// ------------------------------------------------------------------ 2. Nuit
function NuitRecto({ card, qr, width }: FaceProps) {
  return (
    <CardFace width={width} background={INK.night} picture={CARD_PICTURES[card.object].nuit}>
      <At left={EDGE} top={card.logoUrl ? 24 : 28}>
        {card.logoUrl ? (
          <CompanyLogo uri={card.logoUrl} height={28} maxWidth={130} tile />
        ) : (
          <CardLogo height={12} color={INK.white} />
        )}
      </At>
      <At left={EDGE} bottom={EDGE} width={270} gap={7}>
        <CardTitle
          name={card.name}
          color={INK.white}
          width={238}
          height={66}
          max={31}
          min={14}
          lines={2}
        />
        <Column gap={0}>
          <CardLine color={INK.white} strong>
            {card.trade}
          </CardLine>
          <CardLine color="rgba(255, 255, 255, 0.72)">{card.person}</CardLine>
        </Column>
        <Contact card={card} color={INK.white} symbol={INK.sky} />
      </At>
      <At right={26} bottom={26}>
        <CardQr qr={qr} size={TILE_QR} small tile />
      </At>
    </CardFace>
  );
}

function NuitVerso({ card, qr, width }: FaceProps) {
  const size = 170;
  const top = (CARD_H - size) / 2;
  return (
    <CardFace width={width} background={INK.night}>
      <At left={EDGE} top={top}>
        <CardQr qr={qr} size={size} tile />
      </At>
      <At
        left={EDGE + size + 26}
        right={EDGE - 12}
        top={top + 4}
        height={size - 8}
        style={styles.between}
      >
        <CardLogo height={15} color={INK.white} />
        <CardCall color={INK.white} size={20.5}>
          {card.scan}
        </CardCall>
      </At>
    </CardFace>
  );
}

// ------------------------------------------------------------------ 3. Affiche
function AfficheRecto({ card, qr, width }: FaceProps) {
  const z = (units: number) => (units * width) / CARD_W;
  return (
    <CardFace width={width} background={INK.blue}>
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
      <At left={EDGE} bottom={EDGE} width={card.logoUrl ? 190 : 262} gap={9}>
        <Column gap={0}>
          <CardLine color={INK.white} strong>
            {card.trade}
          </CardLine>
          <CardLine color={INK.white}>{card.person}</CardLine>
        </Column>
        <Contact card={card} color={INK.white} symbol={INK.white} />
      </At>
      <At right={26} bottom={26} gap={8} style={styles.row}>
        {card.logoUrl ? (
          <View
            style={[
              styles.center,
              {
                height: z(TILE_QR),
                paddingHorizontal: z(9),
                borderRadius: z(9),
                backgroundColor: INK.white,
              },
            ]}
          >
            <CompanyLogo uri={card.logoUrl} height={44} maxWidth={64} />
          </View>
        ) : null}
        <CardQr qr={qr} size={TILE_QR} small tile />
      </At>
    </CardFace>
  );
}

function AfficheVerso({ card, qr, width }: FaceProps) {
  const size = 220;
  const quiet = quietZone(qr, size);
  const top = (CARD_H - size) / 2;
  return (
    <CardFace width={width} background={INK.white}>
      <At left={EDGE + 2 - quiet} top={top}>
        <CardQr qr={qr} size={size} />
      </At>
      <At
        right={EDGE - 12}
        top={top + quiet}
        bottom={top + quiet}
        width={172}
        style={styles.between}
      >
        <CardCall color={INK.blue} size={19}>
          {card.scan}
        </CardCall>
        <CardLogo height={15} color={INK.blue} />
      </At>
    </CardFace>
  );
}

// ------------------------------------------------------------------ 4. Plan
const across = (y: number) => `M0 ${y}H${CARD_W}`;
const along = (x: number) => `M${x} 0V${CARD_H}`;

/** Cote de plan : un trait entre deux petites barres obliques. */
function Dimension({ x1, x2, y, color }: { x1: number; x2: number; y: number; color: string }) {
  return (
    <G stroke={color} fill="none">
      <Path d={`M${x1 - 5} ${y}H${x2 + 5}`} strokeWidth={0.9} />
      <Path
        d={`M${x1 - 4} ${y + 4}l8 -8M${x2 - 4} ${y + 4}l8 -8`}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </G>
  );
}

function Drawing({ width, children }: { width: number; children: ReactNode }) {
  return (
    <Svg
      width={width}
      height={(width * CARD_H) / CARD_W}
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      style={StyleSheet.absoluteFill}
      aria-hidden
    >
      {children}
    </Svg>
  );
}

/** Le nom tracé comme sur un plan : ses hauteurs, ses bords, et les métiers à la place de la cote. */
function PlanRecto({ card, qr, width }: FaceProps) {
  const { size, lines, right, rules, dashed, dimension } = cardPlan(card.name, card.trade);
  const corner = EDGE - quietZone(qr, SMALL_QR, true);
  const z = (units: number) => (units * width) / CARD_W;
  return (
    <CardFace width={width} background={INK.white}>
      <Drawing width={width}>
        <G fill="none" stroke={INK.blue} strokeOpacity={0.32} strokeWidth={0.7}>
          <Path d={rules.map(across).join("") + along(EDGE) + along(right)} />
          <Path d={across(dashed)} strokeDasharray="3 3" />
        </G>
        {card.trade ? <Dimension x1={EDGE} x2={right} y={dimension} color={INK.blue} /> : null}
        {lines.map((line, i) => (
          <SvgText
            key={i}
            x={EDGE}
            y={line.baseline}
            fill={INK.night}
            fontFamily={font.display}
            fontSize={size}
            letterSpacing={-0.03 * size}
          >
            {line.text}
          </SvgText>
        ))}
      </Drawing>
      <At left={EDGE + 7} top={26}>
        <CardVerified label={card.verified} color={INK.night} symbol={INK.blue} />
      </At>
      {card.logoUrl ? (
        <At right={EDGE} top={22}>
          <CompanyLogo uri={card.logoUrl} height={30} maxWidth={120} />
        </At>
      ) : null}
      {card.trade ? (
        <At left={EDGE} width={right - EDGE} top={dimension - 9} height={18} style={styles.center}>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={{
              includeFontPadding: false,
              paddingHorizontal: z(8),
              backgroundColor: INK.white,
              fontFamily: font.semibold,
              fontSize: z(12.5),
              lineHeight: z(18),
              color: INK.strong,
            }}
          >
            {card.trade}
          </Text>
        </At>
      ) : null}
      <At left={EDGE + 7} bottom={EDGE} width={270} gap={4}>
        <CardLine color={INK.muted}>{card.person}</CardLine>
        <CardPhone phone={card.phone} color={INK.night} />
      </At>
      <At right={corner} bottom={corner}>
        <CardQr qr={qr} size={SMALL_QR} small />
      </At>
    </CardFace>
  );
}

function PlanVerso({ card, qr, width }: FaceProps) {
  const size = 166;
  const top = 60;
  const right = EDGE + size;
  return (
    <CardFace width={width} background={INK.strong}>
      <Drawing width={width}>
        <Path
          d={across(top) + across(top + size) + along(EDGE) + along(right)}
          fill="none"
          stroke={INK.white}
          strokeOpacity={0.34}
          strokeWidth={0.7}
        />
        <Dimension x1={EDGE} x2={right} y={top - 22} color={INK.white} />
      </Drawing>
      <At left={EDGE} top={top}>
        <CardQr qr={qr} size={size} tile />
      </At>
      <At
        left={right + 26}
        right={EDGE - 12}
        top={top + 12}
        height={size - 24}
        style={styles.between}
      >
        <CardCall color={INK.white} size={20.5}>
          {card.scan}
        </CardCall>
        <CardLogo height={15} color={INK.white} />
      </At>
    </CardFace>
  );
}

// ------------------------------------------------------------------ Mises en page communes
function Column({ gap, width, children }: { gap: number; width?: number; children: ReactNode }) {
  const z = useUnits();
  return <View style={{ gap: z(gap), ...(width ? { width: z(width) } : null) }}>{children}</View>;
}

/** Téléphone puis « Artisan vérifié », sur la même ligne si elle suffit. */
function Contact({
  card,
  color,
  symbol,
}: {
  card: ArtisanCardData;
  color: string;
  symbol: string;
}) {
  const z = useUnits();
  return (
    <View style={[styles.row, styles.wrap, { columnGap: z(14), rowGap: z(6), marginTop: z(2) }]}>
      <CardPhone phone={card.phone} color={color} />
      <CardVerified label={card.verified} color={color} symbol={symbol} />
    </View>
  );
}

const FACES: Record<CardModel, Record<CardFaceName, (props: FaceProps) => ReactNode>> = {
  relief: { recto: ReliefRecto, verso: ReliefVerso },
  nuit: { recto: NuitRecto, verso: NuitVerso },
  affiche: { recto: AfficheRecto, verso: AfficheVerso },
  plan: { recto: PlanRecto, verso: PlanVerso },
};

/** Une face de la carte de l'artisan au modèle choisi, les mêmes que sur le site (ADR 0549). */
export function ArtisanCard({
  model,
  face,
  ...props
}: FaceProps & { model: CardModel; face: CardFaceName }) {
  const Render = FACES[model][face];
  return <Render {...props} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  wrap: { flexWrap: "wrap" },
  center: { alignItems: "center", justifyContent: "center" },
  between: { justifyContent: "space-between" },
});
