import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { files } from "./fixtures";

// Appels d'offres (F-136, ADR 0287) : la carreleuse du seed passe le temps du test en formule
// Ultimate (clé serveur de l'instance locale de la CI), dépose un DPGF Excel fictif, le chiffre,
// puis télécharge le fichier au format de l'architecte et le PDF ; puis un DPGF en PDF (ADR 0288).
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ARTISAN = "b0000000-0000-4000-8000-000000000017";
const DPGF = fileURLToPath(new URL("./fixtures/dpgf-exemple.xlsx", import.meta.url));
/** Le même, renvoyé modifié : une quantité changée, un poste nouveau, un poste retiré. */
const DPGF_B = fileURLToPath(new URL("./fixtures/dpgf-exemple-indice-b.xlsx", import.meta.url));
/** DPGF fictif dont un titre, « PSE 1 », est à chiffrer à part de l'offre. */
const DPGF_OPTIONS = fileURLToPath(new URL("./fixtures/dpgf-options.xlsx", import.meta.url));
/** DPGF fictif en PDF, tableau de deux pages au moins : 14 postes, titres et textes sur deux lignes. */
const DPGF_PDF = fileURLToPath(new URL("./fixtures/dpgf-tableau.pdf", import.meta.url));
/** Plans fictifs de deux pages (le RDC et l'étage de la maison de l'évaluation). */
const PLANS = fileURLToPath(new URL("./fixtures/plans-exemple.pdf", import.meta.url));

