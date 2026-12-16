-- Dépenses « À vérifier » (lot 115 C « Zéro saisie », F-302, ADR 0495). Tout ce qui n'est pas saisi
-- à la main (dépôt groupé du patron, ticket envoyé par un chef d'équipe ou un ouvrier, e-mail plus
-- tard) arrive dans une boîte à part, lu par l'IA. Une pièce en attente n'est PAS une dépense : elle
-- vit dans sa propre table et ne compte donc nulle part (marge du mois, rentabilité du chantier,
-- exports, envoi au comptable, prix d'achat de la bibliothèque lisent `expenses`, où elle n'est
-- pas). Elle ne devient une dépense qu'à la validation du patron ; écartée, elle disparaît.
--
-- Droits (ADR 0466) : l'argent est au patron seul. Lui seul lit, valide et écarte. Le chef
-- d'équipe et l'ouvrier déposent un ticket (par l'Edge Function expense-inbox, clé de service) pour
-- un chantier qu'ils voient ; ils ne lisent ni cette table, ni `expenses`, ni les pièces rangées.
--
-- TODO(legal) : durée de conservation des pièces écartées et des justificatifs (aujourd'hui une
-- pièce écartée est supprimée, une pièce validée suit la dépense) ; information des salariés sur
-- l'envoi de tickets (cf. TODO(legal) de 20261107130000_comptes_equipe.sql).

-- « email » : prévu pour l'adresse de transfert (PR suivante, après le DNS), jamais posé ici.
create type public.expense_piece_source as enum ('depot_groupe', 'ticket', 'email');

create table public.expense_pieces (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  source public.expense_piece_source not null,
  -- Ticket : le membre de l'équipe qui l'a envoyé, et son prénom au jour de l'envoi.
  sent_by uuid references auth.users (id) on delete set null,
  sender_first_name text check (char_length(sender_first_name) between 1 and 100),
  -- Ticket : chantier indiqué par l'ouvrier. Ce n'est qu'une proposition, le patron confirme.
  chantier_id uuid references public.chantiers (id) on delete set null,
  note text check (char_length(note) between 1 and 300),
  -- Ce qui est écrit sur la pièce à propos du chantier (référence, client, adresse de livraison,
  -- ADR 0494) : sert à proposer un chantier, disparaît avec la pièce.
  chantier_hint jsonb check (chantier_hint is null or jsonb_typeof(chantier_hint) = 'object'),
  -- Lecture par l'IA : rien d'obligatoire (pièce illisible, limite horaire atteinte).
  is_read boolean not null default false,
  title text check (char_length(title) between 1 and 140),
  supplier_name text check (char_length(supplier_name) between 1 and 120),
  reference text check (char_length(reference) between 1 and 60),
  kind public.expense_kind,
  category public.expense_category,
  issued_on date,
  due_on date,
  paid boolean not null default false,
  total_ht_cents bigint check (total_ht_cents between 0 and 1000000000),
  total_tva_cents bigint check (total_tva_cents between 0 and 1000000000),
  -- Lignes lues, dans les colonnes de expense_lines (100 au plus).
  lines jsonb not null default '[]'::jsonb
    check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 100),
  -- Pièce rangée dans « expense-documents/<artisan_id>/a-verifier/<uuid>/… » (espace privé).
  document_path text not null,
  document_mime text not null,
  created_at timestamptz not null default now()
);
create index expense_pieces_artisan_idx on public.expense_pieces (artisan_id, created_at desc);

alter table public.expense_pieces enable row level security;
revoke all on public.expense_pieces from anon, authenticated;
grant select on public.expense_pieces to authenticated;
-- Le patron seul ; écritures par les fonctions ci-dessous.
create policy "expense_pieces : lecture par le patron"
  on public.expense_pieces for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));

