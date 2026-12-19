-- Lot 0 de la refonte de l'espace artisan (F-321) : un message masqué par l'équipe MENAO ne se
-- lit plus nulle part en dehors de l'équipe.
--
-- Avant : la table `messages` était lisible en entier par les parties du chantier (politique
-- par chantier, droit SELECT sur toutes les colonnes). Le site et l'appli passent par
-- `chantier_messages` (qui retire le contenu masqué), mais une requête directe ou le flux temps
-- réel rendaient encore le texte, le chemin de la pièce jointe et le motif de modération ; et le
-- fichier d'une photo masquée restait téléchargeable en parcourant le dossier du chantier.
--
-- Après :
-- - un message masqué n'est plus lisible en direct que par l'équipe MENAO (politique restrictive ;
--   l'équipe garde tout, back-office compris). Les écrans passent par `chantier_messages`, qui
--   affiche « message masqué » ; les fonctions de la messagerie sont en security definer ;
-- - fichier d'un message masqué réservé à l'équipe MENAO ;
-- - « Télécharger mes données » passe par `my_chantier_messages()` (contenu masqué retiré).

create policy "messages : message masqué réservé à l'équipe"
  on public.messages
  as restrictive
  for select
  to authenticated
  using (hidden_at is null or (select app.is_staff()));

/** Pièce jointe d'un message masqué (la ligne masquée n'est plus lisible par l'utilisateur). */
create function app.message_attachment_hidden(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.messages m
    where m.storage_path = p_name and m.hidden_at is not null
  )
$$;
revoke execute on function app.message_attachment_hidden(text) from public, anon;
grant execute on function app.message_attachment_hidden(text) to authenticated;

drop policy "message-attachments : lecture par les parties du chantier ou l'équipe"
  on storage.objects;
create policy "message-attachments : lecture par les parties du chantier ou l'équipe"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'message-attachments'
    and (
      (select app.is_staff())
      or ((select app.can_read_chantier_folder(name))
        and not (select app.message_attachment_hidden(name)))
    )
  );

-- « Télécharger mes données » (ADR 0039) lisait la table en entier : il passe par cette fonction,
-- qui rend les messages des chantiers du compte (mêmes droits que la politique de lecture), le
-- contenu d'un message masqué retiré.
create function public.my_chantier_messages()
returns table (
  id uuid,
  chantier_id uuid,
  author_id uuid,
  kind public.message_kind,
  body text,
  storage_path text,
  read_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.chantier_id, m.author_id, m.kind,
    case when m.hidden_at is null then m.body end,
    case when m.hidden_at is null then m.storage_path end,
    m.read_at, m.hidden_at, m.created_at
  from public.messages m
  join public.chantiers c on c.id = m.chantier_id
  where c.particulier_id = (select auth.uid())
     or (c.artisan_id = (select app.my_artisan_id()) and app.can_see_chantier(c.id, c.artisan_id))
  order by m.created_at, m.id
$$;
revoke execute on function public.my_chantier_messages() from public, anon;
grant execute on function public.my_chantier_messages() to authenticated;