async function setPlan(plan: "base" | "entreprise") {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/subscriptions?artisan_id=eq.${ARTISAN}`, {
    method: "PATCH",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ plan_code: plan }),
  });
  expect(response.ok).toBe(true);
}

/** Lectures de plans permises dans le mois : ces essais en font dix, plus en cas de nouvel essai. */
async function setReadings(limit: number) {
  const plan = `${SUPABASE_URL}/rest/v1/plans?code=eq.entreprise`;
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };
  const read = await fetch(`${plan}&select=limites`, { headers });
  const [row] = (await read.json()) as { limites: { agents: Record<string, unknown> } }[];
  if (!row) throw new Error("Formule Ultimate introuvable");
  const agents = { ...row.limites.agents, plans_mois: limit };
  const response = await fetch(plan, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ limites: { ...row.limites, agents } }),
  });
  expect(response.ok).toBe(true);
}

/** Un ouvrage dans la bibliothèque de la carreleuse, le temps d'un essai ; `null` l'en retire. */
async function setOwnWork(priceCents: number | null) {
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };
  const designation = "Barre de seuil fictive en aluminium";
  const removed = await fetch(
    `${SUPABASE_URL}/rest/v1/artisan_works?artisan_id=eq.${ARTISAN}&designation=eq.${encodeURIComponent(designation)}`,
    { method: "DELETE", headers },
  );
  expect(removed.ok).toBe(true);
  if (priceCents === null) return;
  const added = await fetch(`${SUPABASE_URL}/rest/v1/artisan_works`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      artisan_id: ARTISAN,
      designation,
      unit: "u",
      manual_price_cents: priceCents,
      source: "manuel",
    }),
  });
  expect(added.ok).toBe(true);
}

async function signIn(page: Page) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("carreleur-nice@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
}

/** Plan métré en PDF (F-386, ADR 0555), fabriqué dans le navigateur à partir du plan d'origine. */
async function downloadPlanSheet(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Plan métré en PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^Plan métré - .+\.pdf$/);
  return readFileSync(await download.path());
}

test.beforeAll(() => setReadings(40));
test.afterAll(async () => {
  await setReadings(10);
  await setPlan("base");
});

test("appels d'offres : formule Ultimate, DPGF lu, chiffré, rendu en Excel et en PDF", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // Nom propre à chaque essai : un nouvel essai automatique retrouve la base déjà modifiée.
  const run = `${test.info().retry}`;
  const house = `Maison fictive E2E ${run}`;
  const offices = `Bureaux fictifs E2E ${run}`;
  await signIn(page);

  // Formule Base : l'onglet présente la formule Ultimate, sans dépôt possible.
  await page.goto("/pro/demandes");
  await page
    .getByRole("navigation", { name: "Sections des demandes" })
    .getByRole("link", { name: "Appels d'offres" })
    .click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres$/);
  await expect(
    page.getByRole("heading", { name: "Inclus dans Ultimate, en option avec Premium" }),
  ).toBeVisible();
  await expect(page.getByLabel("DPGF de l'architecte", { exact: true })).toHaveCount(0);

  await setPlan("entreprise");
  await page.reload();
  await page.getByRole("radio", { name: /J'ai le DPGF de l'architecte/ }).click();
  await page.getByLabel("Nom du projet").fill(house);
  await page.getByLabel("Architecte ou maître d'œuvre").fill("Atelier fictif");
  await page.getByLabel("DPGF de l'architecte", { exact: true }).setInputFiles(DPGF);
  await page.getByRole("button", { name: "Lire le DPGF" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await expect(page.getByText(/^DPGF lu : 3 postes/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: house })).toBeVisible();

  // Chiffrage : une quantité changée (écart avec le DPGF) et les prix des trois postes.
  const table = page.getByRole("table", { name: "Postes du DPGF" });
  await expect(table.getByText("LOT 05 CARRELAGE, FAÏENCE")).toBeVisible();
  await page.getByLabel("Votre quantité : Carrelage sol grès cérame 60 x 60, RDC").fill("77,4");
  await page.getByLabel("Prix unitaire HT : Ragréage du sol, RDC").fill("18");
  await page.getByLabel("Prix unitaire HT : Carrelage sol grès cérame 60 x 60, RDC").fill("74");
  // « Trouver un prix » (F-400) : deux ouvrages de sa bibliothèque pour une unité du poste.
  await setOwnWork(1750);
  const seuils = "Seuils et barres de transition";
  await page.getByRole("button", { name: `Trouver un prix pour « ${seuils} »` }).click();
  const finder = page.getByRole("dialog", { name: "Trouver un prix" });
  await expect(finder.getByText("Proches de ce poste")).toBeVisible({ timeout: 20_000 });
  await finder.getByRole("checkbox", { name: /Barre de seuil fictive/ }).click();
  await finder.getByLabel(/^Quantité de « Barre de seuil fictive/).fill("2");
  await finder.getByRole("button", { name: /^Reprendre 35,00/ }).click();
  await expect(page.getByLabel(`Prix unitaire HT : ${seuils}`)).toHaveValue("35,00");
  await expect(
    page.getByRole("button", { name: `Trouver un prix pour « ${seuils} »` }),
  ).toHaveCount(0);
  await setOwnWork(null);
  await expect(page.getByText("Modifications non enregistrées")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();
  // 86 × 18 + 77,4 × 74 + 4 × 35 = 1 548 + 5 727,60 + 140 = 7 415,60 € HT.
  const figures = page.getByRole("region", { name: "Le DPGF en chiffres" });
  await expect(figures.getByText(/7\s415,60\s€/)).toBeVisible();
  await expect(figures.getByText(/1\s139,60\s€ HT de travaux en plus/)).toBeVisible();

  // Excel au format de l'architecte, puis PDF.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /Excel au format de l'architecte/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`DPGF-Maison-fictive-E2E-${run}.xlsx`);
  const tenderUrl = new URL(page.url());
  const pdf = await page.request.get(`${tenderUrl.pathname}/pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");

  // Nouvelle version de l'architecte (F-396, ADR 0565) : les prix restent, les changements se voient.
  await page.getByRole("button", { name: "Nouvelle version" }).click();
  const next = page.getByRole("dialog", { name: "Nouvelle version du DPGF" });
  await next.getByLabel("Nouveau DPGF de l'architecte").setInputFiles(DPGF_B);
  await expect(next.getByText("Avant : 62 m². Maintenant : 70 m².")).toBeVisible({
    timeout: 30_000,
  });
  await expect(next.getByText("5.6 Seuils et barres de transition")).toBeVisible();
  await next.getByRole("button", { name: "Remplacer le DPGF" }).click();
  await expect(next).toBeHidden({ timeout: 20_000 });
  const changes = page.getByRole("region", { name: "Nouvelle version du DPGF" });
  await expect(changes).toContainText("1 poste modifié, 1 nouveau, 1 retiré.");
  await expect(
    page.getByLabel("Prix unitaire HT : Carrelage sol grès cérame 60 x 60, RDC"),
  ).toHaveValue("74,00");
  await expect(page.getByLabel("Votre quantité : Plinthes assorties au carrelage")).toHaveValue(
    "58",
  );
  await expect(page.getByLabel("Votre quantité : Seuils et barres de transition")).toHaveCount(0);
  // La quantité mesurée pour la première version se reprend d'un clic.
  await page.getByRole("button", { name: /^Reprendre vos 77,4 m²/ }).click();
  await expect(
    page.getByLabel("Votre quantité : Carrelage sol grès cérame 60 x 60, RDC"),
  ).toHaveValue("77,4");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();
  await changes.getByRole("button", { name: "C'est vu" }).click();
  await expect(changes).toBeHidden({ timeout: 20_000 });

  // Suivi : offre envoyée, visible dans la liste.
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Modifier l'appel d'offres" });
  await settings.getByLabel("Suivi").selectOption("envoye");
  await settings.getByRole("button", { name: "Enregistrer" }).click();
  await expect(settings).toBeHidden({ timeout: 20_000 });
  await page.goto("/pro/demandes/appels-offres");
  await expect(page.getByRole("link", { name: new RegExp(`${house}.*Envoyé`) })).toBeVisible();

  // DPGF en PDF (ADR 0288) : lu par l'IA (faux serveur en CI), à vérifier, rendu en classeur MENAO.
  await page.getByRole("radio", { name: /J'ai le DPGF de l'architecte/ }).click();
  await page.getByLabel("Nom du projet").fill(offices);
  await page
    .getByLabel("DPGF de l'architecte", { exact: true })
    .setInputFiles({ ...files.pdf, name: "dpgf.pdf" });
  await page.getByRole("button", { name: "Lire le DPGF" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await expect(page.getByText(/^DPGF lu : 3 postes/)).toBeVisible();
  await expect(page.getByText(/^DPGF lu dans un PDF par l'IA/)).toBeVisible();
  const [menaoSheet] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /Excel du DPGF chiffré/ }).click(),
  ]);
  expect(menaoSheet.suggestedFilename()).toBe(`DPGF-Bureaux-fictifs-E2E-${run}.xlsx`);

  // Un vrai tableau en PDF se lit sans IA (F-393, ADR 0562) ; la relecture par l'IA reste proposée.
  await page.goto("/pro/demandes/appels-offres");
  await page.getByRole("radio", { name: /J'ai le DPGF de l'architecte/ }).click();
  await page.getByLabel("Nom du projet").fill(`Tilleuls fictifs E2E ${run}`);
  await page.getByLabel("DPGF de l'architecte", { exact: true }).setInputFiles(DPGF_PDF);
  await page.getByRole("button", { name: "Lire le DPGF" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await expect(page.getByText(/^DPGF lu : 14 postes/)).toBeVisible();
  await expect(page.getByText(/^DPGF lu dans un PDF par l'IA/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Le relire avec l'IA" })).toBeVisible();
  await expect(
    page.getByText(
      "Faïence 20 x 40 cm sur murs de salle d'eau, compris baguettes d'angle en aluminium et découpes",
    ),
  ).toBeVisible();
});

// DPGF contrôlé par les plans (F-387, ADR 0556) : les plans s'ajoutent au DPGF déjà lu, les sols se
// comparent une fois les revêtements choisis, et l'artisan prend la quantité mesurée d'un clic.
/** Cahier des charges Word, un paragraphe par ligne. */
const CCTP = Buffer.from(
  zipSync({
    "word/document.xml": strToU8(
      `<w:document xmlns:w="w"><w:body>${[
        "1 GÉNÉRALITÉS",
        "Le présent document décrit les travaux de la maison et complète le DPGF de l'architecte.",
        "5.1 Carrelage sol grès cérame 60 x 60",
        "Fourniture et pose collée de grès cérame rectifié, épaisseur 10 mm, classement U4 P3 E3 C2.",
        "Le ragréage du support est compris dans le prix du mètre carré.",
        "5.9 Trappes de visite",
        "Fourniture et pose de trappes de visite à carreler sous la baignoire.",
      ]
        .map((line) => `<w:p><w:r><w:t>${line}</w:t></w:r></w:p>`)
        .join("")}</w:body></w:document>`,
    ),
  }),
);

test("appels d'offres : DPGF contrôlé par les plans, quantité reprise, question à l'architecte", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");
  await page.getByRole("radio", { name: /J'ai le DPGF de l'architecte/ }).click();
  await page.getByLabel("Nom du projet").fill(`Maison contrôlée E2E ${test.info().retry}`);
  await page.getByLabel("DPGF de l'architecte", { exact: true }).setInputFiles(DPGF);
  await page.getByRole("button", { name: "Lire le DPGF" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  const dpgf = new URL(page.url()).pathname;

  // Plans ajoutés depuis le DPGF : rien à ressaisir, puis retour sur le DPGF.
  await page.getByText("Ajouter les plans", { exact: true }).click();
  await page.getByLabel("Plans de l'architecte").setInputFiles({ ...files.pdf, name: "plans.pdf" });
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page.getByText("Plans lus. Voici la comparaison avec le DPGF.")).toBeVisible({
    timeout: 30_000,
  });
  expect(new URL(page.url()).pathname).toBe(dpgf);

  // Un lot carrelage seul : le revêtement de chaque pièce d'abord.
  const control = page.getByRole("region", { name: "Le DPGF, contrôlé sur les plans" });
  await control.getByRole("link", { name: "Choisir les sols" }).click();
  await expect(page).toHaveURL(/etape=revetements/);
  await page.getByRole("button", { name: "Comparer avec le DPGF" }).click();
  await expect(page).toHaveURL(new RegExp(`${dpgf}#controle$`));

  // 62 m² au DPGF pour le RDC ; 45,14 + 8,22 = 53,36 m² sur les plans.
  const row = control.getByRole("listitem").filter({ hasText: "Carrelage de sol" });
  await expect(row).toContainText("62 m²");
  await expect(row.getByRole("button", { name: "Prendre 53,36 m²" })).toBeVisible();
  // La même quantité se prend sur la ligne du poste (F-395).
  await page
    .getByRole("button", {
      name: "Plans : 53,36 m². Prendre pour « Carrelage sol grès cérame 60 x 60, RDC »",
    })
    .click();
  await expect(row.getByText("Quantité reprise")).toBeVisible();
  await expect(
    page.getByLabel("Votre quantité : Carrelage sol grès cérame 60 x 60, RDC"),
  ).toHaveValue("53,36");
  await control.getByText("Écrire à l'architecte").click();
  await expect(control.getByLabel("Votre message")).toHaveValue(/62 m² au DPGF, 53,36 m²/);

  // Un seul dossier dans la liste ; les plans se retirent sans rien effacer.
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();
  await page.goto("/pro/demandes/appels-offres");
  await expect(
    page.getByRole("link", { name: new RegExp(`Maison contrôlée E2E ${test.info().retry}`) }),
  ).toHaveCount(1);
  await page.goto(dpgf);
  // Un poste oublié par l'architecte s'ajoute au DPGF, et se retire (F-388).
  await page.getByRole("button", { name: "Ajouter un poste" }).click();
  const post = page.getByRole("dialog", { name: "Ajouter un poste" });
  await post.getByLabel("Désignation").fill("Protection des sols");
  await post.getByLabel("Quantité").fill("60");
  await post.getByLabel("Prix HT").fill("3,50");
  await post.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByLabel("Votre quantité : Protection des sols")).toHaveValue("60", {
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Retirer « Protection des sols »" }).click();
  await expect(page.getByLabel("Votre quantité : Protection des sols")).toHaveCount(0, {
    timeout: 20_000,
  });

  // Cahier des charges (F-391) : l'article sous le poste, l'ouvrage oublié au DPGF, puis le retrait.
  const cctp = page.getByRole("region", { name: "Cahier des charges (CCTP)" });
  await cctp.locator("input[type=file]").setInputFiles({
    name: "CCTP maison.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: CCTP,
  });
  await page
    .getByRole("button", {
      name: /cahier des charges dit de « Carrelage sol grès cérame 60 x 60, RDC »/,
    })
    .click({ timeout: 30_000 });
  await expect(page.getByRole("dialog")).toContainText("À compter dans le prix");
  await page.keyboard.press("Escape");
  await cctp.getByText("1 ouvrage du cahier des charges sans poste au DPGF").click();
  await expect(cctp.getByRole("button", { name: "5.9 Trappes de visite" })).toBeVisible();

  // Mémoire technique (F-401) : écrit avec le dossier, le CCTP et l'entreprise, sans aucun prix.
  await page.getByRole("button", { name: /Mémoire technique en Word/ }).click();
  const memo = page.getByRole("dialog", { name: "Mémoire technique" });
  await memo.getByLabel("Personnes sur le chantier").fill("3", { timeout: 30_000 });
  await memo
    .getByLabel(/^Durée en jours/)
    .first()
    .fill("4");
  await memo.getByLabel("Ajouter un matériel").fill("Scie cloche diamantée");
  await memo.getByRole("button", { name: "Ajouter", exact: true }).click();
  await memo.getByLabel("Chantiers de référence").fill("Maison fictive, Exempleville, 2026");
  const [word] = await Promise.all([
    page.waitForEvent("download"),
    memo.getByRole("button", { name: "Télécharger en Word" }).click(),
  ]);
  expect(word.suggestedFilename()).toMatch(/^Mémoire technique - Maison contrôlée E2E \d\.docx$/);
  await expect(memo.getByRole("status")).toContainText("à compléter dans Word");
  const written = strFromU8(
    unzipSync(new Uint8Array(readFileSync(await word.path())))["word/document.xml"] ??
      new Uint8Array(),
  );
  // « 3 personnes » ne se coupe pas en fin de ligne : espace insécable.
  expect(written).toContain("3\u00a0personnes");
  expect(written).toContain("Scie cloche diamantée");
  expect(written).toContain("Maison fictive, Exempleville, 2026");
  expect(written).toContain("classement U4 P3 E3 C2");
  expect(written).not.toContain("€");
  // Les réglages de l'entreprise reviennent au dossier suivant.
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: /Mémoire technique en Word/ }).click();
  await expect(memo.getByLabel("Personnes sur le chantier")).toHaveValue("3", { timeout: 30_000 });
  await page.keyboard.press("Escape");

  await cctp.getByRole("button", { name: "Consulter" }).click();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await page.getByRole("button", { name: "Confirmer le retrait" }).click();
  await expect(cctp.getByText("Ajouter le CCTP")).toBeVisible({ timeout: 20_000 });

  // Le détail du contrôle est replié : les postes d'abord (F-395).
  await expect(control.getByRole("button", { name: "Retirer les plans" })).toBeHidden();
  await control.getByRole("button", { name: "Détail" }).click();
  await control.getByRole("button", { name: "Retirer les plans" }).click();
  await expect(page.getByText("Ajouter les plans", { exact: true })).toBeVisible();
});

// Le dossier complet en ZIP (F-412, ADR 0582) : déposé du côté des plans, MENAO y voit le DPGF,
// joint le cahier des charges du bon lot et garde les plans pour le contrôle.
test("appels d'offres : ZIP de l'architecte, DPGF lu, CCTP du lot joint, plans prêts", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");
  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  const name = `Maison du ZIP E2E ${test.info().retry}`;
  await page.getByLabel("Plans de l'architecte").setInputFiles({
    name: `DCE - ${name}.zip`,
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "DCE/CCTP Lot 02 - Menuiseries.docx": new Uint8Array(CCTP),
        "DCE/CCTP Lot 07 - Carrelage.docx": new Uint8Array(CCTP),
        "DCE/DPGF Lot 07 - Carrelage.xlsx": new Uint8Array(readFileSync(DPGF)),
        "DCE/Plans/A01 - Niveaux.pdf": new Uint8Array(readFileSync(PLANS)),
      }),
    ),
  });
  await page.getByRole("button", { name: "Partir du DPGF" }).click({ timeout: 20_000 });

  await expect(page.getByLabel("Nom du projet")).toHaveValue(name);
  await expect(page.getByText("DPGF Lot 07 - Carrelage.xlsx")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("CCTP Lot 07 - Carrelage.docx")).toBeVisible();
  await expect(page.getByText("CCTP Lot 02 - Menuiseries.docx")).toHaveCount(0);
  await expect(page.getByText("1 plan dans le ZIP")).toBeVisible();
  await page.getByRole("button", { name: "Lire le DPGF" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await expect(
    page.getByRole("region", { name: "Cahier des charges (CCTP)" }).getByText("Consulter"),
  ).toBeVisible();
  await page.getByText("Utiliser ces plans", { exact: true }).click();
  await expect(page.getByText("A01 - Niveaux.pdf")).toBeVisible({ timeout: 20_000 });
});

