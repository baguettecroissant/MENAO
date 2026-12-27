import { expect, test } from "./test";

// Site public (F-01 à F-03). Seed : Noé (plombier, 25 km autour de Nice) et Inès (plombière à
// Nice et Antibes).

test("pages métier × ville : artisans de la commune, données structurées, sans coordonnées", async ({
  page,
}) => {
  await page.goto("/");
  // L'immeuble des métiers (ADR 0525) : au clavier, la visite va droit à la vue d'ensemble.
  await page
    .getByRole("list", { name: "Métiers du bâtiment" })
    .getByRole("link", { name: "Plombier" })
    .press("Enter");
  await expect(page).toHaveURL(/\/plombier$/);
  await expect(
    page.getByRole("heading", { name: "Plombier / chauffagiste dans les Alpes-Maritimes" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Plombier / chauffagiste à Nice" }).click();

  await expect(page).toHaveURL(/\/plombier\/nice$/);
  await expect(page).toHaveTitle("Plombier / chauffagiste à Nice (06) : artisans vérifiés — MENAO");
  await expect(
    page.getByRole("heading", { name: "Plombier / chauffagiste à Nice", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("2 artisans vérifiés interviennent dans cette ville.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Noé", level: 3 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Inès", level: 3 })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/plombier\/nice$/);
  const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
  expect(jsonLd).toContain('"@type":"Service"');
  expect(jsonLd).toContain('"name":"Noé"');
  const main = await page.getByRole("main").innerText();
  expect(main).not.toMatch(/@|\+33|Rue de l'Exemple|SIRET/i);

  // Contenu propre à la ville (ADR 0268) : question locale, communes voisines avec leur compteur.
  await expect(
    page.getByText("Combien de plombiers / chauffagistes vérifiés interviennent à Nice ?"),
  ).toBeVisible();
  const nearby = page.getByRole("navigation", {
    name: "Plombier / chauffagiste dans d'autres villes",
  });
  await expect(
    nearby.getByRole("link", { name: /^Plombier \/ chauffagiste à Saint-Laurent-du-Var/ }),
  ).toBeVisible();
  // Demande envoyée à cet artisan seul, depuis sa carte.
  await expect(page.getByRole("link", { name: "Lui demander un devis : Noé" })).toHaveAttribute(
    "href",
    /\/recherche\?metier=plombier&fiche=/,
  );

  // Grasse est hors du rayon de Noé, et hors des communes d'Inès : page utile, hors index.
  await page.goto("/plombier/grasse");
  await expect(
    page
      .getByText(/Aucun artisan plombier \/ chauffagiste vérifié n'intervient encore à Grasse/)
      .first(),
  ).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const missing = await page.goto("/astronaute/nice");
  expect(missing?.status()).toBe(404);
});

test("robots.txt fermé hors production, sitemap, pages statiques et contact", async ({
  page,
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/plombier/nice</loc>");
  expect(sitemap).toContain("/comment-ca-marche</loc>");

  // Favicon, icône d'écran d'accueil et manifeste, déclarés dans l'en-tête de chaque page.
  for (const icon of ["/favicon.ico", "/icon.svg", "/apple-icon.png", "/icons/icon-512.png"]) {
    expect((await request.get(icon)).ok(), icon).toBe(true);
  }
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ short_name: "MENAO", theme_color: "#4869f6" });

  await page.goto("/");
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(1);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await page.getByRole("link", { name: "Mentions légales" }).click();
  await expect(page.getByRole("heading", { name: "Mentions légales" })).toBeVisible();
  // Textes légaux (F-180, ADR 0377) : société éditrice et adresse de contact.
  await expect(page.getByRole("main")).toContainText("MENAO FRANCE");
  await expect(page.getByRole("main")).toContainText("contact@menao.fr");
  await page.getByRole("link", { name: "Questions fréquentes" }).click();
  await expect(page.getByRole("heading", { name: "Questions fréquentes" })).toBeVisible();

  // Film de l'accueil (F-372, ADR 0543) : chargé seulement à la lecture, images et sous-titres servis.
  await page.goto("/");
  await expect(
    page.getByLabel("Vidéo de présentation de MENAO, avec voix off et sous-titres"),
  ).toHaveAttribute("preload", "none");
  await expect(
    page.getByRole("button", { name: "Lire la vidéo de présentation de MENAO" }),
  ).toBeVisible();
  for (const file of [
    "/videos/menao-film-accueil-2.webp",
    "/videos/menao-film-accueil-2-960.webp",
    "/videos/menao-film-accueil-2-fin.webp",
    "/videos/menao-film-accueil-2-fin-960.webp",
    "/videos/menao-film-accueil-2.vtt",
  ]) {
    expect((await page.request.get(file)).status(), file).toBe(200);
  }

  await page.goto("/pro");
  // Film de vente (ADR 0275) : chargé seulement à la lecture, aperçu et sous-titres servis.
  const video = page.getByRole("region", { name: "MENAO en 60 secondes" }).locator("video");
  await expect(video).toHaveAttribute("preload", "none");
  for (const file of [
    "/videos/menao-film-pro-3.webp",
    "/videos/menao-film-pro-3-960.webp",
    "/videos/menao-film-pro-3.vtt",
  ]) {
    expect((await page.request.get(file)).status()).toBe(200);
  }
  // Simulation de commission (F-03) : 15 % de 8 000 € comparés à l'abonnement Base.
  await expect(page.getByText(/Vous gardez 1\s050\s€ de plus chaque mois/)).toBeVisible();
  // Aperçu des formules sur /pro, détail sur /pro/formules (ADR 0265).
  await expect(page.getByRole("link", { name: "Comparer les formules en détail" })).toBeVisible();
  await page.goto("/pro/formules");
  await expect(
    page.getByRole("heading", { name: "Un abonnement fixe, aucune commission.", level: 1 }),
  ).toBeVisible();
  const plans = page.getByRole("region", { name: "Un abonnement fixe, aucune commission." });
  // Intl sépare le montant et « € » par une espace fine insécable. Le prix est écrit deux fois : le
  // texte lu à voix haute, puis les chiffres qui tournent (F-348).
  await expect(plans.getByText(/^150\s€$/).first()).toBeVisible();
  // Trois formules ouvertes, Premium mise en avant (ADR 0200).
  await expect(plans.getByText(/^2 mois gratuits, puis /)).toHaveCount(3);
  await expect(plans.getByText(/^2 mois gratuits, puis 150\s€ HT \/ mois$/)).toBeVisible();
  // Offre de lancement (ADR 0431) : prix de référence barré, remise, places de l'offre.
  await expect(plans.getByText("Offre de lancement")).toBeVisible();
  await expect(
    plans.getByText(
      "Tarif de votre première année payante. Le prix barré s'applique à partir de la deuxième.",
    ),
  ).toBeVisible();
  // Base n'a pas de prix de référence : rien n'est barré (seulement Premium et Ultimate).
  await expect(plans.getByText(/^190\s€$/)).toHaveCount(0);
  await expect(plans.getByText(/^500\s€$/)).toBeVisible();
  await expect(plans.getByText(/^−30 % · 150\s€ d'économie par mois$/)).toBeVisible();
  // Formules tranchées : ce que chaque formule ajoute à la précédente.
  await expect(plans.getByText("Tout Base, plus")).toBeVisible();
  await expect(plans.getByText("Tout Premium, plus")).toBeVisible();
  await expect(plans.getByRole("link", { name: "Essayer Premium" })).toBeVisible();
  // Les demandes de chantier en tête de chaque formule (plafond lu en base).
  await expect(plans.getByText("Jusqu'à 5 demandes de chantier par mois")).toBeVisible();
  await expect(plans.getByText("Demandes de chantier illimitées")).toBeVisible();
  await expect(plans.getByText("Bientôt disponible")).toHaveCount(0);
  await expect(plans.getByText("Meilleur rapport qualité-prix").first()).toBeVisible();
  await expect(
    plans.getByText("Le nombre de demandes est un plafond mensuel, pas une garantie."),
  ).toBeVisible();
  // À l'année : prix ramené au mois (11 mois sur 12), montant annuel en dessous.
  await plans.getByRole("button", { name: /^À l'année/ }).click();
  await expect(plans.getByText(/^138\s€$/).first()).toBeVisible();
  await expect(plans.getByText(/^Soit 1\s650\s€ HT facturés par an/)).toBeVisible();
  await expect(plans.getByText("Payé d'avance pour 12 mois").first()).toBeVisible();
  // Engagement d'un an (ADR 0383) : les 4 étapes, l'arrêt jusqu'à 3 mois avant, plus de garantie.
  await expect(
    plans.getByRole("heading", { name: "Comment marche votre abonnement" }),
  ).toBeVisible();
  await expect(plans.getByText("Arrêter, simplement")).toBeVisible();
  await expect(page.getByText("Garantie de l'engagement")).toHaveCount(0);
  // Comparatif (ADR 0265) : sa propre section, avec la catégorie « Assistants IA ».
  const compare = page.getByRole("region", { name: "Comparez les fonctionnalités" });
  const comparison = compare.getByRole("table", {
    name: "Fonctionnalités incluses dans chaque formule",
  });
  // Comparatif repensé (ADR 0368) : Premium en avant, toutes les lignes par rubrique sur ordinateur.
  await expect(
    compare.getByRole("heading", { name: /^Premium : tout Base, plus \d+ fonctions\.$/ }),
  ).toBeVisible();
  await expect(
    comparison.getByRole("rowheader", { name: /^Demandes reçues par mois/ }),
  ).toBeVisible();
  await expect(comparison.getByRole("rowheader", { name: /^Manon au téléphone/ })).toBeVisible();
  await expect(
    comparison.getByRole("rowheader", { name: /^Signature électronique du client/ }),
  ).toBeVisible();
  await expect(compare.getByRole("button", { name: /^Ce qui change/ })).toHaveCount(0);
  // Calculateur de rentabilité (ADR 0265) : Premium à 350 €, chantier de 4 500 € à 25 %.
  await expect(page.getByText("1 chantier tous les 3 mois")).toBeVisible();

  // Pages par fonction (ADR 0267) : titre, extrait du comparatif lu en base, liens entre elles.
  await page.goto("/pro/logiciel-devis");
  await expect(
    page.getByRole("heading", { name: "Vos devis dictés, prêts en quelques minutes.", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Dictée intelligente du devis" })).toBeVisible();
  await page.getByRole("link", { name: /^Secrétaire téléphonique/ }).click();
  await expect(page).toHaveURL(/\/pro\/secretaire-telephonique$/);
  await expect(page.getByRole("rowheader", { name: "Manon au téléphone" })).toBeVisible();

  await page.goto("/contact");
  await page.getByLabel("Votre adresse e-mail").fill(`contact-${Date.now()}@example.test`);
  await page.getByLabel("Votre message").fill("Bonjour, une question sur MENAO.");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("Votre message est envoyé")).toBeVisible();
});

test("fondations SEO : Espace Pro par métier, À propos, llms.txt, pages ville sans artisan (ADR 0134)", async ({
  page,
  request,
}) => {
  await page.goto("/plombier");
  await page.getByRole("link", { name: /^Vous êtes plombier \/ chauffagiste \?/ }).click();
  await expect(page).toHaveURL(/\/pro\/plombier$/);
  await expect(
    page.getByRole("heading", {
      name: "Artisan plombier / chauffagiste : des chantiers près de chez vous",
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/pro\/plombier$/);
  const proLd = (await page.locator('script[type="application/ld+json"]').allTextContents()).join();
  expect(proLd).toContain('"@type":"BreadcrumbList"');
  expect(proLd).toContain('"@type":"FAQPage"');
  expect((await page.goto("/pro/astronaute"))?.status()).toBe(404);

  // Identité de MENAO (Organization) sur l'accueil, page À propos dans le pied de page.
  await page.goto("/");
  const homeLd = (
    await page.locator('script[type="application/ld+json"]').allTextContents()
  ).join();
  expect(homeLd).toContain('"@type":"Organization"');
  await page.getByRole("contentinfo").getByRole("link", { name: "À propos" }).click();
  await expect(page).toHaveURL(/\/a-propos$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Rendre les travaux");

  // Grasse : aucun plombier du seed n'y intervient, la page n'est ni indexée ni dans le sitemap.
  await page.goto("/plombier/grasse");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/pro/plombier</loc>");
  expect(sitemap).toContain("/a-propos</loc>");
  expect(sitemap).not.toContain("/plombier/grasse</loc>");

  const llms = await request.get("/llms.txt");
  expect(llms.headers()["content-type"]).toContain("text/markdown");
  const text = await llms.text();
  expect(text).toMatch(/^# MENAO/);
  expect(text).toContain("/pro/plombier)");
  expect(await (await request.get("/llms-full.txt")).text()).toContain("## Questions fréquentes");

  // Liste des métiers (F-272, ADR 0468) : les métiers fusionnés redirigent, l'étancheur a ses pages.
  for (const [from, to] of [
    ["/chauffagiste", "/plombier"],
    ["/chauffagiste/nice", "/plombier/nice"],
    ["/charpentier/antibes", "/couvreur/antibes"],
    ["/pro/charpentier", "/pro/couvreur"],
  ] as const) {
    const moved = await request.get(from, { maxRedirects: 0 });
    expect(moved.status()).toBe(308);
    expect(new URL(moved.headers()["location"] ?? "", "http://x").pathname).toBe(to);
  }
  expect(sitemap).toContain("/etancheur</loc>");
  expect(sitemap).not.toContain("/chauffagiste</loc>");
  await page.goto("/etancheur");
  await expect(
    page.getByRole("heading", { name: "Étancheur dans les Alpes-Maritimes", level: 1 }),
  ).toBeVisible();
});

test("retour dans l'application après une signature ou un paiement (ADR 0060)", async ({
  page,
}) => {
  // Aucune redirection libre : écran, état et identifiant inconnus sont refusés.
  await page.goto("/retour-application?ecran=devis&id=https://exemple.com&etat=paiement");
  await expect(page.getByText("Ce lien de retour n'est pas valide.")).toBeVisible();

  const id = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";
  await page.goto(`/retour-application?ecran=chantier&id=${id}&etat=paiement`);
  await expect(page.getByRole("link", { name: "Ouvrir l'application MENAO" })).toHaveAttribute(
    "href",
    `menao://chantier/${id}?retour=paiement`,
  );
  await expect(page.getByRole("link", { name: "Continuer sur le site" })).toHaveAttribute(
    "href",
    `/mon-espace/chantiers/${id}?paiement=termine`,
  );
});

test("badges App Store et Google Play : pied de page, accueil et page Pro (ADR 0150)", async ({
  page,
  request,
}) => {
  for (const badge of ["/images/stores/app-store-fr.svg", "/images/stores/google-play-fr.png"]) {
    expect((await request.get(badge)).status(), badge).toBe(200);
  }
  await page.goto("/");
  // Section de l'application, après les métiers (ADR 0525).
  const app = page.getByRole("region", { name: "Suivez tous vos chantiers, depuis votre poche." });
  await expect(app.getByRole("link", { name: "Télécharger dans l'App Store" })).toHaveAttribute(
    "href",
    /^https:\/\/apps\.apple\.com\//,
  );
  await expect(app.getByRole("link", { name: "Disponible sur Google Play" })).toHaveAttribute(
    "href",
    /^https:\/\/play\.google\.com\//,
  );
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Télécharger dans l'App Store" }),
  ).toBeVisible();
  await page.goto("/pro");
  await expect(
    page.getByRole("main").getByRole("link", { name: "Disponible sur Google Play" }).first(),
  ).toBeVisible();
});

test("page ouverte depuis l'application : ni menu, ni pied de page, ni lien vers les formules (F-442)", async ({
  page,
}) => {
  const forbidden = page.locator('a[href="/pro"], a[href^="/pro/"]').filter({ visible: true });
  for (const path of ["/cgu", "/cgu-professionnels", "/garanties", "/metiers"]) {
    await page.goto(`${path}?appli=1`);
    await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeVisible();
    await expect(page.getByRole("banner"), path).toBeHidden();
    await expect(page.getByRole("contentinfo"), path).toBeHidden();
    await expect(forbidden, path).toHaveCount(0);
  }
  // Une page ouverte ensuite, dans le même onglet, reste dans ce mode.
  await page.goto("/confidentialite");
  await expect(page.getByRole("contentinfo")).toBeHidden();
  // Un visiteur du site garde le menu et le pied de page.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/cgu");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
});

test("pages légales : conditions d'utilisation, confidentialité et cookies (F-180)", async ({
  page,
}) => {
  await page.goto("/cgu");
  await expect(
    page.getByRole("heading", { name: "Conditions générales d'utilisation", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("Version provisoire")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Article 14. Modification" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Critères de classement" }).last().click();
  await expect(page).toHaveURL(/\/criteres-de-classement$/);

  // Textes du cabinet d'avocats (F-380) : plus de tampon, et aucun passage à compléter.
  for (const [path, title] of [
    ["/confidentialite", "Politique de confidentialité"],
    ["/confidentialite-professionnels", "Politique de confidentialité des professionnels"],
    ["/cgu-professionnels", "Conditions générales d’utilisation des professionnels"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByText("Version du 26 décembre 2026")).toBeVisible();
    await expect(page.getByText("Version provisoire")).toHaveCount(0);
    expect(await page.getByRole("article").innerText()).not.toMatch(
      /\[|\]|À compléter|xx\.xx|…{2,}/,
    );
  }
  // Ancienne adresse, encore ouverte par l'application publiée.
  await page.goto("/cgv-artisans");
  await expect(page).toHaveURL(/\/cgu-professionnels$/);

  await page.goto("/cookies");
  await expect(page.getByRole("heading", { name: "Politique cookies", level: 1 })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "menao_menu (cookie)" })).toBeVisible();
});

test("en-tête : bouton des artisans visible, trois liens au centre (F-182)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(nav.getByRole("link", { name: "Garanties", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Espace Pro", exact: true })).toBeHidden();
  const pro = nav.getByRole("link", { name: "Vous êtes artisan ?" });
  await expect(pro).toBeVisible();
  await pro.click();
  await expect(page).toHaveURL(/\/pro$/);
  // Pages Pro (F-348, ADR 0525) : même en-tête, avec les liens et l'inscription des artisans.
  await expect(nav.getByRole("link", { name: "Espace Pro", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Créer mon compte pro" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Vous êtes un particulier ?" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Décrire mon projet" })).toHaveCount(0);

  // Sur téléphone, le bouton n'est pas dans la barre : il est dans le menu.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(nav.getByRole("link", { name: "Vous êtes artisan ?" })).toBeHidden();
  await nav.getByRole("button", { name: "Menu" }).click();
  await expect(
    page.locator("#menu-mobile").getByRole("link", { name: "Vous êtes artisan ?" }),
  ).toBeVisible();
});

test("Supprimer mon compte : page publique, puis connexion qui ramène à la demande", async ({
  page,
}) => {
  await page.goto("/supprimer-mon-compte");
  await expect(
    page.getByRole("heading", { name: "Supprimer mon compte MENAO", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ce qui est conservé" })).toBeVisible();
  await page.getByRole("link", { name: "Demander la suppression" }).click();
  await expect(page).toHaveURL(/\/connexion\?next=%2Fcompte%3Fsupprimer%3D1$/);
});

// Un élément qui dépasse à droite laisse la page glisser de côté sur téléphone, même s'il ne sert
// qu'à une animation d'arrivée : la largeur se mesure en haut de page, puis tout au long.
test("sur téléphone, aucune page publique n'est plus large que l'écran (F-368)", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 754 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  for (const path of [
    "/",
    "/pro",
    "/pro/formules",
    "/pro/inscription",
    "/recherche",
    "/connexion",
    "/inscription",
    "/garanties",
    "/devenir-conseiller",
  ]) {
    await page.goto(path);
    const widest = await page.evaluate(async () => {
      let width = 0;
      for (let y = 0; y <= document.body.scrollHeight; y += 700) {
        scrollTo({ top: y, behavior: "instant" });
        await new Promise((done) => setTimeout(done, 40));
        width = Math.max(width, document.documentElement.scrollWidth);
      }
      return width;
    });
    expect(widest, path).toBe(390);
  }
  await context.close();
});
