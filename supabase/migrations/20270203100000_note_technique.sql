-- Note technique d'un devis (F-470, ADR 0633) : comment faire le travail, pour l'artisan et son
-- équipe. Jamais pour le client, ni pour l'équipe MENAO.
-- - `quote_technical_notes` : gestes, quantités, matériel, temps ; aucun montant.
-- - `quote_technical_note_costs` : prix d'achat et rentabilité, pour le patron seul (ADR 0466).
-- Les deux sont écrites par la fonction serveur quote-note.

create table public.quote_technical_notes (
  quote_id uuid primary key references public.quotes (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  status text not null default 'preparation'
    check (status in ('preparation', 'prete', 'echec')),
  -- Empreinte des lignes du devis au moment du calcul : différente, la note est à refaire.
  fingerprint text check (char_length(fingerprint) <= 60),
  note jsonb check (jsonb_typeof(note) = 'object' and pg_column_size(note) <= 1000000),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'prete' or note is not null)
);
create index quote_technical_notes_artisan_idx on public.quote_technical_notes (artisan_id);
create index quote_technical_notes_chantier_idx
  on public.quote_technical_notes (chantier_id, updated_at desc);

-- Devis signé : lu hors des droits du devis, que l'équipe n'a pas (l'argent reste au patron).
create function app.quote_is_signed(p_quote_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.quotes q where q.id = p_quote_id and q.status = 'signe')
$$;
revoke execute on function app.quote_is_signed(uuid) from public, anon;
grant execute on function app.quote_is_signed(uuid) to authenticated;

alter table public.quote_technical_notes enable row level security;
revoke all on public.quote_technical_notes from anon, authenticated;
grant select on public.quote_technical_notes to authenticated;
-- Le patron, dès le brouillon ; son équipe, sur les chantiers qu'elle voit, une fois le devis signé.
create policy "quote_technical_notes : l'entreprise seule" on public.quote_technical_notes
  for select to authenticated
  using (
    artisan_id = (select app.my_owned_artisan_id())
    or (
      artisan_id = (select app.my_artisan_id())
      and app.can_see_chantier(chantier_id, artisan_id)
      and app.quote_is_signed(quote_id)
    )
  );

create table public.quote_technical_note_costs (
  quote_id uuid primary key references public.quote_technical_notes (quote_id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  money jsonb not null check (jsonb_typeof(money) = 'object' and pg_column_size(money) <= 500000)
);
create index quote_technical_note_costs_artisan_idx
  on public.quote_technical_note_costs (artisan_id);

alter table public.quote_technical_note_costs enable row level security;
revoke all on public.quote_technical_note_costs from anon, authenticated;
grant select on public.quote_technical_note_costs to authenticated;
create policy "quote_technical_note_costs : le patron seul" on public.quote_technical_note_costs
  for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));

-- Une seule préparation à la fois ; une préparation abandonnée se reprend après trois minutes.
create function public.quote_note_claim(p_quote_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed uuid;
begin
  insert into public.quote_technical_notes as n (quote_id, artisan_id, chantier_id)
  select q.id, q.artisan_id, q.chantier_id from public.quotes q where q.id = p_quote_id
  on conflict (quote_id) do update set status = 'preparation', started_at = now()
    where n.status <> 'preparation' or n.started_at < now() - interval '3 minutes'
  returning n.quote_id into v_claimed;
  return v_claimed is not null;
end;
$$;
revoke execute on function public.quote_note_claim(uuid) from public, anon, authenticated;
grant execute on function public.quote_note_claim(uuid) to service_role;

alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in (
    'analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot',
    'voice-assistant', 'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat',
    'quote-draft', 'artisan-agent', 'quote-note'
  ));