// Options et variantes (F-414, ADR 0583) : chiffrées à part, sauf si l'artisan les remet dans l'offre.
test("appels d'offres : option hors du total, remise dans l'offre, puis marché passé en devis", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");
  await page.getByRole("radio", { name: /J'ai le DPGF de l'architecte/ }).click();
  await page.getByLabel("Nom du projet").fill(`Options E2E ${test.info().retry}`);
  await page.getByLabel("DPGF de l'architecte", { exact: true }).setInputFiles(DPGF_OPTIONS);
  await page.getByRole("button", { name: "Lire le DPGF" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await page.getByLabel("Prix unitaire HT : Ragréage du sol, séjour").fill("20");
  await page.getByLabel("Prix unitaire HT : Carrelage grès cérame 60 x 60, séjour").fill("70");
  await page.getByLabel("Prix unitaire HT : Dalles sur plots, terrasse").fill("90");
  // 40 × 20 + 40 × 70 = 3 600 € HT ; la PSE, 12 × 90 = 1 080 €, reste à part.
  await expect(page.getByText(/^3\s600,00\s€ HT$/).first()).toBeVisible();
  await expect(page.getByText(/^\+ 1\s080,00\s€ en option$/).first()).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();

  await page.getByRole("button", { name: "Options (1)" }).click();
  const drawer = page.getByRole("dialog", { name: "Options et variantes" });
  await drawer
    .getByRole("checkbox", { name: /PSE 1 Terrasse/ })
    .first()
    .click();
  await expect(drawer.getByText(/^4\s680,00\s€ HT$/)).toBeVisible();
  await drawer.getByRole("button", { name: "Enregistrer" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText(/^4\s680,00\s€ HT$/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^4\s680,00\s€ HT$/).first()).toBeVisible();
  await expect(page.getByText(/en option$/)).toHaveCount(0);

  // Fournitures à commander (F-421, ADR 0589) : chaque poste est dans la liste, ou dit inconnu.
  const supplies = await page.request.get(`${new URL(page.url()).pathname}/fournitures`);
  expect(supplies.status()).toBe(200);
  const { sources, missing } = (await supplies.json()) as Record<string, unknown[]>;
  expect((sources?.length ?? 0) + (missing?.length ?? 0)).toBe(3);
  await page.getByRole("button", { name: "Fournitures à commander" }).click();
  const list = page.getByRole("dialog", { name: "Fournitures à commander" });
  await expect(
    list.getByText("Temps de pose").or(list.getByText(/^Aucune fourniture à commander/)),
  ).toBeVisible({ timeout: 20_000 });
  await list.getByRole("button", { name: "Fermer" }).first().click();
  await expect(list).toBeHidden();

  // Suite de l'offre (F-415, ADR 0584) : rendue, obtenue, puis devis au nom du maître d'ouvrage.
  await page.getByRole("button", { name: "Oui, envoyée" }).click();
  await page.getByRole("button", { name: "Marché obtenu" }).click();
  const quote = page.getByRole("dialog", { name: "Nouveau devis" });
  await quote.getByRole("button", { name: "Nouveau particulier" }).click({ timeout: 20_000 });
  await quote.locator("input[name=firstName]").fill("Camille");
  await quote.locator("input[name=lastName]").fill("Fictive");
  await quote.getByRole("button", { name: "Enregistrer le client" }).click();
  await expect(quote.getByLabel("Titre du chantier")).toHaveValue(/^Options E2E/);
  await quote.getByRole("button", { name: "Créer le devis" }).click();
  await expect(page).toHaveURL(/\/pro\/chantiers\/[0-9a-f-]{36}\/devis\?dpgf=/, {
    timeout: 30_000,
  });
  await expect(page.getByText(/^3 postes repris du DPGF/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("5.1.2 Carrelage grès cérame 60 x 60, séjour").first()).toBeVisible();
});

// DPGF depuis les plans (F-140, ADR 0291, 0292) : plans lus par l'IA (faux serveur en CI), relevé
// corrigé, revêtements, DPGF créé avec l'origine de chaque quantité, export après vérification.
test("appels d'offres : plans lus, relevé corrigé, DPGF créé puis exporté après vérification", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const project = `Maison depuis plans E2E ${test.info().retry}`;
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");

  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(project);
  await page.getByLabel("Plans de l'architecte").setInputFiles({ ...files.pdf, name: "plans.pdf" });
  await expect(page.getByRole("checkbox", { name: "Carreleur" })).toBeChecked();
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await expect(page.getByText(/^Plans lus : 3 pièces relevées/)).toBeVisible();
  // Parcours guidé (lot 56) : chiffres clés, détail de la lecture replié.
  await expect(page.getByText("3 pièces", { exact: true })).toBeVisible();
  await page.getByText("Détails de la lecture").click();
  await expect(page.getByText("Échelle 1/50 lue dans le cartouche")).toBeVisible();

  // Trois états seulement : lu sur le plan (cotes comprises), estimé par MENAO (lecture incertaine).
  const rooms = page.getByRole("list", { name: "Pièces relevées" });
  await expect(rooms.getByRole("button", { name: "Corriger Séjour-cuisine" })).toContainText(
    "Lu sur le plan",
  );
  await expect(rooms.getByRole("button", { name: "Corriger Dégagement" })).toContainText(
    "Lu sur le plan",
  );
  await expect(rooms.getByRole("button", { name: "Corriger WC" })).toContainText(
    "Estimé par MENAO",
  );
  await rooms.getByRole("button", { name: "Corriger Dégagement" }).click();
  await expect(page.getByLabel("Surface (m²) : Dégagement")).toHaveValue("8,22");

  // Correction d'une surface, nouvelle pièce, une porte de plus ; « Terminé » enregistre.
  await rooms.getByRole("button", { name: "Corriger WC" }).click();
  await expect(page.getByLabel("Hauteur (m) : WC")).toHaveValue("2,5");
  await page.getByLabel("Surface (m²) : WC").fill("1,8");
  await page.getByRole("button", { name: "Ajouter une pièce" }).click();
  await page.getByLabel("Pièce : Pièce").fill("Palier");
  await page.getByLabel("Surface (m²) : Palier").fill("4,6");
  await page.getByText("Aussi relevé sur les plans").click();
  await page.getByLabel("Portes intérieures").fill("10");
  await page.getByRole("button", { name: "Terminé" }).click();
  await expect(page.getByText("Relevé enregistré.")).toBeVisible();

  await page.reload();
  await expect(rooms.getByText("Votre valeur")).toHaveCount(2);
  await rooms.getByRole("button", { name: "Corriger WC" }).click();
  await expect(page.getByLabel("Surface (m²) : WC")).toHaveValue("1,80");
  await rooms.getByRole("button", { name: "Corriger Palier" }).click();
  await expect(page.getByLabel("Surface (m²) : Palier")).toHaveValue("4,60");
  await page.getByText("Aussi relevé sur les plans").click();
  await expect(page.getByLabel("Portes intérieures")).toHaveValue("10");

  // « Continuer » d'étape en étape, puis revêtements proposés (ADR 0292) et DPGF créé.
  await page.getByRole("link", { name: "Continuer : ce qu'il y a à faire" }).click();
  await expect(page).toHaveURL(/etape=ouvrages/);
  await page.getByRole("link", { name: "Continuer : revêtements" }).click();
  await expect(page).toHaveURL(/etape=revetements/);
  await expect(page.getByLabel("Sol : Palier")).toHaveValue("parquet");
  await expect(page.getByLabel("Murs : WC")).toHaveValue("faience");
  // Séjour et dégagement se règlent ensemble ; une exception s'ouvre pièce par pièce (F-402).
  const together = page.getByLabel(/^Sol de plusieurs pièces : Séjour/);
  await together.selectOption("sol_souple");
  await expect(page.getByLabel("Sol : Dégagement")).toHaveValue("sol_souple");
  await expect(page.getByLabel("Sol : Dégagement")).toBeHidden();
  await page.getByRole("button", { name: /^2 pièces/ }).click();
  await page.getByLabel("Sol : Dégagement").selectOption("parquet");
  await expect(together.locator("option:checked")).toHaveText("Selon la pièce");
  await together.selectOption("carrelage");
  await expect(page.getByLabel("Sol : Dégagement")).toHaveValue("carrelage");
  await page.getByRole("button", { name: "Créer le DPGF" }).click();
  await expect(page.getByText(/^DPGF créé : 1 lot, 5 postes, dont 1 à compléter/)).toBeVisible({
    timeout: 20_000,
  });
  // Séjour 45,14 + Dégagement 8,22 + WC 1,8 = 55,16 m² ; plinthes 27 + 16,1 − 2 × 0,83 = 41,44 ml.
  await expect(page.getByLabel("Votre quantité : Carrelage de sol")).toHaveValue("55,16");
  await expect(page.getByLabel("Votre quantité : Plinthes carrelage assorties")).toHaveValue(
    "41,44",
  );
  const posts = page.getByRole("table", { name: "Postes du DPGF" });
  await expect(posts.getByText("À compléter", { exact: true })).toHaveCount(1);
  await expect(posts.getByText("Calculé", { exact: true }).first()).toBeVisible();

  // Export refusé tant que les quantités ne sont pas vérifiées.
  const tenderPath = new URL(page.url()).pathname;
  const refused = await page.request.get(`${tenderPath}/excel`, { maxRedirects: 0 });
  expect(refused.status()).toBe(303);
  await expect(page.getByText(/^Cochez « J'ai vérifié les quantités »/)).toBeVisible();
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    page.getByLabel(/J'ai vérifié les quantités lues et calculées/).check(),
  ]);
  await page.reload();
  await expect(page.getByLabel(/J'ai vérifié les quantités lues et calculées/)).toBeChecked();
  const [sheet] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /Excel du DPGF/ }).click(),
  ]);
  expect(sheet.suggestedFilename()).toBe(`DPGF-Maison-depuis-plans-E2E-${test.info().retry}.xlsx`);
});

// Plan de terrain (F-158, ADR 0322) : aucune pièce, des ouvrages mesurés avec leur origine ; un
// volume calculé avec des valeurs lues, une quantité complétée, puis le DPGF sans revêtements.
test("appels d'offres : plan de terrain, ouvrages relevés, DPGF du terrassier et du paysagiste", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const project = `Terrain depuis plans E2E ${test.info().retry}`;
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");

  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(project);
  await page.getByLabel("Plans de l'architecte").setInputFiles({ ...files.pdf, name: "masse.pdf" });
  await page.getByRole("checkbox", { name: "Carreleur" }).click();
  await page.getByRole("button", { name: "Un autre métier" }).click();
  await page.getByRole("checkbox", { name: "Terrassier" }).click();
  await page.getByRole("checkbox", { name: "Jardinier / paysagiste" }).click();
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await expect(page.getByText(/^Plans lus : 5 ouvrages relevés\./)).toBeVisible();
  await expect(page.getByText("2 pages : plan de masse, coupe du terrain")).toBeVisible();
  await expect(
    page.getByText("Altitudes lues : terrain naturel 102,40, plateforme 101,20"),
  ).toBeVisible();
  // Pas de pièces : pas d'étape « Revêtements ».
  const steps = page.getByRole("navigation", { name: "Étapes de l'appel d'offres" });
  await expect(steps.getByText("Ce qu'il y a à faire")).toBeVisible();
  await expect(steps.getByText("Mes pièces")).toHaveCount(0);
  await expect(steps.getByText("Revêtements")).toHaveCount(0);

  const table = page.getByRole("table", { name: "Ouvrages relevés" });
  await expect(table.getByText("186,00 m² × 0,30 m")).toBeVisible();
  await expect(table.getByText("55,80")).toBeVisible();
  await expect(table.getByText("À compléter", { exact: true })).toHaveCount(1);
  await expect(table.getByText("non écrit sur le plan")).toBeVisible();

  // La haie n'est pas cotée : l'artisan la complète, elle passe en « Saisi ».
  await page.getByRole("button", { name: "Modifier Haie à planter" }).click();
  await page.getByLabel("Quantité : Haie à planter").fill("48,5");
  await page.getByRole("button", { name: "Enregistrer les ouvrages" }).click();
  await expect(page.getByText("Ouvrages enregistrés.")).toBeVisible();
  await page.reload();
  await expect(table.getByText("48,50")).toBeVisible();
  await expect(table.getByText("Saisi", { exact: true })).toHaveCount(1);

  // DPGF : un lot par métier, le repère « Terrain » dans aucun lot.
  await page.getByRole("button", { name: "Préparer le DPGF" }).click();
  await expect(page.getByText(/^DPGF créé : 2 lots, 4 postes\./)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Votre quantité : Décapage de la terre végétale")).toHaveValue(
    "55,8",
  );
  await expect(page.getByLabel("Votre quantité : Terrain")).toHaveCount(0);
  // Tous les lots se lisent à la suite ; la haie reste seule quand on choisit le paysagiste.
  await page
    .getByRole("navigation", { name: "Lots", exact: true })
    .getByRole("button", { name: /jardinier \/ paysagiste/i })
    .click();
  await expect(page.getByLabel("Votre quantité : Décapage de la terre végétale")).toHaveCount(0);
  await expect(page.getByLabel("Votre quantité : Haie à planter")).toHaveValue("48,5");
});

