import type { StaticImageData } from "next/image";

/**
 * Téléphone de la page /pro (F-348) : capture entière de l'application (barre d'état comprise),
 * dans un cadre dessiné en code. Compte de démonstration, données fictives.
 */
export function ScreenPhone({
  screen,
  alt,
  className = "",
}: {
  screen: StaticImageData;
  alt: string;
  className?: string;
}) {
  return (
    <div
      className={`relative rounded-[15.5%/7.2%] bg-[#0c0f1c] p-[2.6%] shadow-[0_40px_80px_-30px_rgb(11_20_56/0.55),inset_0_0_0_1px_rgb(255_255_255/0.12)] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
      <img
        src={screen.src}
        alt={alt}
        width={screen.width}
        height={screen.height}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full rounded-[13.6%/6.25%]"
      />
      <span
        aria-hidden="true"
        className="absolute top-[2.7%] left-1/2 h-[3.4%] w-[29%] -translate-x-1/2 rounded-full bg-[#0c0f1c]"
      />
    </div>
  );
}
