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
-- - lecture directe limitée aux colonnes sans contenu (le temps réel ne sert que de signal : les
--   écrans relisent par `chantier_messages`) ; toutes les fonctions de la messagerie sont en
--   security definer et ne sont pas concernées ;
-- - fichier d'un message masqué réservé à l'équipe MENAO.

revoke select on public.messages from authenticated;
grant select (id, chantier_id, author_id, kind, read_at, hidden_at, created_at)
  on public.messages to authenticated;

/** Pièce jointe d'un message masqué (lecture de `storage_path`, que l'utilisateur ne voit plus). */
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