// Mesure à l'échelle (F-159 lot 2, ADR 0326) : une photo de plan est aussi tracée ; les contours
// s'affichent sur le plan et l'écart avec la pièce mesurée par ses cotes est contrôlé.
test("appels d'offres : photo de plan tracée, contours et contrôle de l'estimation", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");

  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(`Photo de plan E2E ${test.info().retry}`);
  await page.getByLabel("Plans de l'architecte").setInputFiles(files.planPhoto);
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await expect(page.getByText(/^Plans lus : 3 pièces relevées/)).toBeVisible();

  // Échelle calée sur les deux cotes désignées, contours posés sur la photo.
  await page.getByText("Détails de la lecture").click();
  await expect(
    page.getByText("Échelle calée sur 2 cotes lues : elles concordent à 0 % près"),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Contours des pièces sur le plan" })).toBeVisible();
  // Le dégagement, mesuré par ses cotes (8,22 m²), est aussi tracé : écart nul.
  const control = page.locator("section", { hasText: "Contrôle de l'estimation" }).last();
  await expect(control.getByText("8,22 → 8,22 m²")).toBeVisible();
  // Rien n'est remplacé : les trois pièces gardent leur surface lue ou calculée.
  await page.getByRole("button", { name: "Corriger Dégagement" }).click();
  await expect(page.getByLabel("Surface (m²) : Dégagement")).toHaveValue("8,22");

  // Un poste du DPGF se mesure sur ce plan (F-404) : une pièce touchée, moins un rectangle tracé.
  await page.goto(`${new URL(page.url()).pathname}?etape=revetements`);
  await page.getByRole("button", { name: "Créer le DPGF" }).click();
  const floor = page.getByLabel("Votre quantité : Carrelage de sol");
  await expect(floor).toBeVisible({ timeout: 20_000 });
  const before = await floor.inputValue();
  const measure = page.getByRole("button", { name: "Mesurer sur le plan « Carrelage de sol »" });
  await measure.click();
  const sheet = page.getByRole("dialog", { name: "Carrelage de sol" });
  const plan = sheet.getByRole("img", { name: "Plan à mesurer" });
  await expect(plan).toBeVisible({ timeout: 20_000 });
  const box = await plan.boundingBox();
  if (!box) throw new Error("plan introuvable");
  const at = (x: number, y: number) =>
    page.mouse.click(box.x + x * box.width, box.y + y * box.height);
  await at(0.6, 0.25);
  await expect(sheet.getByRole("checkbox", { name: /^Dégagement/ })).toBeChecked();
  await expect(sheet.getByRole("status")).toHaveText(/^8,22 m²$/);
  await sheet.getByRole("button", { name: "Surface", exact: true }).first().click();
  for (const [x, y] of [
    [0.2, 0.15],
    [0.325, 0.15],
    [0.325, 0.3167],
    [0.2, 0.3167],
  ] as const) {
    await at(x, y);
  }
  await sheet.getByRole("button", { name: "Terminer le tracé" }).click();
  await sheet.getByLabel("Nom du tracé").fill("Trémie");
  await sheet.getByRole("checkbox", { name: "Déduire Trémie" }).check();
  await expect(sheet.getByRole("status")).toHaveText(/^7,2\d m²$/);
  await sheet.getByRole("button", { name: "Prendre cette quantité" }).click();
  await expect(sheet).toBeHidden({ timeout: 20_000 });
  await expect(floor).toHaveValue(/^7,2/);
  const posts = page.getByRole("table", { name: "Postes du DPGF" });
  await expect(posts.getByText("Tracé à la main", { exact: true })).toBeVisible();
  // Rouverte, la mesure est là ; retirée, le calcul de MENAO revient.
  await measure.click();
  await expect(sheet.getByLabel("Nom du tracé")).toHaveValue("Trémie");
  await sheet.getByRole("button", { name: "Retirer la mesure" }).click();
  await expect(sheet).toBeHidden({ timeout: 20_000 });
  await expect(floor).toHaveValue(before);
});

