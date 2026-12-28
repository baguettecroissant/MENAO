import { StyleSheet, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

export type SheetKind =
  "devis" | "avenant" | "facture" | "a_payer" | "avoir" | "pv" | "ticket" | "sans_piece";

/** Couleur du total, en bas d'une facture : payée, à régler, ou un avoir. */
const TOTAL: Partial<Record<SheetKind, string>> = {
  facture: "#17784e",
  a_payer: "#d97706",
  avoir: "#8a93a6",
};

const WIDTH = 38;
const HEIGHT = 48;
const FOLD = 7;
const TICKET = 30;
const PEN =
  "M2 13c4-7 7-11 9-10 2.400 1.200-5 12-2.500 12.500C11 16 15 6 17.500 6.500c2 .4-2 7 .5 7.500 2.300.5 4-5 6-5 1.700 0 0 4 2 4.500 2.500.6 5-4.500 12-6.500";

/**
 * Petite feuille de papier d'une liste de documents, comme sur le site (F-353, F-444) : les lignes
 * d'un devis, le total d'une facture, les cases d'un PV, le ticket d'une dépense ou un cadre vide
 * quand le justificatif manque ; signée au stylo bleu si le document l'est. Décor seul.
 */
export function MiniSheet({
  kind = "devis",
  signed = false,
}: {
  kind?: SheetKind;
  signed?: boolean;
}) {
  if (kind === "sans_piece") return <View aria-hidden style={styles.missing} />;
  if (kind === "ticket") return <Ticket />;
  const total = TOTAL[kind];
  const pv = kind === "pv";
  const gap = pv ? 5 : 4;
  return (
    <View aria-hidden style={styles.sheet}>
      <Svg width={WIDTH} height={HEIGHT}>
        <Defs>
          <LinearGradient id="feuille" x1="0" y1="0" x2="0.2" y2="1">
            <Stop offset="0" stopColor="#ffffff" />
            <Stop offset="1" stopColor="#f6f4ee" />
          </LinearGradient>
        </Defs>
        <Path
          d={`M0.500 0.500H${WIDTH - FOLD}L${WIDTH - 0.5} ${FOLD}V${HEIGHT - 0.5}H0.500Z`}
          fill="url(#feuille)"
          stroke="#171e32"
          strokeOpacity={0.13}
        />
        <Path d={`M${WIDTH - FOLD} 0.500V${FOLD}H${WIDTH - 0.5}Z`} fill="#dfe3ec" />
        <Rect x={5} y={6} width={12.5} height={3} fill="#2a45c4" />
        {Array.from({ length: pv ? 5 : 5 }, (_, i) => {
          const y = (pv ? 16 : 14) + i * gap;
          return (
            <G key={y}>
              <Rect x={pv ? 13 : 5} y={y} width={pv ? 20 : 28} height={1} fill="#c3c9d6" />
              {pv ? <Rect x={5} y={y - 1} width={3} height={3} fill="#17784e" /> : null}
            </G>
          );
        })}
        {total ? <Rect x={19.5} y={37} width={13.5} height={5} fill={total} /> : null}
        {signed ? (
          <G transform="translate(12 33) scale(0.575)">
            <Path
              d={PEN}
              fill="none"
              stroke="#1d3fbd"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </G>
        ) : null}
      </Svg>
    </View>
  );
}

/** Ticket de caisse au bord dentelé. */
function Ticket() {
  return (
    <View aria-hidden style={styles.ticket}>
      <Svg width={TICKET} height={HEIGHT}>
        <Path
          d="M0.500 0.500H29.500V45L27 47.500 24.600 45 22.200 47.500 19.800 45 17.400 47.500 15 45 12.600 47.500 10.200 45 7.800 47.500 5.400 45 3 47.500 0.500 45Z"
          fill="#faf8f2"
          stroke="#171e32"
          strokeOpacity={0.13}
        />
        <Rect x={8} y={6} width={14} height={3} fill="#4b5468" />
        {[14, 18, 22, 26, 30].map((y) => (
          <Rect key={y} x={4} y={y} width={22} height={1} fill="#c3c9d6" />
        ))}
        <Rect x={14} y={35.5} width={12} height={4} fill="#111728" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    width: WIDTH,
    height: HEIGHT,
    borderTopRightRadius: FOLD,
    transform: [{ rotate: "-1.6deg" }],
    boxShadow: "0 1px 1px rgba(40, 28, 10, 0.14), 0 4px 7px -2px rgba(40, 28, 10, 0.22)",
  },
  // Même largeur que la feuille, marges comprises : les titres restent alignés.
  ticket: {
    width: TICKET,
    height: HEIGHT,
    marginHorizontal: (WIDTH - TICKET) / 2,
    transform: [{ rotate: "-1.6deg" }],
  },
  missing: {
    width: TICKET,
    height: HEIGHT,
    marginHorizontal: (WIDTH - TICKET) / 2,
    borderRadius: 4,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#b9c0cd",
  },
});
