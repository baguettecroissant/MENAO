-- F-203 (lot 89d, ADR 0403) : « En route », le client est prévenu que l'artisan arrive.
alter type public.notification_type add value if not exists 'artisan_en_route';