// Nouvelle version d'un plan, ajoutée après coup (F-392, ADR 0561) : le relevé et ses corrections
// restent, la pièce nouvelle s'ajoute, la surface qui change se tranche d'un toucher.
test("appels d'offres : plan ajouté après coup, pièce nouvelle et surface à trancher", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");
  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(`Plan ajouté E2E ${test.info().retry}`);
  await page.getByLabel("Plans de l'architecte").setInputFiles(files.planPhoto);
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\?lecture=ok/, { timeout: 30_000 });

  await page.getByRole("button", { name: "Ajouter un plan" }).click();
  await page.getByLabel("Plans de l'architecte").setInputFiles(files.planAdded);
  await page.getByRole("button", { name: "Lire ce plan" }).click();
  await expect(page).toHaveURL(/lecture=ajout/, { timeout: 30_000 });
  await expect(
    page.getByText(
      "Plan lu : 1 pièce ajoutée à votre relevé. 1 mesure change : elle est dans vos points à vérifier.",
    ),
  ).toBeVisible();
  // Le relevé garde la surface d'avant, à côté du nouveau plan.
  await page.getByRole("button", { name: "Corriger Séjour-cuisine" }).click();
  await expect(page.getByLabel("Surface (m²) : Séjour-cuisine")).toHaveValue("45,14");
  await expect(page.getByRole("button", { name: "Corriger Bureau" })).toBeVisible();

  await page.getByRole("link", { name: /points? à vérifier/ }).click();
  await expect(
    page.getByText(
      "« rdc-indice-b.png » donne 47,50 m², votre relevé 45,14 m². Laquelle retenez-vous ?",
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Garder 45,14 m²" })).toBeVisible();
  await page.getByRole("button", { name: "Prendre 47,50 m²" }).click();
  await expect(page.getByText("Enregistré automatiquement")).toBeVisible();
  await page.getByRole("link", { name: "Fermer la vérification" }).click();
  await page.getByRole("button", { name: "Corriger Séjour-cuisine" }).click();
  await expect(page.getByLabel("Surface (m²) : Séjour-cuisine")).toHaveValue("47,50");
});