-- ---------------------------------------------------------------------------------------------
-- Ticket d'un membre de l'équipe : pour quel artisan ce compte peut-il envoyer un ticket sur ce
-- chantier ? Chef d'équipe (tous les chantiers de l'entreprise) ou ouvrier attribué au chantier,
-- membre actif ; chantier ni clôturé, ni annulé, ni refusé. Sinon null. Appelée par l'Edge
-- Function expense-inbox avant toute lecture.
-- ---------------------------------------------------------------------------------------------
create function public.expense_ticket_artisan(p_user_id uuid, p_chantier_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.artisan_id
  from public.chantiers c
  join public.artisans a on a.id = c.artisan_id and a.status in ('valide', 'suspendu', 'radie')
  where c.id = p_chantier_id
    and c.status not in ('cloture', 'annule', 'devis_refuse')
    and app.team_role_of(p_user_id) in ('chef', 'ouvrier')
    and app.user_can_see_chantier(p_user_id, c.id, c.artisan_id)
$$;
revoke execute on function public.expense_ticket_artisan(uuid, uuid) from public, anon, authenticated;
grant execute on function public.expense_ticket_artisan(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Nouvelle pièce « À vérifier », déposée par l'Edge Function expense-inbox (clé de service) une
-- fois le fichier vérifié et rangé. `p_reading` : colonnes posées par la lecture
-- (expensePieceColumns, @menao/core), ou null quand la pièce n'a pas été lue.
--  - depot_groupe : `p_user_id` est le patron de l'entreprise ;
--  - ticket : `p_user_id` peut envoyer un ticket sur `p_chantier_id` (ci-dessus) ; le patron est
--    prévenu (notification « ticket_envoye », pour lui seul).
-- ---------------------------------------------------------------------------------------------
create function public.add_expense_piece(
  p_artisan_id uuid,
  p_source public.expense_piece_source,
  p_user_id uuid,
  p_chantier_id uuid,
  p_note text,
  p_document_path text,
  p_document_mime text,
  p_reading jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_first_name text;
  v_chantier uuid;
  v_r jsonb := coalesce(p_reading, '{}'::jsonb);
  v_id uuid;
begin
  select a.user_id into v_owner from public.artisans a
  where a.id = p_artisan_id and a.status in ('valide', 'suspendu', 'radie');
  if v_owner is null or p_user_id is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if p_source = 'depot_groupe' then
    if v_owner <> p_user_id then
      raise exception 'acces_refuse' using errcode = '42501';
    end if;
  elsif p_source = 'ticket' then
    if p_chantier_id is null
      or public.expense_ticket_artisan(p_user_id, p_chantier_id) is distinct from p_artisan_id then
      raise exception 'acces_refuse' using errcode = '42501';
    end if;
    v_chantier := p_chantier_id;
    select nullif(btrim(p.first_name), '') into v_first_name
    from public.profiles p where p.user_id = p_user_id;
  else
    -- « email » : pas encore branché.
    raise exception 'source_invalide' using errcode = '22023';
  end if;
  if p_document_path is null
    or pg_catalog.left(p_document_path, 48) <> p_artisan_id::text || '/a-verifier/' then
    raise exception 'piece_invalide' using errcode = '22023';
  end if;
  -- Garde-fou : une boîte qui déborde n'accepte plus rien tant qu'elle n'est pas traitée.
  if (select count(*) from public.expense_pieces e where e.artisan_id = p_artisan_id) >= 300 then
    raise exception 'boite_pleine' using errcode = '54000';
  end if;

  insert into public.expense_pieces (
    artisan_id, source, sent_by, sender_first_name, chantier_id, note, chantier_hint, is_read,
    title, supplier_name, reference, kind, category, issued_on, due_on, paid, total_ht_cents,
    total_tva_cents, lines, document_path, document_mime
  ) values (
    p_artisan_id,
    p_source,
    case when p_source = 'ticket' then p_user_id end,
    v_first_name,
    v_chantier,
    case when p_source = 'ticket' then nullif(pg_catalog.left(btrim(p_note), 300), '') end,
    case when jsonb_typeof(v_r -> 'chantier_hint') = 'object' then v_r -> 'chantier_hint' end,
    coalesce((v_r ->> 'is_read')::boolean, false),
    nullif(pg_catalog.left(btrim(v_r ->> 'title'), 140), ''),
    nullif(pg_catalog.left(btrim(v_r ->> 'supplier_name'), 120), ''),
    nullif(pg_catalog.left(btrim(v_r ->> 'reference'), 60), ''),
    nullif(v_r ->> 'kind', '')::public.expense_kind,
    nullif(v_r ->> 'category', '')::public.expense_category,
    nullif(v_r ->> 'issued_on', '')::date,
    nullif(v_r ->> 'due_on', '')::date,
    coalesce((v_r ->> 'paid')::boolean, false),
    (v_r ->> 'total_ht_cents')::bigint,
    (v_r ->> 'total_tva_cents')::bigint,
    case when jsonb_typeof(v_r -> 'lines') = 'array' then v_r -> 'lines' else '[]'::jsonb end,
    p_document_path,
    p_document_mime
  )
  returning id into v_id;

  if p_source = 'ticket' then
    -- Au patron seul (ce type n'est pas copié à l'équipe) ; le montant lu ne part que chez lui.
    perform app.notify(v_owner, 'ticket_envoye'::public.notification_type, jsonb_build_object(
      'piece_id', v_id,
      'prenom', v_first_name,
      'fournisseur', nullif(btrim(v_r ->> 'supplier_name'), ''),
      'montant', (v_r ->> 'total_ht_cents')::bigint + (v_r ->> 'total_tva_cents')::bigint,
      'chantier_id', v_chantier,
      'titre', (select c.title from public.chantiers c where c.id = v_chantier)
    ));
  end if;
  return v_id;
end;
$$;
revoke execute on function public.add_expense_piece(
  uuid, public.expense_piece_source, uuid, uuid, text, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.add_expense_piece(
  uuid, public.expense_piece_source, uuid, uuid, text, text, text, jsonb
) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Validation par le patron : la pièce devient une dépense (artisan_save_expense), avec sa pièce
-- jointe, puis quitte la boîte.
--  - `p_expense` null : « Valider » ou « Tout valider », la dépense reprend ce qui a été lu et le
--    chantier confirmé `p_chantier_id` (null : « À classer ») ; refusé si la pièce est incomplète
--    (titre ou fournisseur, date, montants HT et TVA).
--  - `p_expense` et `p_lines` : la pièce a été ouverte et corrigée dans le formulaire.
-- ---------------------------------------------------------------------------------------------
create function public.artisan_validate_expense_piece(
  p_piece_id uuid,
  p_chantier_id uuid,
  p_expense jsonb,
  p_lines jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_pro_artisan_id();
  v_piece public.expense_pieces;
  v_origin text;
  v_expense jsonb;
  v_lines jsonb;
  v_id uuid;
begin
  if v_artisan is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  select * into v_piece from public.expense_pieces e
  where e.id = p_piece_id and e.artisan_id = v_artisan
  for update;
  if not found then
    raise exception 'piece_inconnue' using errcode = 'P0002';
  end if;
  v_origin := case when v_piece.is_read then 'lecture_ia' else 'manuelle' end;

  if p_expense is null then
    if coalesce(nullif(btrim(v_piece.title), ''), nullif(btrim(v_piece.supplier_name), '')) is null
      or v_piece.issued_on is null
      or v_piece.total_ht_cents is null
      or v_piece.total_tva_cents is null then
      raise exception 'piece_incomplete' using errcode = '22023';
    end if;
    v_expense := jsonb_build_object(
      'title', coalesce(nullif(btrim(v_piece.title), ''), btrim(v_piece.supplier_name)),
      'supplier_name', v_piece.supplier_name,
      'reference', v_piece.reference,
      'kind', coalesce(v_piece.kind, 'facture'),
      'category', v_piece.category,
      'issued_on', v_piece.issued_on,
      'due_on', case when v_piece.due_on >= v_piece.issued_on then v_piece.due_on end,
      'paid_on', case when v_piece.paid then v_piece.issued_on end,
      'chantier_id', p_chantier_id,
      'total_ht_cents', v_piece.total_ht_cents,
      'total_tva_cents', v_piece.total_tva_cents,
      'notes', v_piece.note,
      'origin', v_origin
    );
    v_lines := v_piece.lines;
  else
    v_expense := p_expense || jsonb_build_object('origin', v_origin);
    v_lines := coalesce(p_lines, '[]'::jsonb);
  end if;

  v_id := public.artisan_save_expense(null, v_expense, v_lines);
  update public.expenses
  set document_path = v_piece.document_path, document_mime = v_piece.document_mime
  where id = v_id;
  delete from public.expense_pieces where id = v_piece.id;
  return v_id;
end;
$$;
revoke execute on function public.artisan_validate_expense_piece(uuid, uuid, jsonb, jsonb)
  from public, anon;
grant execute on function public.artisan_validate_expense_piece(uuid, uuid, jsonb, jsonb)
  to authenticated;

-- Mise à l'écart par le patron : la pièce quitte la boîte ; renvoie le chemin du fichier, que
-- l'appelant retire de l'espace de stockage (comme artisan_delete_expense).
create function public.artisan_dismiss_expense_piece(p_piece_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_pro_artisan_id();
  v_path text;
begin
  if v_artisan is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  delete from public.expense_pieces
  where id = p_piece_id and artisan_id = v_artisan
  returning document_path into v_path;
  if v_path is null then
    raise exception 'piece_inconnue' using errcode = 'P0002';
  end if;
  return v_path;
end;
$$;
revoke execute on function public.artisan_dismiss_expense_piece(uuid) from public, anon;
grant execute on function public.artisan_dismiss_expense_piece(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- « Ticket envoyé » : notification dans l'application et en push, jamais par e-mail (comme les
-- badges). Fonction complétée en place (texte attendu vérifié, sinon la migration échoue).
-- ---------------------------------------------------------------------------------------------
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef(
    'app.email_wanted(uuid, public.notification_type)'::regprocedure);
  v_old constant text := $a$('badge_debloque', 'niveau_atteint')$a$;
  v_new constant text := $b$('badge_debloque', 'niveau_atteint', 'ticket_envoye')$b$;
begin
  if pg_catalog.strpos(v_def, v_old) = 0 then
    raise exception 'app.email_wanted : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_old, v_new);
end;
$do$;
