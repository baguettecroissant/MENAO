import type { StaticImageData } from "next/image";

/** Une photo de la page en deux cadrages : grand écran, et téléphone ou tablette debout. */
export type Shot = { wide: StaticImageData; tall: StaticImageData };