// Ouvrages écrits sur les plans (F-159 lot 6, ADR 0330) : les notes de l'architecte deviennent des
// ouvrages rangés par lot, la surface de la pièce donne la quantité d'un faux plafond, les déposes
// vont dans un lot « Démolition » et les lots demandés par les plans sont proposés.
test("appels d'offres : ouvrages écrits sur le plan, rangés par lot, démolition à part", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");

  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(`Ouvrages écrits E2E ${test.info().retry}`);
  await page.getByLabel("Plans de l'architecte").setInputFiles(files.planNotes);
  await expect(page.getByRole("checkbox", { name: "Carreleur" })).toBeChecked();
  await page.getByRole("button", { name: "Un autre métier" }).click();
  await page.getByRole("checkbox", { name: "Électricien" }).click();
  await expect(page.getByRole("checkbox", { name: "Électricien" })).toBeChecked();
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await page.getByText("Détails de la lecture").click();
  await expect(page.getByText("4 ouvrages écrits, rangés dans 3 lots")).toBeVisible();
  // Type de chaque plan lu (ADR 0340).
  await expect(page.getByText("Plans lus : cloisons et menuiseries")).toBeVisible();
  // Symboles comptés sur le plan (ADR 0336) : le lot de l'électricien reste coché.
  await expect(page.getByText("Compté sur le plan : 2 points lumineux, 4 prises")).toBeVisible();
  await expect(page.getByText("1 menuiserie avec son repère et ses dimensions")).toBeVisible();
  await expect(page.getByText("1 quantité tirée des pièces mesurées")).toBeVisible();
  // Étape « Ce qu'il y a à faire » (lot 56) : un onglet par lot, la démolition en tête, ouverte,
  // l'électricité juste après ; le reste à mesurer signalé sur l'onglet.
  await page.getByRole("link", { name: "Continuer : ce qu'il y a à faire" }).click();
  await expect(page).toHaveURL(/etape=ouvrages/);
  const tabs = page.getByRole("tablist", { name: "Lots des ouvrages écrits" });
  await expect(tabs.getByRole("tab")).toHaveText([
    /Démolition, dépose1 ouvrage/,
    /Électricité6 symboles/,
    /Menuisier \/ fermetures1 ouvrage/,
    /Plaquiste \/ staffeur2 ouvrages1/,
  ]);
  const works = page.getByRole("table", { name: "Ouvrages relevés" });
  await expect(works.getByRole("row", { name: /Baignoire à déposer/ })).toContainText(
    "Lu sur le plan",
  );

  // Électricité (ADR 0337) : une prise retirée sur le plan, enregistrée toute seule.
  await tabs.getByRole("tab", { name: /Électricité/ }).click();
  const symbols = page.getByRole("form", { name: "Symboles comptés sur le plan" });
  await expect(symbols.getByRole("button", { name: "Prises de courant · 4" })).toBeVisible();
  await symbols.getByRole("button", { name: "Retirer un symbole" }).click();
  await symbols.getByRole("button", { name: "Prise 1", exact: true }).click();
  await expect(symbols.getByRole("button", { name: "Prises de courant · 3" })).toBeVisible();
  await expect(symbols.getByText("Symboles enregistrés.")).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await expect(page.getByText("5 symboles", { exact: true }).first()).toBeVisible();

  // Trois états seulement ; « Mesurer » pour ce qui manque.
  await tabs.getByRole("tab", { name: /Plaquiste/ }).click();
  await expect(
    page.getByRole("heading", { name: "Plaquiste / staffeur · 2 ouvrages" }),
  ).toBeVisible();
  const ceiling = works.getByRole("row", { name: /Faux plafond suspendu BA13/ });
  await expect(ceiling).toContainText("Séjour-cuisine");
  await expect(ceiling).toContainText("45,14 m²");
  // Quantité tirée d'une pièce estimée : estimée elle aussi.
  await expect(ceiling).toContainText("Estimé par MENAO");
  const partition = works.getByRole("row", { name: /Cloison BA13 de 7 cm/ });
  await expect(partition).toContainText("À compléter");
  await expect(partition.getByRole("link", { name: /^Mesurer Cloison BA13/ })).toBeVisible();

  // « À vérifier » puis vérification point par point (ADR 0343) : la cloison du WC, longueur
  // saisie × hauteur de la pièce, validée ; le compteur descend.
  const verify = page.getByRole("region", { name: "À vérifier" });
  await expect(verify.getByText(/^0 fait sur \d+$/)).toBeVisible();
  await verify.getByRole("link", { name: "Vérifier point par point" }).click();
  await expect(page).toHaveURL(/etape=verifier/);
  const step = page.getByRole("region", { name: "Cloison BA13 de 7 cm" });
  for (let i = 0; i < 12 && !(await step.isVisible()); i++) {
    await page.getByRole("button", { name: "Je le ferai plus tard" }).click();
  }
  await expect(step).toContainText("Plaquiste / staffeur · WC");
  await step.getByLabel("Longueur tracée (ml)").fill("3,42");
  await step.getByLabel("Hauteur de la pièce (m) : WC").fill("2,7");
  await expect(step).toContainText("9,23 m²");
  await step.getByRole("button", { name: "Valider et suivant" }).click();
  await expect(page.getByRole("region", { name: "Cloison BA13 de 7 cm" })).toHaveCount(0);
  await expect(page.getByRole("status").getByText("Enregistré automatiquement")).toBeVisible();
  await page.getByRole("link", { name: "Fermer la vérification" }).click();
  await expect(page).toHaveURL(/etape=ouvrages/);
  await expect(verify.getByText(/^1 fait sur \d+$/)).toBeVisible();
  await tabs.getByRole("tab", { name: /Plaquiste/ }).click();
  await expect(works.getByRole("row", { name: /Cloison BA13 de 7 cm/ })).toContainText("9,23 m²");
  await expect(works.getByRole("row", { name: /Cloison BA13 de 7 cm/ })).toContainText(
    "Votre valeur",
  );
  // L'ouvrage existant conservé n'est pas repris.
  await expect(page.getByText("Radiateur existant")).toHaveCount(0);

  // Menuiserie à repère, et lots proposés d'après le plan, cochés.
  const joinery = page.locator("section", { hasText: "Menuiseries · 1 repère" }).last();
  await expect(joinery).toContainText("F-01");
  await expect(joinery).toContainText("167 × 208");
  await expect(page.getByRole("checkbox", { name: "Lot Démolition, dépose" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Lot Plaquiste / staffeur" })).toBeChecked();

  // DPGF : le lot Démolition en tête, la dépose avec sa pièce.
  await page.getByRole("link", { name: "Continuer : revêtements" }).click();
  await expect(page).toHaveURL(/etape=revetements/);
  // Revêtements lus sur le plan (ADR 0331) : sols existants conservés, note citée, pièce proposée.
  await expect(page.getByText("2 pièces lues sur le plan · 1 proposée")).toBeVisible();
  await expect(page.getByLabel("Sol : Séjour-cuisine")).toHaveValue("parquet_poncer");
  await expect(page.getByLabel("Sol : WC")).toHaveValue("existant_nettoyer");
  await expect(page.getByLabel("Murs : WC")).toHaveValue("faience");
  await expect(page.getByLabel("Faïence (m) : WC")).toHaveValue("1,2");
  await expect(
    page.getByText("« tomette existante à nettoyer » · « faïence ht 120 cm »"),
  ).toBeVisible();
  await expect(
    page
      .getByRole("table", { name: "Revêtements par pièce" })
      .getByText("Proposé par MENAO", { exact: true }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Créer le DPGF" }).click();
  await expect(page.getByText(/^DPGF créé : 5 lots/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("DÉMOLITION, DÉPOSE").first()).toBeVisible();
  await expect(page.getByLabel("Votre quantité : Baignoire à déposer — WC")).toHaveValue(
    /^1(,0+)?$/,
  );
  // Postes de l'électricien remplis avec le nombre dessiné, à la place des minimums de la norme.
  await expect(page.getByLabel("Votre quantité : Prises de courant 16 A")).toHaveValue("3");
  await expect(page.getByLabel("Votre quantité : Points lumineux en plafond (DCL)")).toHaveValue(
    "2",
  );
});

// Métré à la main (F-159 lot 3, ADR 0327) : une pièce tracée sur la photo du plan rejoint le
// relevé avec l'origine « Tracé à la main ».
test("appels d'offres : pièce tracée à la main sur le plan, ajoutée au relevé", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");

  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(`Métré à la main E2E ${test.info().retry}`);
  await page.getByLabel("Plans de l'architecte").setInputFiles(files.planPhoto);
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });

  await page.getByRole("link", { name: "Mesurer sur le plan" }).click();
  await expect(page).toHaveURL(/etape=mesure/);
  // L'échelle vient du tracé de MENAO (10 mm par pixel sur la photo simulée de 800 × 600).
  await expect(page.getByText("Échelle calée sur les cotes lues")).toBeVisible();
  const board = page.getByRole("img", { name: "Plan à mesurer" });
  await board.scrollIntoViewIfNeeded();
  const box = await board.boundingBox();
  if (!box) throw new Error("plan introuvable");
  // Un rectangle de 3,20 × 2,40 m, fermé en revenant sur le premier point.
  for (const [x, y] of [
    [0.2, 0.2],
    [0.6, 0.2],
    [0.6, 0.6],
    [0.2, 0.6],
    [0.2, 0.2],
  ] as const) {
    await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
  }
  await expect(page.getByRole("heading", { name: "Nommer la mesure" })).toBeVisible();
  await expect(page.getByText(/^7,6\d m² · périmètre 11,[12]\d ml$/)).toBeVisible();
  await page.getByLabel("Nom", { exact: true }).fill("Cellier");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Cellier" })).toBeVisible();

  await page.getByRole("button", { name: "Ajouter au relevé" }).click();
  await expect(page).toHaveURL(/etape=releve&mesures=1/, { timeout: 20_000 });
  await expect(page.getByText("1 mesure ajoutée au relevé.")).toBeVisible();
  // Plan métré : la photo du plan est reprise dans le PDF, avec les pièces placées.
  const sheet = await downloadPlanSheet(page);
  expect(sheet.subarray(0, 5).toString()).toBe("%PDF-");
  expect(sheet.length).toBeGreaterThan(5000);
  await page.getByRole("button", { name: "Corriger Cellier" }).click();
  await expect(page.getByLabel("Pièce : Cellier")).toHaveValue("Cellier");
  await expect(page.getByRole("button", { name: "Corriger Cellier" })).toContainText(
    "Votre valeur",
  );

  // De retour sur le plan (F-399) : la mesure y est toujours, et son contour se reprend.
  await page.getByRole("link", { name: "Mesurer sur le plan" }).first().click();
  await expect(page).toHaveURL(/etape=mesure/);
  await expect(page.getByText("Déjà au relevé")).toBeVisible();
  const seen = page.getByRole("button", { name: "Voir Cellier sur le plan" });
  await expect(seen).toContainText(/7,6\d m²/);
  await seen.click();
  await expect(seen).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Corriger un contour" }).click();
  await board.scrollIntoViewIfNeeded();
  const again = await board.boundingBox();
  if (!again) throw new Error("plan introuvable");
  await page.mouse.click(again.x + 0.4 * again.width, again.y + 0.4 * again.height);
  await page.getByRole("button", { name: "Terminer le tracé" }).click();
  await expect(
    page
      .locator("label")
      .filter({ hasText: /^Pièce/ })
      .locator("option:checked"),
  ).toHaveText("Cellier");
});

// Le bâtiment en un contour (F-434, ADR 0601) : MENAO le propose d'après les pièces tracées,
// l'artisan donne ses mesures, et les postes du maçon et du couvreur arrivent au relevé.
test("appels d'offres : le bâtiment en un contour, postes calculés puis au relevé", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");

  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(`Bâtiment E2E ${test.info().retry}`);
  await page.getByLabel("Plans de l'architecte").setInputFiles(files.planPhoto);
  await page.getByRole("button", { name: "Un autre métier" }).click();
  await page.getByRole("checkbox", { name: "Maçon" }).click();
  await page.getByRole("checkbox", { name: /^Couvreur/ }).click();
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });
  await page.goto(`${new URL(page.url()).pathname}?etape=ouvrages`);
  await page.getByRole("link", { name: "Tracer le bâtiment" }).click();
  await expect(page).toHaveURL(/etape=batiment/);

  // Contour proposé autour des pièces, puis retracé à la main : 6,00 × 4,00 m.
  await expect(page.getByText("MENAO a suivi l'extérieur des murs")).toBeVisible();
  const area = page.getByLabel("Surface au sol");
  await expect(area).toHaveValue(/^2\d,\d\d$/);
  await page.getByRole("button", { name: "Retracer" }).click();
  await expect(area).toHaveValue("");
  const board = page.getByRole("img", { name: "Plan à mesurer" });
  await board.scrollIntoViewIfNeeded();
  const box = await board.boundingBox();
  if (!box) throw new Error("plan introuvable");
  for (const [x, y] of [
    [0.125, 0.1667],
    [0.875, 0.1667],
    [0.875, 0.8333],
    [0.125, 0.8333],
    [0.125, 0.1667],
  ] as const) {
    await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
  }
  await expect(area).toHaveValue(/^(23,9|24,0)\d$/);
  await area.fill("24");

  // Une mesure qui manque se demande : le poste mène à son champ.
  await page.getByRole("button", { name: "Donner la hauteur des façades" }).click();
  await expect(page.getByLabel("Hauteur des façades")).toBeFocused();
  await page.getByLabel("Hauteur des façades").fill("2,8");
  await page.getByText("En pente", { exact: true }).click();
  await page.getByText("4 pans", { exact: true }).click();
  await page.getByLabel("Pente", { exact: true }).fill("30");
  await expect(page.getByText(/^24,00 m² au sol × 1,044 \(pente 30 %\)$/).first()).toBeVisible();
  await page.getByRole("checkbox", { name: /^Fondations filantes/ }).uncheck();
  await page.getByRole("button", { name: /^Ajouter \d+ postes$/ }).click();
  await expect(page).toHaveURL(/etape=ouvrages&batiment=/, { timeout: 20_000 });
  await expect(page.getByText(/postes du bâtiment sont au relevé\.$/)).toBeVisible();

  // Rouvert, il a tout gardé, jusqu'au poste écarté.
  await page
    .getByRole("region", { name: "Le bâtiment" })
    .getByRole("link", { name: "Modifier" })
    .click();
  await expect(page.getByLabel("Hauteur des façades")).toHaveValue("2,80");
  await expect(page.getByRole("checkbox", { name: /^Fondations filantes/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^Couverture en tuiles/ })).toBeChecked();
});

