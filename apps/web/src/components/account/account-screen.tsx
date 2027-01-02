import {
  Bell,
  BookOpen,
  Camera,
  Download,
  FileText,
  Headset,
  KeyRound,
  LifeBuoy,
  LogOut,
  Mail,
  Megaphone,
  Phone,
  ShieldCheck,
  Smartphone,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutForm } from "@/components/auth/sign-out-form";
import {
  CommunicationsForm,
  EmailForm,
  PasswordForm,
  ProfileForm,
} from "@/components/account/account-forms";
import {
  DevicesPanel,
  DrawerRow,
  LinkRow,
  type AccountSession,
} from "@/components/account/account-rows";
import { DeletionDrawer } from "@/components/account/deletion-drawer";
import { AccountPhotoCard } from "@/components/account/photo-card";
import { Alert, Card, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay, formatPhone } from "@/lib/format";

const t = fr.account;

const monthYear = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

/** Bloc de Mon compte : grand titre, aide, puis des lignes. */
function Block({
  id,
  icon: Icon,
  title,
  hint,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <section aria-labelledby={id} className="flex flex-col">
        <div className="flex items-center gap-3 pb-2">
          <span
            aria-hidden="true"
            className="flex size-[2.625rem] shrink-0 items-center justify-center rounded-xl bg-background text-label"
          >
            <Icon className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <h2 id={id} className="font-display text-xl leading-tight font-bold tracking-tight">
              {title}
            </h2>
            <p className="text-[0.8125rem] text-label">{hint}</p>
          </div>
        </div>
        {children}
      </section>
    </Card>
  );
}

export type AccountProfile = {
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  marketing_opt_in: boolean;
};

/**
 * Écran « Mon compte » (F-08, ADR 0039 ; refonte F-322, ADR 0508), commun au particulier, à
 * l'artisan et à son équipe : en-tête d'identité, puis trois blocs (Identité, Connexion et
 * sécurité, Données et confidentialité) en lignes ; chaque réglage s'ouvre dans un tiroir.
 * L'entreprise reste dans Mon entreprise, les choix d'e-mails dans Notifications.
 */
