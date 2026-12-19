/**
 * « Appareils connectés » de Mon compte (F-322, ADR 0508) : un nom lisible à partir du user agent
 * d'une session. Aucune adresse ni lieu : le type d'appareil, le système et le navigateur.
 */
export type DeviceKind = "phone" | "tablet" | "computer";

export type DeviceLabel = {
  kind: DeviceKind;
  /** « iPhone », « Mac », « PC Windows », « Android »… */
  device: string;
  /** « Appli MENAO », « Chrome », « Safari »… ; null si inconnu. */
  client: string | null;
};

const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\bOPR\/|\bOpera\b/, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bChrome\/|\bCriOS\//, "Chrome"],
  [/\bSafari\//, "Safari"],
];

export function deviceLabel(userAgent: string | null | undefined): DeviceLabel {
  const ua = userAgent ?? "";
  // Application native : pile réseau iOS (CFNetwork/Darwin) ou Android (okhttp), sans navigateur.
  const app = !/Mozilla\//.test(ua) && /CFNetwork|Darwin|okhttp|Expo/i.test(ua);
  let kind: DeviceKind = "computer";
  let device = "Ordinateur";
  if (/iPad/.test(ua)) [kind, device] = ["tablet", "iPad"];
  else if (/iPhone|iPod/.test(ua) || (app && /CFNetwork|Darwin/.test(ua)))
    [kind, device] = ["phone", "iPhone"];
  else if (/Android/.test(ua) || (app && /okhttp/i.test(ua)))
    [kind, device] = /Mobile|okhttp/i.test(ua)
      ? ["phone", "Android"]
      : ["tablet", "Tablette Android"];
  else if (/Macintosh|Mac OS X/.test(ua)) device = "Mac";
  else if (/Windows/.test(ua)) device = "PC Windows";
  else if (/CrOS/.test(ua)) device = "Chromebook";
  else if (/Linux/.test(ua)) device = "Linux";
  const client = app ? "Appli MENAO" : (BROWSERS.find(([re]) => re.test(ua))?.[1] ?? null);
  return { kind, device, client };
}
