import {
  ARTISAN_CANCELLABLE_STATUSES,
  type ChantierQuestion,
  type ChantierRights,
  type ChantierStatus,
  type ChantierTeamMember,
} from "@menao/core";
import type { ArtisanChantierDetail } from "@menao/validation";
import { router } from "expo-router";
import {
  CircleHelp,
  CircleX,
  MessageCircleQuestionMark,
  ReceiptEuro,
  StickyNote,
  TriangleAlert,
  UserRound,
  Users,
} from "lucide-react-native";
import { ExampleLock } from "@/components/examples";
import { clientNameOf, placeOf } from "@/components/pro/chantier-sheet";
import { ChantierTeamForm, teamSummary } from "@/components/pro/chantier-team-card";
import { ClientChantierCard } from "@/components/pro/client-chantier-card";
import { FicheLink } from "@/components/pro/fiche-kit";
import { ClientQuestions } from "@/components/pro/client-questions";
import { Fold, FoldRow } from "@/components/pro/fold";
import { RequestContact, clientPhoto } from "@/components/pro/request-sheet";
import { fr } from "@/i18n/fr";

/**
 * Lignes communes aux deux fiches d'un chantier, avant et après l'acompte (F-455, ADR 0616). Des
 * fonctions, pas des composants : le groupe ne trace un trait qu'entre les lignes présentes.
 */

const l = fr.proSheet.lines;
const q = fr.chantierQuestion;

/** Le client : ses coordonnées, ou le lien du devis pour un client du carnet. */
export const clientLine = (c: ArtisanChantierDetail, example: boolean) => {
  // Client du carnet, devis envoyé : le lien à lui transmettre est là, ligne ouverte.
  const sent = c.origin === "client" && c.chantier.status === "devis_envoye";
  return (
    <Fold
      key="client"
      icon={UserRound}
      visual={clientPhoto(c)}
      title={clientNameOf(c)}
      detail={placeOf(c) || null}
      // Sans e-mail, personne d'autre que l'artisan ne lui envoie le lien.
      alert={sent && !example && c.liens && !c.client.email ? l.quoteLink : null}
      open={sent}
    >
      {c.origin === "client" ? (
        <ClientChantierCard c={c} example={example} />
      ) : (
        <RequestContact detail={c} person={false} />
      )}
    </Fold>
  );
};

/** « Équipe sur ce chantier » pour le patron ou le chef ; rien sans membre. */
export const teamLine = (
  chantierId: string,
  members: ChantierTeamMember[] | null,
  onChange: (members: ChantierTeamMember[]) => void,
) =>
  members && members.length > 0 ? (
    <Fold
      key="equipe"
      icon={Users}
      title={fr.proChantierTeam.title}
      detail={teamSummary(members) ?? l.noTeam}
      brief
    >
      <ChantierTeamForm chantierId={chantierId} members={members} onChange={onChange} />
    </Fold>
  ) : null;

/** Ce que le client a demandé, et ce que l'assistante lui a répondu (F-488) ; rien sans question. */
export const questionsLine = (questions: readonly ChantierQuestion[]) => {
  if (questions.length === 0) return null;
  const waiting = questions.filter((x) => x.answer === null).length;
  return (
    <Fold
      key="questions"
      icon={MessageCircleQuestionMark}
      title={q.fold}
      detail={[q.count(questions.length), waiting > 0 && q.waiting(waiting)]
        .filter(Boolean)
        .join(" · ")}
      brief
    >
      <ClientQuestions questions={questions} />
    </Fold>
  );
};

/**
 * « Mes notes » : code d'accès, matériel à prévoir… lues par l'artisan seul. Celles de son carnet
 * rangées avec ce chantier (F-481), et le compte rendu de la visite.
 */
export const notesLine = (c: ArtisanChantierDetail, example: boolean) => {
  const visit = c.appointment ? (c.appointment.notes?.trim() ?? "") : null;
  if (example && visit === null) return null;
  return (
    <ExampleLock key="notes" locked={example}>
      <FoldRow
        icon={StickyNote}
        title={l.notes}
        detail={visit || l.noNotes}
        brief
        href={{
          pathname: "/pro-notes",
          params: {
            chantier: c.chantier.id,
            titre: c.chantier.title,
            detail: [c.client.first_name, c.client.last_name].filter(Boolean).join(" "),
            ...(visit === null ? {} : { visite: visit }),
          },
        }}
      />
    </ExampleLock>
  );
};

/** Chef d'équipe ou ouvrier : ticket envoyé au patron, sans aucun montant (F-302, ADR 0495). */
export const ticketLine = (chantierId: string) => (
  <FoldRow
    key="ticket"
    icon={ReceiptEuro}
    title={fr.proTicket.title}
    detail={fr.proTicket.hint}
    href={{ pathname: "/pro-ticket", params: { chantier: chantierId } }}
  />
);

/** « Il faut un autre métier ? » : l'équipe MENAO trouve l'artisan. */
export const expertiseLine = (c: ArtisanChantierDetail, example: boolean) => (
  <ExampleLock key="expertise" locked={example}>
    <FoldRow
      icon={CircleHelp}
      title={fr.proExpertise.open}
      detail={fr.proLiveRequests.expertiseShort}
      href={`/opportunite/${c.id}/expertise`}
    />
  </ExampleLock>
);

/** « Signaler un problème » sur ce chantier (F-41). */
export const reportLine = (chantierId: string, example: boolean) => (
  <ExampleLock key="signaler" locked={example}>
    <FoldRow icon={TriangleAlert} title={l.report} href={`/chantier/${chantierId}/signaler`} />
  </ExampleLock>
);

/** « Annuler le chantier », tout en bas, tant que c'est possible. */
export function CancelChantierLink({
  chantierId,
  status,
  rights,
  example,
}: {
  chantierId: string;
  status: ChantierStatus;
  rights: ChantierRights;
  example: boolean;
}) {
  if (!rights.decisions || !(ARTISAN_CANCELLABLE_STATUSES as readonly string[]).includes(status)) {
    return null;
  }
  return (
    <ExampleLock locked={example} note>
      <FicheLink
        icon={CircleX}
        label={fr.proAppointment.cancel}
        tone="danger"
        onPress={() => router.push(`/pro-chantier/${chantierId}/annuler`)}
      />
    </ExampleLock>
  );
}