export function AccountScreen({
  profile,
  email,
  pendingEmail,
  pro,
  userId,
  photoUrl = null,
  deletionRequestedAt,
  deletionOpen = false,
  emailConfirmed,
  phoneHint,
  emailsInNotifications = false,
  exchanges = true,
  ownPhoto = true,
  direction = false,
  createdAt,
  roleLabel,
  company = null,
  sessions,
}: {
  profile: AccountProfile | null;
  email: string;
  /** Nouvelle adresse en attente de confirmation. */
  pendingEmail: string | null;
  pro: boolean;
  userId: string;
  photoUrl?: string | null;
  /** Demande de suppression en cours : sa date. */
  deletionRequestedAt: string | null;
  /** Ouvre la demande de suppression dès l'arrivée (page publique, ADR 0526). */
  deletionOpen?: boolean;
  /** Retour d'un lien de confirmation d'adresse e-mail. */
  emailConfirmed: boolean;
  /** Texte sous le téléphone propre au rôle (conseiller, ADR 0394). */
  phoneHint?: string;
  /** Particulier et artisan : les choix d'e-mails ont leur page (/compte/notifications, ADR 0515). */
  emailsInNotifications?: boolean;
  /**
   * « Mes échanges avec MENAO » : pas pour l'artisan, qui les trouve dans « Aide et support »
   * (F-332, ADR 0515).
   */
  exchanges?: boolean;
  /** Photo réglée ici ; l'artisan règle la sienne dans « Mon profil ». */
  ownPhoto?: boolean;
  /**
   * Direction sur le terrain (F-516) : nom, téléphone, photo et appareils seulement. Le reste
   * touche à son accès à l'administration.
   */
  direction?: boolean;
  /** Création du compte (« Membre depuis »). */
  createdAt: string;
  roleLabel: string;
  /** Artisan et équipe : le nom de l'entreprise. */
  company?: string | null;
  sessions: AccountSession[];
}) {
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  const initials = [profile?.first_name, profile?.last_name]
    .map((part) => part?.charAt(0).toUpperCase() ?? "")
    .join("");
  const pill = "rounded-pill px-2.5 py-1 text-xs font-semibold";
  const profileForm = (
    <ProfileForm
      firstName={profile?.first_name ?? ""}
      lastName={profile?.last_name ?? ""}
      phone={profile?.phone ?? null}
      pro={pro}
      phoneHint={phoneHint}
    />
  );

  return (
    <main
      className={`mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10 ${pro ? "" : "lg:px-10"}`}
    >
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <p className="text-[0.9375rem] text-label sm:text-base">{pro ? t.introPro : t.intro}</p>
      </div>
      {emailConfirmed && (
        <Alert tone="success">{pendingEmail ? t.email.partial : t.email.confirmed}</Alert>
      )}

      <Card className="bg-gradient-to-r from-surface from-55% to-primary-soft">
        <div className="flex items-center gap-4 sm:gap-5">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- image non optimisée (spec §4.4)
            <img
              src={photoUrl}
              alt=""
              className="size-16 shrink-0 rounded-full border-4 border-surface object-cover shadow-card sm:size-[4.75rem]"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-16 shrink-0 items-center justify-center rounded-full border-4 border-surface bg-gradient-to-br from-[#c7d2fe] to-[#818cf8] font-display text-2xl font-extrabold text-white shadow-card sm:size-[4.75rem]"
            >
              {initials || <UserRound className="size-7" />}
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="font-display text-2xl leading-tight font-bold tracking-tight sm:text-[1.875rem]">
              {name || email}
            </p>
            {name && <p className="truncate text-sm text-label">{email}</p>}
            <div className="flex flex-wrap gap-1.5">
              <span className={`${pill} bg-primary-soft text-primary-strong`}>
                {company ? `${roleLabel} · ${company}` : roleLabel}
              </span>
              <span className={`${pill} bg-background text-label`}>
                {t.memberSince(monthYear.format(new Date(createdAt)))}
              </span>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Block
            id="bloc-identite"
            icon={UserRound}
            title={t.blocks.identity.title}
            hint={pro ? t.blocks.identity.hint : t.blocks.identityClient.hint}
          >
            <DrawerRow
              icon={<UserRound className="size-[1.125rem]" />}
              label={t.rows.name}
              value={name || t.rows.phoneNone}
              title={t.profile.title}
            >
              {profileForm}
            </DrawerRow>
            <DrawerRow
              icon={<Phone className="size-[1.125rem]" />}
              label={t.rows.phone}
              value={profile?.phone ? formatPhone(profile.phone) : t.rows.phoneNone}
              title={t.profile.title}
            >
              {profileForm}
            </DrawerRow>
            {!ownPhoto ? (
              <LinkRow
                icon={<Camera className="size-[1.125rem]" />}
                label={t.rows.photo}
                value={t.rows.photoPro}
                action={t.rows.myFiche}
                href="/pro/profil"
              />
            ) : (
              <DrawerRow
                icon={<Camera className="size-[1.125rem]" />}
                label={t.rows.photo}
                value={photoUrl ? t.rows.photoSet : t.rows.photoNone}
                title={t.photo.title}
              >
                <AccountPhotoCard userId={userId} photoUrl={photoUrl} initials={initials} />
              </DrawerRow>
            )}
          </Block>

          {!direction && (
            <Block
              id="bloc-donnees"
              icon={FileText}
              title={t.blocks.data.title}
              hint={t.blocks.data.hint}
            >
              {emailsInNotifications ? (
                <LinkRow
                  icon={<Bell className="size-[1.125rem]" />}
                  label={t.rows.notifications}
                  value={t.rows.notificationsValue}
                  href="/compte/notifications"
                />
              ) : (
                <DrawerRow
                  icon={<Megaphone className="size-[1.125rem]" />}
                  label={t.communications.title}
                  value={t.rows.communicationsValue}
                  title={t.communications.title}
                >
                  <CommunicationsForm marketingOptIn={profile?.marketing_opt_in ?? false} />
                </DrawerRow>
              )}
              <LinkRow
                icon={<Download className="size-[1.125rem]" />}
                label={t.data.download}
                value={t.data.intro}
                href="/compte/donnees"
                download
              />
              {exchanges && (
                <LinkRow
                  icon={<Headset className="size-[1.125rem]" />}
                  label={t.rows.exchanges}
                  value={t.rows.exchangesValue}
                  href="/echanges"
                />
              )}
              <DrawerRow
                icon={<BookOpen className="size-[1.125rem]" />}
                label={t.rows.legal}
                value={t.rows.legalValue}
                action={t.rows.read}
                title={t.rows.legal}
              >
                <ul className="flex flex-col gap-3 text-[0.9375rem]">
                  {(
                    [
                      [pro ? "/cgu-professionnels" : "/cgu", t.legal.cgu],
                      [
                        pro ? "/confidentialite-professionnels" : "/confidentialite",
                        t.legal.privacy,
                      ],
                      ["/mentions-legales", t.legal.notice],
                    ] as const satisfies readonly (readonly [Route, string])[]
                  ).map(([href, label]) => (
                    <li key={href}>
                      <Link href={href} className="font-semibold text-primary hover:underline">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </DrawerRow>
            </Block>
          )}
        </div>

        <Block
          id="bloc-securite"
          icon={ShieldCheck}
          title={t.blocks.security.title}
          hint={t.blocks.security.hint}
        >
          {!direction && (
            <>
              <DrawerRow
                icon={<Mail className="size-[1.125rem]" />}
                label={t.rows.email}
                value={pendingEmail ? t.email.pending(pendingEmail) : email}
                title={t.email.title}
              >
                <EmailForm email={email} pendingEmail={pendingEmail} />
              </DrawerRow>
              <DrawerRow
                icon={<KeyRound className="size-[1.125rem]" />}
                label={t.rows.password}
                value="••••••••"
                title={t.password.title}
              >
                <PasswordForm />
              </DrawerRow>
            </>
          )}
          <DrawerRow
            icon={<Smartphone className="size-[1.125rem]" />}
            label={t.rows.devices}
            value={t.rows.devicesValue(sessions.length)}
            action={t.rows.see}
            title={t.devices.title}
          >
            <DevicesPanel sessions={sessions} />
          </DrawerRow>
        </Block>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 px-1">
        <SignOutForm>
          <button type="submit" className={buttonClasses({ variant: "outline", block: false })}>
            <LogOut aria-hidden="true" className="size-4" />
            {t.signOut}
          </button>
        </SignOutForm>
        {deletionRequestedAt ? (
          <p className="flex items-center gap-2 text-sm text-label">
            <LifeBuoy aria-hidden="true" className="size-4 shrink-0" />
            {t.deletion.pending(formatDay(deletionRequestedAt))}
          </p>
        ) : (
          !direction && <DeletionDrawer initiallyOpen={deletionOpen} />
        )}
      </div>
    </main>
  );
}
