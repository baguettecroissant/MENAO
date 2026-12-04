-- Base sans prix barré (F-233, ADR 0431, correction de l'utilisateur du 04/12/2026) : 190 € n'a
-- jamais été le prix de référence de Base, qui est 150 €. Rien n'est barré sur Base ; Premium
-- (500 €) et Ultimate (1 500 €) gardent leur prix de référence.
update public.plans set prix_reference_ht_centimes = null where code = 'base';