// Pages de PDF (F-159 lot 4, ADR 0328) : le navigateur rend chaque page en image ; la page de
// niveau est tracée, affichée avec ses contours, et mesurable à la main comme une photo.
test("appels d'offres : PDF de plans, page tracée et mesurable comme une photo", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");

  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(`PDF de plans E2E ${test.info().retry}`);
  await page.getByLabel("Plans de l'architecte").setInputFiles(PLANS);
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 40_000,
  });

  // La page 2, reconnue comme plan de niveau, est tracée : contours et contrôle de l'estimation.
  await expect(page.getByRole("img", { name: "Contours des pièces sur le plan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Page 2" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("link", { name: "Ouvrir le PDF" })).toBeVisible();
  await page.getByText("Détails de la lecture").click();
  const control = page.locator("section", { hasText: "Contrôle de l'estimation" }).last();
  await expect(control.getByText("8,22 → 8,22 m²")).toBeVisible();
  // Plan métré (F-386) : la page d'origine du PDF y est reprise en tracés, sans image.
  const sheet = (await downloadPlanSheet(page)).toString("latin1");
  expect(sheet.startsWith("%PDF-")).toBe(true);
  expect(sheet).not.toContain("DCTDecode");

  // Les deux pages se mesurent à la main.
  await page.getByRole("link", { name: "Mesurer sur le plan" }).click();
  // Chaque plan porte le nom lu dessus (F-404).
  await expect(page.getByRole("button", { name: /^Plan de niveau( · Page 2)?$/ })).toBeVisible();
  await expect(page.getByRole("img", { name: "Plan à mesurer" })).toBeVisible();
});

