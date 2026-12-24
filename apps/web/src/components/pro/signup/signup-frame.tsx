import type { ReactNode } from "react";
import { SignupScene } from "./signup-scene";
import "./signup.css";

/** Un écran seul de l'inscription des artisans (F-348) : sa photo, et la fiche devant. */
export function SignupFrame({
  scene,
  children,
}: {
  scene: "bag" | "key" | "open";
  children: ReactNode;
}) {
  return (
    <main className="ac-page su-page" data-scene={scene}>
      <SignupScene scene={scene} />
      <div className="ac-sheet">
        <div className="ac-form su-form">
          <div className="su-panel">{children}</div>
        </div>
      </div>
    </main>
  );
}
