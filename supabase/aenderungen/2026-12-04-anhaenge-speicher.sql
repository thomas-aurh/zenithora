-- Änderung am laufenden Projekt, am 04.12.2026 um 16:06 UTC über die Management-API angewendet (Migration
-- anhaenge_speicher), laut Thomas aus seiner Cloud-Session; hier nachgetragen, Wortlaut aus
-- supabase_migrations.schema_migrations. schema.sql hat sie schon. Nicht erneut ausführen: create policy ist nicht
-- mehrfach ausführbar. Code in der App dazu gibt es noch nicht.
-- Anhänge an Buchungen (Tickets, Bestätigungen): privater Speicher, Pfad <familie_id>/<reise_id>/<buchung_id>/<datei>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anhaenge', 'anhaenge', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy anhaenge_lesen on storage.objects for select to authenticated
  using (bucket_id = 'anhaenge' and (storage.foldername(name))[1] = public.meine_familie()::text);
create policy anhaenge_hochladen on storage.objects for insert to authenticated
  with check (bucket_id = 'anhaenge' and (storage.foldername(name))[1] = public.meine_familie()::text);
create policy anhaenge_loeschen on storage.objects for delete to authenticated
  using (bucket_id = 'anhaenge' and (storage.foldername(name))[1] = public.meine_familie()::text);