// « Demander à MENAO » (F-160, ADR 0346-0347) : question en un toucher, calcul de MENAO (faux
// modèle en CI), métré et fournitures chiffrées, puis une question de précision.
test("appels d'offres : demander à MENAO, métré calculé et précision demandée", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await setPlan("entreprise");
  await page.goto("/pro/demandes/appels-offres");
  await page.getByRole("radio", { name: /J'ai seulement les plans/ }).click();
  await page.getByLabel("Nom du projet").fill(`Chat E2E ${test.info().retry}`);
  await page.getByLabel("Plans de l'architecte").setInputFiles(files.planPhoto);
  await page.getByRole("button", { name: "Lire les plans" }).click();
  await expect(page).toHaveURL(/\/pro\/demandes\/appels-offres\/[0-9a-f-]{36}\?lecture=ok/, {
    timeout: 30_000,
  });

  await page.getByRole("link", { name: "Demander à MENAO" }).click();
  await expect(page).toHaveURL(/\/demander$/);
  await expect(page.getByText(/^Question \d+ sur 40 ce mois$/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Combien de jours à deux pour ce chantier ?" }),
  ).toBeVisible();
  const box = page.getByLabel("Écrivez votre demande…");
  await box.fill("Combien de plaques de BA13 pour les cloisons ?");
  await box.press("Enter");
  // 10,58 ml × 2,50 m × 2 faces × 1,05 ÷ 3 m² = 18,5 → 19 plaques (ratio Placo, ADR 0345).
  await expect(
    page.getByText("Il vous faut 19 plaques BA13 pour 10,58 ml de cloisons."),
  ).toBeVisible({
    timeout: 30_000,
  });
  const metre = page.getByRole("region", { name: "Métré" });
  await expect(metre.getByText("Cloisons 72/48 · hauteur 2,50 m")).toBeVisible();
  await expect(metre.getByRole("listitem").filter({ hasText: "Cloison A" })).toContainText(
    "7,58 ml",
  );
  await expect(page.getByRole("region", { name: "Fournitures" })).toContainText("150,10");
  // Longueur lue sur le plan par le modèle, et par aucun calcul de MENAO : dite à vérifier.
  const doubts = page.getByRole("region", { name: "À vérifier" });
  await expect(doubts).toContainText("Chiffres non recalculés par MENAO : 7,58");
  await expect(page.getByRole("button", { name: "Excel" })).toBeVisible();

  await box.fill("Et la peinture des murs ?");
  await box.press("Enter");
  await expect(page.getByText("Une précision avant de calculer")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Portes 0,83 × 2,04 m" })).toBeVisible();

  // MENAO prépare le changement, l'artisan l'applique (F-388, ADR 0557).
  await box.fill("Passe le séjour en parquet");
  await box.press("Enter");
  const change = page.getByRole("region", { name: "1 changement préparé" });
  await expect(change).toContainText("Parquet", { timeout: 30_000 });
  await expect(doubts.filter({ hasText: "support sec" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Combien de plinthes/ })).toBeVisible();
  await change.getByRole("button", { name: "Appliquer" }).click();
  await expect(change.getByText("C'est fait")).toBeVisible({ timeout: 20_000 });

  // La conversation est gardée, et le changement ne s'applique pas deux fois.
  await page.reload();
  await expect(
    page.getByText("Il vous faut 19 plaques BA13 pour 10,58 ml de cloisons."),
  ).toBeVisible();
  await expect(change.getByText("C'est fait")).toBeVisible();
  await expect(change.getByRole("button", { name: "Appliquer" })).toHaveCount(0);
  const dossier = page.url().replace(/\/demander$/, "");
  await page.goto(`${dossier}?etape=revetements`);
  await expect(page.getByLabel("Sol : Séjour-cuisine")).toHaveValue("parquet");
});
