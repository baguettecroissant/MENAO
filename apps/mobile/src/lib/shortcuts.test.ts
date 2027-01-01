import { describe, expect, it, vi } from "vitest";

vi.mock("expo", () => ({ requireOptionalNativeModule: () => null }));
const { isTalkLink } = await import("./shortcuts");

describe("lien des raccourcis (F-510)", () => {
  it.each([
    "menao://pro-assistante?parler=1",
    "menao:///pro-assistante?parler=1",
    "/pro-assistante?parler=1",
    "pro-assistante/?parler=1",
    "exp://127.0.0.1:8091/--/pro-assistante?parler=1",
    "menao://pro-assistante?chantier=a&parler=1",
  ])("reconnaît %s", (link) => expect(isTalkLink(link)).toBe(true));

  it.each([
    "menao://pro-assistante",
    "menao://pro-assistante?parler=10",
    "menao://pro-assistante?reglages=1",
    "menao://pro-assistante-autre?parler=1",
    "menao://demande?retour=x-pro-assistante&parler=1",
    "/",
  ])("laisse passer %s", (link) => expect(isTalkLink(link)).toBe(false));
});
