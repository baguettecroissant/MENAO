import { frenchSpacing } from "@/lib/site/typography";

/** Grand titre des sections de la page /pro (F-348) : titre et chapeau, sans surtitre. */
export function Headline({
  id,
  title,
  subtitle,
  align = "left",
  className = "",
}: {
  id: string;
  title: string;
  subtitle?: string;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div
      className={`pl-rise flex flex-col gap-4 lg:gap-6 ${align === "center" ? "mx-auto max-w-4xl items-center text-center" : "max-w-3xl"} ${className}`}
    >
      <h2
        id={id}
        className="text-[clamp(2.125rem,9vw,2.875rem)] leading-[1.03] font-bold tracking-[-0.035em] text-balance lg:text-[clamp(3rem,4.7vw,4.5rem)]"
      >
        {frenchSpacing(title)}
      </h2>
      {subtitle && (
        <p
          className={`max-w-[40rem] text-lg leading-snug text-label lg:text-[1.375rem] ${align === "center" ? "text-balance" : "text-pretty"}`}
        >
          {frenchSpacing(subtitle)}
        </p>
      )}
    </div>
  );
}
