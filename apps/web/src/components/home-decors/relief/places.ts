export type Commune = { code_insee: string; slug: string; nom: string };

/**
 * Communes de lancement sur les deux vues du relief : distance à Nice en km, puis place dans l'image
 * (en %) et proximité (de 0, l'horizon, à 1). Produit par un script (medias/accueils/outils/relief),
 * d'après `commune-coords.ts` et le trait de côte IGN ; ne pas modifier à la main.
 */
export type Place = {
  km: number;
  wide: readonly [number, number, number];
  tall: readonly [number, number, number];
};
export const PLACES: Readonly<Record<string, Place>> = {
  "06088": { km: 1.5, wide: [53.17, 54.38, 0.639], tall: [53.39, 50.59, 0.647] }, // Nice
  "06004": { km: 18.3, wide: [29.65, 70.73, 0.765], tall: [30.78, 60.14, 0.729] }, // Antibes
  "06029": { km: 26.2, wide: [13.85, 74.09, 0.749], tall: [15.42, 62.26, 0.733] }, // Cannes
  "06027": { km: 9.4, wide: [40.22, 57.68, 0.667], tall: [39.52, 52.91, 0.671] }, // Cagnes-sur-Mer
  "06069": { km: 26.6, wide: [14.4, 56.45, 0.624], tall: [10.94, 53.21, 0.659] }, // Grasse
  "06030": { km: 25.3, wide: [15.02, 70.47, 0.725], tall: [15.59, 60.49, 0.722] }, // Le Cannet
  "06123": { km: 6.5, wide: [44.48, 56.73, 0.659], tall: [44.04, 52.22, 0.663] }, // Saint-Laurent-du-Var
  "06083": { km: 21.7, wide: [79.31, 48.28, 0.549], tall: [82.58, 46.1, 0.592] }, // Menton
  "06155": { km: 21.4, wide: [23.2, 71.53, 0.757], tall: [24.32, 60.74, 0.729] }, // Vallauris
  "06079": { km: 31.6, wide: [2.78, 74.99, 0.714], tall: [4.37, 63.05, 0.725] }, // Mandelieu-la-Napoule
  "06157": { km: 12.5, wide: [37.36, 51.37, 0.612], tall: [35.27, 49.37, 0.639] }, // Vence
  "06085": { km: 24.1, wide: [16.94, 66.87, 0.702], tall: [16.58, 58.64, 0.706] }, // Mougins
  "06161": { km: 14.2, wide: [33.42, 61.96, 0.698], tall: [32.91, 55.5, 0.69] }, // Villeneuve-Loubet
  "06033": { km: 10.9, wide: [47.66, 46.75, 0.565], tall: [46.26, 46.02, 0.604] }, // Carros
  "06012": { km: 13.8, wide: [72.01, 51.45, 0.604], tall: [74.17, 48.41, 0.624] }, // Beausoleil
};
