"use client";

import { teamMemberName, type ChantierTeamMember } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { InstructionForm } from "@/components/pro/live/instruction-form";
import { InstructionList } from "@/components/pro/live/instruction-list";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { saveChantierTeam } from "@/lib/artisan/team-actions";
import { fetchSiteInstructions, siteInstructionsKey } from "@/lib/artisan/team-day-data";
import { createClient } from "@/lib/supabase/client";
import { keepInput } from "@/lib/keep-input";

const t = fr.pro.chantierTeam;
const ti = fr.proLive.team;

/**
 * « Équipe sur ce chantier » (ADR 0241) : le patron ou le chef d'équipe coche les membres qui y
 * travaillent. Un ouvrier ne voit que les chantiers qui lui sont attribués.
 */
export function ChantierTeamForm({
  chantierId,
  members,
}: {
  chantierId: string;
  members: ChantierTeamMember[];
}) {
  const [state, action, pending] = useActionState(reachAction(saveChantierTeam), initialFormState);
  return (
    <>
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <form action={action} onSubmit={keepInput(action)} className="flex flex-col gap-3">
        <input type="hidden" name="chantierId" value={chantierId} />
        <ul className="flex flex-col">
          {members.map((m) => (
            <li key={m.userId}>
              <label className="flex min-h-touch cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  name="userIds"
                  value={m.userId}
                  defaultChecked={m.assigned}
                  className="size-4 accent-primary"
                />
                <span className="font-medium">{teamMemberName({ ...m, email: null })}</span>
                <span className="text-muted-foreground">{fr.pro.team.roles[m.role]}</span>
              </label>
            </li>
          ))}
        </ul>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.success && <Alert tone="success">{state.success}</Alert>}
        <Button
          type="submit"
          variant="outline"
          block={false}
          disabled={pending}
          className="sm:self-start"
        >
          {t.save}
        </Button>
      </form>
      <SiteInstructions chantierId={chantierId} members={members} />
    </>
  );
}

/** Consignes de ce chantier (F-487) : à qui, quoi, et ce qui est fait. */
function SiteInstructions({
  chantierId,
  members,
}: {
  chantierId: string;
  members: ChantierTeamMember[];
}) {
  const [supabase] = useState(createClient);
  const [giving, setGiving] = useState(false);
  const { data = [] } = useQuery({
    queryKey: siteInstructionsKey(chantierId),
    queryFn: () => fetchSiteInstructions(supabase, chantierId),
  });
  const people = members
    .filter((m) => m.assigned)
    .map((m) => ({
      userId: m.userId,
      name: m.firstName ?? teamMemberName({ ...m, email: null }),
      sites: [],
    }));
  if (people.length === 0 && data.length === 0) return null;
  return (
    <section
      aria-labelledby="consignes-chantier"
      className="flex flex-col gap-2 border-t border-border pt-4"
    >
      <h3 id="consignes-chantier" className="font-sans! text-base! font-bold">
        {ti.site}
      </h3>
      {data.length === 0 && <p className="text-sm text-muted-foreground">{ti.siteEmpty}</p>}
      <InstructionList
        items={data}
        who={(i) => data.find((x) => x.id === i.id)?.firstName ?? null}
        onRemove
      />
      {people.length > 0 && (
        <Button
          type="button"
          variant="outline"
          block={false}
          className="self-start"
          onClick={() => setGiving(true)}
        >
          <Plus aria-hidden="true" className="size-4" />
          {ti.give}
        </Button>
      )}
      {giving && (
        <InstructionForm
          people={people}
          site={{ id: chantierId }}
          onClose={() => setGiving(false)}
        />
      )}
    </section>
  );
}
