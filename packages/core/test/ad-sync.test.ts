import { describe, expect, it } from "vitest";
import {
  adSyncErrorKind,
  adSyncWindow,
  linkAdCampaigns,
  metaErrorCode,
  networkAmountToCents,
  parseMetaCampaigns,
  parseMetaInsights,
} from "../src/ad-sync";

describe("relevé automatique des dépenses publicitaires (ADR 0424)", () => {
  it("montant de la régie en centimes entiers, sans flottant", () => {
    expect(networkAmountToCents("12.34")).toBe(1234);
    expect(networkAmountToCents("12.3")).toBe(1230);
    expect(networkAmountToCents("12")).toBe(1200);
    expect(networkAmountToCents("0")).toBe(0);
    expect(networkAmountToCents("0.07")).toBe(7);
    // 19,99 € ne devient jamais 1998 (piège des flottants).
    expect(networkAmountToCents("19.99")).toBe(1999);
    expect(networkAmountToCents("4.345")).toBe(435);
    expect(networkAmountToCents("4.344")).toBe(434);
    expect(networkAmountToCents(8.5)).toBe(850);
    expect(networkAmountToCents("-3")).toBeNull();
    expect(networkAmountToCents("12,34")).toBeNull();
    expect(networkAmountToCents("")).toBeNull();
    expect(networkAmountToCents(null)).toBeNull();
  });

  it("période relue : sept jours, aujourd'hui compris", () => {
    expect(adSyncWindow("2026-12-02")).toEqual({ since: "2026-11-26", until: "2026-12-02" });
    expect(adSyncWindow("2027-01-03", 3)).toEqual({ since: "2027-01-01", until: "2027-01-03" });
    expect(adSyncWindow("2026-12-02", 0)).toEqual({ since: "2026-12-02", until: "2026-12-02" });
  });

  it("campagnes du compte : identifiants numériques, sans doublon", () => {
    expect(
      parseMetaCampaigns([
        { id: "120210000000001", name: " Demandes – Plombier – Nice · meta-plombier-nice " },
        { id: "120210000000001", name: "doublon" },
        { id: "abc", name: "identifiant illisible" },
        { id: "120210000000002" },
        null,
      ]),
    ).toEqual([
      { id: "120210000000001", name: "Demandes – Plombier – Nice · meta-plombier-nice" },
      { id: "120210000000002", name: "" },
    ]);
    expect(parseMetaCampaigns({ data: [] })).toEqual([]);
  });

  it("dépenses par campagne et par jour : clics sur le lien, lignes illisibles comptées", () => {
    const parsed = parseMetaInsights([
      {
        campaign_id: "120210000000001",
        campaign_name: "Plombier Nice",
        date_start: "2026-12-01",
        date_stop: "2026-12-01",
        spend: "14.52",
        inline_link_clicks: "9",
        clicks: "31",
        account_currency: "EUR",
      },
      {
        campaign_id: "120210000000001",
        campaign_name: "Plombier Nice",
        date_start: "2026-12-02",
        spend: "3.1",
        clicks: "4",
      },
      { campaign_id: "120210000000002", campaign_name: "Sans dépense", date_start: "2026-12-02" },
      { campaign_id: "120210000000003", date_start: "2026-12-02", spend: "beaucoup" },
      { campaign_id: "120210000000003", date_start: "hier", spend: "1" },
      "ligne illisible",
    ]);
    expect(parsed.days).toEqual([
      { id: "120210000000001", day: "2026-12-01", spend: 1452, clicks: 9 },
      { id: "120210000000001", day: "2026-12-02", spend: 310, clicks: 4 },
      { id: "120210000000002", day: "2026-12-02", spend: 0, clicks: null },
    ]);
    expect(parsed.campaigns).toEqual([
      { id: "120210000000001", name: "Plombier Nice" },
      { id: "120210000000002", name: "Sans dépense" },
    ]);
    expect(parsed.currency).toBe("EUR");
    expect(parsed.skipped).toBe(3);
    expect(parseMetaInsights(undefined)).toEqual({
      days: [],
      campaigns: [],
      currency: null,
      skipped: 0,
    });
  });

  it("rattachement : identifiant enregistré d'abord, sinon le code écrit dans le nom", () => {
    const linked = linkAdCampaigns(
      [
        { id: "1000000001", name: "Ancien nom sans code" },
        { id: "1000000002", name: "Demandes – Plombier – Nice · META-PLOMBIER-NICE" },
        { id: "1000000003", name: "meta-plombier-nice-2 (reciblage)" },
        { id: "1000000004", name: "Test sans rapport" },
        { id: "1000000005", name: "copie de meta-plombier-nice" },
      ],
      [
        { id: "c-lie", code: "meta-electricien-antibes", externalId: "1000000001" },
        { id: "c-nice", code: "meta-plombier-nice", externalId: null },
        { id: "c-nice-2", code: "meta-plombier-nice-2", externalId: null },
      ],
    );
    expect([...linked.byExternalId]).toEqual([
      ["1000000001", "c-lie"],
      ["1000000002", "c-nice"],
      ["1000000003", "c-nice-2"],
    ]);
    expect(linked.discovered).toEqual([
      { campaign: "c-nice", externalId: "1000000002" },
      { campaign: "c-nice-2", externalId: "1000000003" },
    ]);
    // Le code d'une campagne déjà rattachée ne sert pas deux fois.
    expect(linked.unlinked.map((c) => c.id)).toEqual(["1000000004", "1000000005"]);
  });

  it("rattachement : un code n'est pas reconnu au milieu d'un code plus long", () => {
    const linked = linkAdCampaigns(
      [{ id: "1000000009", name: "xmeta-plombier-nice et meta-plombier-nicea" }],
      [{ id: "c-nice", code: "meta-plombier-nice", externalId: null }],
    );
    expect(linked.discovered).toEqual([]);
    expect(linked.unlinked).toHaveLength(1);
  });

  it("échec de la régie : code court, puis famille expliquée à l'écran", () => {
    expect(metaErrorCode({ error: { code: 190, message: "secret" } }, 400)).toBe("meta:190");
    expect(metaErrorCode({ error: {} }, 500)).toBe("http:500");
    expect(metaErrorCode("<html>", 502)).toBe("http:502");
    expect(adSyncErrorKind("meta:190")).toBe("jeton");
    expect(adSyncErrorKind("meta:200")).toBe("permission");
    expect(adSyncErrorKind("meta:10")).toBe("permission");
    expect(adSyncErrorKind("meta:100")).toBe("compte");
    expect(adSyncErrorKind("meta:17")).toBe("limite");
    expect(adSyncErrorKind("meta:80004")).toBe("limite");
    expect(adSyncErrorKind("devise")).toBe("devise");
    expect(adSyncErrorKind("http:502")).toBe("indisponible");
    expect(adSyncErrorKind(null)).toBe("indisponible");
  });
});
