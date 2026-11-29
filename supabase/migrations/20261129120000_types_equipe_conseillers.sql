-- F-199 (lot 88, ADR 0399) : notifications des conseillers pour un contact chaud de leur secteur et
-- pour une annonce MENAO importante.
alter type public.notification_type add value if not exists 'conseiller_contact';
alter type public.notification_type add value if not exists 'conseiller_annonce';
