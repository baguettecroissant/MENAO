import { describe, expect, it } from "vitest";
import {
  CALL_LINK,
  PUSH_ACTIONS,
  PUSH_CATEGORIES,
  pushActionTarget,
  pushCategoryFor,
} from "../src/push-actions";

const ID = "0a1b2c3d-0000-4000-8000-000000000001";

describe("boutons des notifications (F-381)", () => {
  it("nouvelle demande et ses rappels : boutons « Accepter » et « Voir » ; les autres types n'en ont pas", () => {
    expect(pushCategoryFor("nouvelle_demande")).toBe(PUSH_CATEGORIES.request);
    expect(pushCategoryFor("demande_relance")).toBe(PUSH_CATEGORIES.request);
    expect(pushCategoryFor("devis_signe")).toBeUndefined();
    expect(pushCategoryFor("assistante_message", "appel")).toBe(PUSH_CATEGORIES.call);
    expect(pushCategoryFor("assistante_message", "soir")).toBeUndefined();
  });

  it("noms de catégories acceptés par Expo", () => {
    for (const name of Object.values(PUSH_CATEGORIES)) expect(name).toMatch(/^[a-z_]+$/);
  });

  it("« Accepter » ouvre la demande de la notification", () => {
    expect(pushActionTarget(PUSH_ACTIONS.accept, `/pro/demandes/${ID}`)).toEqual({
      kind: "accept",
      requestId: ID,
    });
    expect(pushActionTarget(PUSH_ACTIONS.accept, "/pro/demandes")).toBeNull();
    expect(pushActionTarget(PUSH_ACTIONS.accept, undefined)).toBeNull();
  });

  it("« Répondre » porte le texte tapé, côté artisan comme côté particulier", () => {
    for (const base of ["/pro/messages", "/mon-espace/messages"]) {
      expect(pushActionTarget(PUSH_ACTIONS.reply, `${base}/${ID}`, "  J'arrive.  ")).toEqual({
        kind: "reply",
        chantierId: ID,
        text: "J'arrive.",
      });
    }
    expect(pushActionTarget(PUSH_ACTIONS.reply, `/pro/messages/${ID}`, "   ")).toBeNull();
    expect(pushActionTarget(PUSH_ACTIONS.reply, `/pro/messages/${ID}`)).toBeNull();
  });

  it("toucher simple ou « Voir » : ouverture habituelle", () => {
    expect(
      pushActionTarget("expo.modules.notifications.actions.DEFAULT", `/pro/demandes/${ID}`),
    ).toBeNull();
    expect(pushActionTarget(PUSH_ACTIONS.view, `/pro/demandes/${ID}`)).toBeNull();
  });

  it("appel de l'assistante : « Répondre » et « Refuser », sur son lien seulement", () => {
    expect(pushActionTarget(PUSH_ACTIONS.answer, CALL_LINK)).toEqual({ kind: "answer" });
    expect(pushActionTarget(PUSH_ACTIONS.decline, CALL_LINK)).toEqual({ kind: "decline" });
    expect(pushActionTarget(PUSH_ACTIONS.answer, `/pro/demandes/${ID}`)).toBeNull();
  });
});
