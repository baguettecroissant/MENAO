import type { BrowserContext } from "@playwright/test";
import { expect, test, type Page } from "./test";
import { authLinkFor } from "./mailpit";

test("mot de passe oublié : lien e-mail, nouveau mot de passe, reconnexion", async ({
  page,
  request,
}) => {
  const email = "motdepasse@example.test";
  const newPassword = `nouveau-mot-de-passe-${Date.now()}`;

  await page.goto("/connexion");
  // Connexion en deux temps (ADR 0426) : le lien est à l'étape du mot de passe.
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
  // La page de connexion a aussi un champ « Adresse e-mail » : attendre la fin de la navigation.
  await expect(page.getByRole("heading", { name: "Mot de passe oublié" })).toBeVisible();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Si un compte existe");

  await page.goto(await authLinkFor(request, email));
  await expect(page).toHaveURL(/\/nouveau-mot-de-passe$/);
  await page.getByLabel("Nouveau mot de passe").fill(newPassword);
  await page.getByRole("button", { name: "Enregistrer mon mot de passe" }).click();
  await expect(page).toHaveURL(/\/mon-espace$/);

  await page.getByRole("button", { name: "Mon compte" }).click();
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill(newPassword);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/mon-espace$/);
});

/** Comptes fictifs du seed. */
async function signIn(page: Page, email: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/mon-espace$/);
}

/** Fait expirer la session du navigateur : le prochain passage par le site la rafraîchit. */
async function expireSession(context: BrowserContext) {
  const isSession = (name: string) => /^sb-.+-auth-token(\.\d+)?$/.test(name);
  const cookies = (await context.cookies())
    .filter((c) => isSession(c.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const first = cookies[0];
  if (!first) throw new Error("Aucune session dans le navigateur");
  const raw = cookies.map((c) => c.value).join("");
  const session = JSON.parse(
    Buffer.from(raw.replace(/^base64-/, ""), "base64url").toString("utf8"),
  ) as { expires_at: number };
  session.expires_at = Math.floor(Date.now() / 1000) - 60;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  await context.clearCookies({ name: /^sb-.+-auth-token/ });
  const base = first.name.replace(/\.\d+$/, "");
  const size = 3180;
  const chunks = value.match(new RegExp(`.{1,${size}}`, "g")) ?? [];
  await context.addCookies(
    chunks.map((chunk, i) => ({
      ...first,
      name: chunks.length === 1 ? base : `${base}.${i}`,
      value: chunk,
    })),
  );
}

// F-512 : la personne invitée ouvre son lien dans un navigateur resté connecté à un autre compte,
// dont la session doit être rafraîchie. C'est le compte du lien qui s'ouvre, jamais l'ancien.
test("lien reçu par e-mail avec un autre compte déjà connecté : le bon compte s'ouvre", async ({
  page,
  context,
  request,
}) => {
  const email = "motdepasse@example.test";
  const newPassword = `autre-mot-de-passe-${Date.now()}`;
  await page.goto("/mot-de-passe-oublie");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Si un compte existe");
  const link = await authLinkFor(request, email);

  await signIn(page, "particulier@example.test");
  await expireSession(context);

  await page.goto(link);
  await expect(page).toHaveURL(/\/nouveau-mot-de-passe$/);
  await page.getByLabel("Nouveau mot de passe").fill(newPassword);
  await page.getByRole("button", { name: "Enregistrer mon mot de passe" }).click();
  await expect(page).toHaveURL(/\/mon-espace$/);
  await page.goto("/mon-compte");
  await expect(page.getByText(email).first()).toBeVisible();
});
