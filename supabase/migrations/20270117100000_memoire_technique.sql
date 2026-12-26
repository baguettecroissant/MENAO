-- Mémoire technique d'un appel d'offres (F-401, ADR 0570) : ce que l'entreprise dit d'elle-même
-- (équipe, matériel, chantiers de référence), gardé d'un dossier à l'autre. Le document Word se
-- fabrique dans le navigateur ; rien d'autre n'est enregistré.
create table public.artisan_memo_settings (
  artisan_id uuid primary key references public.artisans (id) on delete cascade,
  workers smallint not null default 1 check (workers between 1 and 50),
  team text not null default '' check (char_length(team) <= 2000),
  equipment text[] not null default '{}'
    check (cardinality(equipment) <= 40 and char_length(array_to_string(equipment, '')) <= 4000),
  site_references text not null default '' check (char_length(site_references) <= 3000),
  updated_at timestamptz not null default now()
);
comment on table public.artisan_memo_settings is
  'Mémoire technique (F-401) : équipe, matériel et références repris d''un appel d''offres à l''autre.';

create trigger artisan_memo_settings_set_updated_at before update on public.artisan_memo_settings
  for each row execute function app.set_updated_at();

alter table public.artisan_memo_settings enable row level security;
revoke all on public.artisan_memo_settings from anon, authenticated;
grant select, insert, update on public.artisan_memo_settings to authenticated;

-- Patron et chefs d'équipe, comme les réglages de chiffrage.
create policy "artisan_memo_settings : l'entreprise seule"
  on public.artisan_memo_settings for all to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()))
  with check (artisan_id = (select app.my_manager_artisan_id()));
