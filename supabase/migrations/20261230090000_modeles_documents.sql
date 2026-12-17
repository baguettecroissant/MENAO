-- Réglages de devis en trois blocs et modèles de document (lot 116, F-307, ADR 0499).
-- Modèle (Classique, Moderne, Compact) et couleur (six teintes) des devis, factures, acomptes et
-- avenants, réglés par l'entreprise (« Mon document »). L'habillage est figé avec l'émetteur dans
-- le document envoyé : les devis déjà envoyés gardent le leur. Par défaut : Classique bleu, le
-- document d'avant le lot.

alter table public.artisan_pricing_settings
  add column document_template text not null default 'classique'
    check (document_template in ('classique', 'moderne', 'compact')),
  add column document_color text not null default 'bleu'
    check (document_color in ('bleu', 'marine', 'sapin', 'terracotta', 'anthracite', 'bordeaux'));

comment on column public.artisan_pricing_settings.document_template is
  'Modèle des documents (lot 116) : classique (défaut), moderne ou compact.';
comment on column public.artisan_pricing_settings.document_color is
  'Couleur des documents (lot 116) : six teintes lisibles à l''impression, bleu par défaut.';

-- Habillage d'une entreprise, pour les documents : réglages, sinon Classique bleu.
create function app.document_style(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'template', coalesce((select s.document_template from public.artisan_pricing_settings s
      where s.artisan_id = p_artisan_id), 'classique'),
    'color', coalesce((select s.document_color from public.artisan_pricing_settings s
      where s.artisan_id = p_artisan_id), 'bleu'))
$$;
revoke execute on function app.document_style(uuid) from public, anon, authenticated;

-- L'habillage rejoint l'émetteur, à côté du logo : document du devis (aperçu, puis figé à l'envoi)
-- et émetteur figé des factures libres, avoirs et avenants.
do $do$
declare
  v_patch record;
  v_def text;
begin
  for v_patch in
    select * from (values
      ('app.quote_live_document(uuid)',
       $a$'logo_path', a.logo_path,$a$,
       $b$'logo_path', a.logo_path,
      -- Modèle et couleur du document (lot 116), figés avec l'émetteur à l'envoi.
      'doc_style', app.document_style(a.id),$b$,
       1),
      ('app.issuer_snapshot(uuid)',
       $a$'logo_path', a.logo_path,$a$,
       $b$'logo_path', a.logo_path,
    'doc_style', app.document_style(a.id),$b$,
       1)
    ) as t(signature, old_text, new_text, expected)
  loop
    v_def := pg_catalog.pg_get_functiondef(v_patch.signature::regprocedure);
    if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_patch.old_text, '')))
        / pg_catalog.length(v_patch.old_text) <> v_patch.expected then
      raise exception 'Fonction % : texte attendu introuvable (%)', v_patch.signature, v_patch.old_text;
    end if;
    execute pg_catalog.replace(v_def, v_patch.old_text, v_patch.new_text);
  end loop;
end;
$do$;
