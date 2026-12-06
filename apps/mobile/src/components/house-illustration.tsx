import { LOGEMENT_COLORS } from "@menao/ui-tokens";
import Svg, { Circle, Line, Path, Polyline, Rect } from "react-native-svg";

/**
 * Illustration au trait de la maison (F-237, lot 96) : fenêtres éclairées, rouleau et clé, même
 * famille que la page 404 du site. Pas de personnage. Tracé repris de la maquette (`maison()`).
 */
export function HouseIllustration({
  width = 118,
  stroke = "#ffffff",
  fill = "rgba(255, 255, 255, 0.14)",
  light = LOGEMENT_COLORS.light,
}: {
  width?: number;
  stroke?: string;
  fill?: string;
  light?: string;
}) {
  return (
    <Svg
      width={width}
      height={Math.round((width * 200) / 260)}
      viewBox="0 0 260 200"
      fill="none"
      stroke={stroke}
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <Line x1={18} y1={182} x2={242} y2={182} strokeDasharray="2 9" />
      <Path d="M62 98v84h116V98" fill={fill} />
      <Polyline points="46 104 120 40 194 104" />
      <Path d="M150 66V48h16v32" />
      <Rect x={74} y={112} width={26} height={24} rx={3} fill={light} />
      <Line x1={87} y1={112} x2={87} y2={136} />
      <Line x1={74} y1={124} x2={100} y2={124} />
      <Rect x={140} y={112} width={26} height={24} rx={3} fill={light} />
      <Line x1={153} y1={112} x2={153} y2={136} />
      <Line x1={140} y1={124} x2={166} y2={124} />
      <Path d="M107 182v-40a3 3 0 0 1 3-3h20a3 3 0 0 1 3 3v40" />
      <Circle cx={127} cy={162} r={1.5} fill={stroke} />
      <Rect x={200} y={116} width={36} height={14} rx={5} fill={fill} />
      <Path d="M236 123h6v14h-24v10" />
      <Rect x={214} y={147} width={8} height={30} rx={3} />
      <Path d="M30 150l14 14M26 146a7 7 0 0 0 9-9l-4 4-4-1-1-4 4-4a7 7 0 0 0-9 9l12 12" />
      <Path d="M36 52v10M31 57h10M214 42v8M210 46h8" strokeWidth={2.5} />
      <Circle cx={196} cy={24} r={3} strokeWidth={2} />
      <Circle cx={60} cy={30} r={2.5} strokeWidth={2} />
    </Svg>
  );
}
