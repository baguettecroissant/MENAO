import { Body } from "@react-email/body";
import { Button } from "@react-email/button";
import { Container } from "@react-email/container";
import { Head } from "@react-email/head";
import { Heading } from "@react-email/heading";
import { Html } from "@react-email/html";
import { Preview } from "@react-email/preview";
import { Section } from "@react-email/section";
import { Text } from "@react-email/text";
import { colors } from "@menao/ui-tokens";
import type { SkyMoment } from "../../core/src/sky-moment.ts";
import { EMAIL_FOOTER, EMAIL_PREFERENCES_LABEL, quoted, type EmailContent } from "./content.ts";

// Polices système : les messageries ignorent le plus souvent les polices web.
const font = '"Helvetica Neue", Helvetica, Arial, sans-serif';

// Espace insécable avant « ! ? : ; » : la ponctuation ne passe jamais seule à la ligne.
const typo = (text: string) => text.replace(/ ([!?:;])/g, "\u00a0$1");

// Images servies par le site (public/images/email, densité ×2), à la largeur de la feuille.
export const SHEET = 560;
export const SHEET_CLASS = "feuille";
const BAY = { path: (moment: SkyMoment) => `/images/email/bay-${moment}.jpg`, height: 190 };
const TAPE = { path: "/images/email/tape.png", height: 66 };
const picture = {
  display: "block",
  width: "100%",
  maxWidth: SHEET,
  height: "auto",
  border: 0,
  outline: "none",
  textDecoration: "none",
} as const;

/**
 * Mise en page commune des e-mails MENAO (F-365, ADR 0542) : la baie du site en bandeau, à l'heure
 * de l'envoi, avec le logo ; la feuille blanche ; le bouton en pilule ; le mètre déroulé qui ferme
 * la feuille ; le pied de page. Images bloquées : le mot « MENAO » sur fond bleu clair, et tout le
 * texte. Sans adresse du site (aperçus), le bandeau est remplacé par le mot « menao ».
 */
export function NotificationEmail({
  content,
  siteUrl = "",
  footer = EMAIL_FOOTER,
  preferencesUrl,
  moment = "day",
}: {
  content: EmailContent;
  siteUrl?: string;
  /** Pied de page : par défaut celui des titulaires d'un compte MENAO. */
  footer?: string;
  /** Lien vers les préférences d'e-mail (notifications des titulaires d'un compte, ADR 0219). */
  preferencesUrl?: string;
  /** Lumière du bandeau : aube, jour, soir ou nuit à Nice. */
  moment?: SkyMoment;
}) {
  const base = siteUrl.replace(/\/+$/, "");
  return (
    <Html lang="fr">
      <Head />
      <Preview>{content.preview}</Preview>
      <Body
        style={{
          backgroundColor: colors.background,
          fontFamily: font,
          margin: 0,
          padding: "24px 0",
        }}
      >
        <Container
          className={SHEET_CLASS}
          style={{ maxWidth: SHEET + 32, margin: "0 auto", padding: "0 16px" }}
        >
          <Section
            align="center"
            style={{
              backgroundColor: colors["primary-soft"],
              borderRadius: "16px 16px 0 0",
              textAlign: "center",
            }}
          >
            {base ? (
              <img
                src={`${base}${BAY.path(moment)}`}
                width={SHEET}
                height={BAY.height}
                alt="MENAO"
                style={{
                  ...picture,
                  borderRadius: "16px 16px 0 0",
                  // Mot affiché quand la messagerie bloque les images.
                  color: colors["primary-strong"],
                  fontSize: 26,
                  fontWeight: 700,
                  lineHeight: `${BAY.height}px`,
                }}
              />
            ) : (
              <Text
                style={{ fontSize: 26, fontWeight: 700, color: colors.primary, margin: "24px 0" }}
              >
                menao
              </Text>
            )}
          </Section>
          <Section
            style={{
              backgroundColor: colors.surface,
              borderLeft: `1px solid ${colors.border}`,
              borderRight: `1px solid ${colors.border}`,
              padding: "30px 26px 22px",
            }}
          >
            <Heading
              as="h1"
              style={{
                fontSize: 25,
                lineHeight: "31px",
                letterSpacing: "-0.02em",
                color: colors.foreground,
                margin: "0 0 18px",
              }}
            >
              {typo(content.title)}
            </Heading>
            {content.paragraphs.map((paragraph) => (
              <Text
                key={paragraph}
                style={{
                  fontSize: 16,
                  lineHeight: "25px",
                  color: colors.foreground,
                  margin: "0 0 12px",
                }}
              >
                {typo(paragraph)}
              </Text>
            ))}
            {content.quote && (
              <Text
                style={{
                  fontSize: 16,
                  lineHeight: "25px",
                  color: colors.foreground,
                  backgroundColor: colors["primary-softer"],
                  borderLeft: `3px solid ${colors.primary}`,
                  borderRadius: 8,
                  margin: "0 0 16px",
                  padding: "10px 14px",
                  // Paragraphes d'une réponse de l'équipe conservés.
                  whiteSpace: "pre-line",
                }}
              >
                {quoted(content.quote)}
              </Text>
            )}
            {content.postscript && (
              <Text
                style={{
                  fontSize: 16,
                  lineHeight: "25px",
                  color: colors.foreground,
                  margin: "0 0 12px",
                }}
              >
                {typo(content.postscript)}
              </Text>
            )}
            <Section style={{ textAlign: "center", paddingTop: 12 }}>
              <Button
                href={content.cta.url}
                style={{
                  backgroundColor: colors.primary,
                  color: colors["primary-foreground"],
                  borderRadius: 9999,
                  fontSize: 16,
                  fontWeight: 600,
                  padding: "14px 28px",
                  textDecoration: "none",
                }}
              >
                {content.cta.label}
              </Button>
            </Section>
          </Section>
          {/* Le mètre MENAO, déroulé sur toute la largeur, ferme la feuille. */}
          <Section
            style={{
              backgroundColor: colors.surface,
              borderLeft: `1px solid ${colors.border}`,
              borderRight: `1px solid ${colors.border}`,
              borderBottom: `1px solid ${colors.border}`,
              fontSize: 0,
              lineHeight: 0,
            }}
          >
            {base ? (
              <img
                src={`${base}${TAPE.path}`}
                width={SHEET}
                height={TAPE.height}
                alt=""
                style={picture}
              />
            ) : (
              <>&nbsp;</>
            )}
          </Section>
          <Text
            style={{
              fontSize: 13,
              lineHeight: "20px",
              color: colors["muted-foreground"],
              margin: "20px 4px 0",
            }}
          >
            {typo(footer)}
            {preferencesUrl && (
              <>
                {" "}
                {/* Lien simple : l'Edge Function notify n'importe pas @react-email/link. */}
                <a href={preferencesUrl} style={{ color: colors["muted-foreground"] }}>
                  {EMAIL_PREFERENCES_LABEL}
                </a>
              </>
            )}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
