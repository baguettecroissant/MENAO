import type { ComponentProps, ReactNode } from "react";

/** Téléphone des décors : l'heure, la barre d'état, et les écrans empilés. */
export function Phone({
  clock,
  className = "",
  children,
  ...props
}: { clock: string; children: ReactNode } & ComponentProps<"div">) {
  return (
    <div className={`tel ${className}`} {...props}>
      <div className="ecran">
        <div className="barre">
          <b>{clock}</b>
          <i />
          <span aria-hidden="true">
            <svg viewBox="0 0 18 12">
              <rect x="0" y="8" width="3" height="4" rx="1" />
              <rect x="5" y="5" width="3" height="7" rx="1" />
              <rect x="10" y="2.5" width="3" height="9.5" rx="1" />
              <rect x="15" y="0" width="3" height="12" rx="1" />
            </svg>
            <svg viewBox="0 0 26 12">
              <rect
                x=".5"
                y=".5"
                width="22"
                height="11"
                rx="3.2"
                fill="none"
                stroke="currentColor"
                opacity=".45"
              />
              <rect x="2" y="2" width="19" height="8" rx="2" />
              <rect x="24" y="4" width="1.6" height="4" rx=".8" opacity=".5" />
            </svg>
          </span>
        </div>
        <div className="pile">{children}</div>
      </div>
    </div>
  );
}
