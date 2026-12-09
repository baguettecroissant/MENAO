-- Dépense saisie depuis une pièce lue par l'IA (F-269, ADR 0465, point 91 du test de A à Z) :
-- origine « lecture_ia », dans sa propre migration (une valeur d'enum ne sert pas dans la
-- transaction qui la crée).
alter type public.expense_origin add value 'lecture_ia';
