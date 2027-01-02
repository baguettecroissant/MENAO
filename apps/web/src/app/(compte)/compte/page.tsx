import type { Metadata } from "next";
import { AccountScreen } from "@/components/account/account-screen";
import { fr } from "@/i18n/fr";
import { requireAccount } from "@/lib/account/session";

export const metadata: Metadata = { title: `${fr.account.title} — MENAO` };

/** « Mon compte » (F-08, ADR 0039 ; refonte F-322, ADR 0508) : données du compte, puis l'écran. */
export default async function AccountPage({ searchParams }: PageProps<"/compte">) {
  const params = await searchParams;
  // Page publique « Supprimer mon compte » (ADR 0526) : la demande s'ouvre, connexion comprise.
  const deletionOpen = params.supprimer === "1";
  const { supabase, user, email, role } = await requireAccount(
    deletionOpen ? "/compte?supprimer=1" : undefined,
    { direction: true },
  );
  // Direction venue de son espace terrain (F-516) : elle lit les demandes de tous, pas la sienne.
  const direction = role === "admin";
  const pro = role !== "particulier";
  const artisanSide = role === "artisan" || role === "artisan_en_attente";
  const [{ data: profile }, { data: deletion }, { data: sessions }, { data: member }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("first_name, last_name, phone, marketing_opt_in, avatar_path")
        .eq("user_id", user.id)
        .single(),
      direction
        ? Promise.resolve({ data: null })
        : supabase
            .from("tickets")
            .select("created_at")
            .eq("type", "suppression_compte")
            .neq("status", "resolu")
            .maybeSingle(),
      supabase.rpc("my_sessions"),
      artisanSide
        ? supabase
            .from("artisan_members")
            .select("artisan_id, role")
            .eq("user_id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
  // Entreprise : celle dont il est le patron, ou celle dont il est membre de l'équipe.
  const { data: company } = artisanSide
    ? await supabase
        .from("artisans")
        .select("nom_commercial, raison_sociale")
        .eq(member ? "id" : "user_id", member ? member.artisan_id : user.id)
        .maybeSingle()
    : { data: null };
  const roleLabel = member
    ? fr.pro.team.roles[member.role]
    : artisanSide
      ? fr.pro.team.patron
      : fr.roles[role as keyof typeof fr.roles];

  return (
    <AccountScreen
      profile={profile}
      email={email ?? ""}
      pendingEmail={user.new_email ?? null}
      pro={pro}
      userId={user.id}
      photoUrl={
        profile?.avatar_path
          ? supabase.storage.from("avatars").getPublicUrl(profile.avatar_path).data.publicUrl
          : null
      }
      deletionRequestedAt={deletion?.created_at ?? null}
      deletionOpen={deletionOpen}
      emailConfirmed={params.email === "confirme"}
      phoneHint={
        role === "commercial" || direction ? fr.account.profile.phoneHintCommercial : undefined
      }
      ownPhoto={!artisanSide}
      direction={direction}
      emailsInNotifications={["particulier", "artisan", "artisan_en_attente"].includes(role)}
      exchanges={!artisanSide}
      createdAt={user.created_at}
      roleLabel={roleLabel}
      company={company ? company.nom_commercial || company.raison_sociale : null}
      sessions={sessions ?? []}
    />
  );
}
