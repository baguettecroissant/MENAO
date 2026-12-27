import { StyleSheet, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

export type SheetKind = "devis" | "avenant" | "facture" | "pv";

const WIDTH = 38;
const HEIGHT = 48;
const FOLD = 7;
const PEN =
  "M2 13c4-7 7-11 9-10 2.400 1.200-5 12-2.500 12.500C11 16 15 6 17.500 6.500c2 .4-2 7 .5 7.500 2.300.5 4-5 6-5 1.700 0 0 4 2 4.500 2.500.6 5-4.500 12-6.500";

/**
 * Petite feuille de papier d'une liste de documents, comme sur le site (F-353, F-444) : les lignes
 * d'un devis, le total d'une facture, les cases d'un PV ; signée au stylo bleu si le document
 * l'est. Décor seul.
 */
export function MiniSheet({
  kind = "devis",
  signed = false,
}: {
  kind?: SheetKind;
  signed?: boolean;
}) {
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
        {kind === "facture" ? (
          <Rect x={19.5} y={37} width={13.5} height={5} fill="#17784e" />
        ) : null}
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

const styles = StyleSheet.create({
  sheet: {
    width: WIDTH,
    height: HEIGHT,
    borderTopRightRadius: FOLD,
    transform: [{ rotate: "-1.6deg" }],
    boxShadow: "0 1px 1px rgba(40, 28, 10, 0.14), 0 4px 7px -2px rgba(40, 28, 10, 0.22)",
  },
});
