-- F-337 (ADR 0520) : contrat d'abonnement de l'artisan, lu et signé en ligne avant l'IBAN.
--
-- subscription_contract_templates : texte du contrat et de ses annexes, chargé hors du dépôt. Une
-- version par ligne, une seule en vigueur : la version définitive se charge sans déploiement.
-- subscription_contracts : contrat de chaque artisan. Conditions (formule, prix des deux années,
-- rythme, moyen de paiement) et identité de l'entreprise figées à la préparation ; texte exact de la
-- case d'engagement, date et version gardés comme preuve (contrat, articles 3.4 et 26).
--
-- Droits : le patron lit ses contrats, l'administration les lit tous. Écritures par les Edge
-- Functions seulement (subscription-contract, signature-webhook, clé de service).

create table public.subscription_contract_templates (
  version text primary key check (version ~ '^[0-9a-zA-Z._-]{1,40}$'),
  titre text not null check (char_length(titre) between 1 and 200),
  corps jsonb not null check (coalesce(jsonb_typeof(corps -> 'blocks') = 'array', false)),
  -- Texte en attente de sa version définitive.
  provisoire boolean not null default true,
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index subscription_contract_templates_active_idx
  on public.subscription_contract_templates (active) where active;

alter table public.subscription_contract_templates enable row level security;
revoke all on table public.subscription_contract_templates from anon, authenticated;
grant select on table public.subscription_contract_templates to authenticated;
create policy "modèles de contrat : lecture par le patron et l'administration"
  on public.subscription_contract_templates for select to authenticated
  using ((select app.my_owned_artisan_id()) is not null or (select app.is_admin()));

create table public.subscription_contracts (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  template_version text not null references public.subscription_contract_templates (version),
  plan_code text not null references public.plans (code),
  -- Conditions particulières et entreprise signataire (packages/documents/subscription-contract).
  conditions jsonb not null check (jsonb_typeof(conditions) = 'object'),
  entreprise jsonb not null check (jsonb_typeof(entreprise) = 'object'),
  code_promo text check (char_length(code_promo) between 1 and 60),
  status text not null default 'brouillon'
    check (status in ('brouillon', 'en_attente', 'signe', 'remplace')),
  -- Case d'engagement cochée avant de signer : texte exact et date.
  engagement_texte text check (char_length(engagement_texte) between 1 and 1000),
  engagement_le timestamptz,
  external_submission_id text,
  external_submitter_id text unique,
  signing_url text,
  signed_at timestamptz,
  signed_pdf_path text,
  proof_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contrat_engagement_avant_signature
    check (status not in ('en_attente', 'signe') or engagement_le is not null),
  constraint contrat_signe_complet
    check (status <> 'signe' or (signed_at is not null and signed_pdf_path is not null))
);
-- Un seul contrat à signer à la fois.
create unique index subscription_contracts_ouvert_idx
  on public.subscription_contracts (artisan_id) where status in ('brouillon', 'en_attente');
create index subscription_contracts_artisan_idx
  on public.subscription_contracts (artisan_id, created_at desc);
create index subscription_contracts_user_idx on public.subscription_contracts (user_id);
create index subscription_contracts_plan_idx on public.subscription_contracts (plan_code);
create index subscription_contracts_template_idx
  on public.subscription_contracts (template_version);
create trigger subscription_contracts_set_updated_at
  before update on public.subscription_contracts
  for each row execute function app.set_updated_at();

alter table public.subscription_contracts enable row level security;
revoke all on table public.subscription_contracts from anon, authenticated;
grant select on table public.subscription_contracts to authenticated;
create policy "contrats d'abonnement : lecture par le patron et l'administration"
  on public.subscription_contracts for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) or (select app.is_admin()));

-- Contrat signé et fichier de preuve : <artisan>/<contrat>/… ; dépôt par la clé de service.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('subscription-contracts', 'subscription-contracts', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;
create policy "subscription-contracts : lecture par le patron et l'administration"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'subscription-contracts'
    and (
      (storage.foldername(name))[1] = (select app.my_owned_artisan_id())::text
      or (select app.is_admin())
    )
  );

-- Signature reçue du prestataire (signature-webhook) : une seule fois. L'ancien contrat signé, s'il
-- y en a un, est remplacé.
create function public.record_subscription_contract_signature(
  p_contract_id uuid,
  p_signed_at timestamptz,
  p_signed_pdf_path text,
  p_proof_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.subscription_contracts;
begin
  select * into c from public.subscription_contracts where id = p_contract_id for update;
  if not found then
    raise exception 'Contrat introuvable' using errcode = '22023';
  end if;
  if c.status = 'signe' then
    return 'deja_signe';
  end if;
  if c.status <> 'en_attente' then
    return 'remplace';
  end if;
  update public.subscription_contracts set status = 'remplace'
  where artisan_id = c.artisan_id and status = 'signe';
  update public.subscription_contracts
  set status = 'signe', signed_at = p_signed_at, signed_pdf_path = p_signed_pdf_path,
    proof_path = p_proof_path, signing_url = null
  where id = c.id;
  return 'signe';
end;
$$;
revoke execute on function public.record_subscription_contract_signature(uuid, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.record_subscription_contract_signature(uuid, timestamptz, text, text)
  to service_role;
