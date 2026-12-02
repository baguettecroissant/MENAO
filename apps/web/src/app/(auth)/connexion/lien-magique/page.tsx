import { AuthPage } from "@/components/auth/auth-page";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { MagicLinkForm } from "./magic-link-form";

export default function MagicLinkPage() {
  return (
    <AuthPage title={fr.magicLink.title} intro={fr.magicLink.intro}>
      <MagicLinkForm />
      <p className="text-center text-sm">
        <TextLink href="/connexion">{fr.magicLink.back}</TextLink>
      </p>
    </AuthPage>
  );
}
