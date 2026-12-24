-- Zenithora: Schema in Supabase. Öffentlich, ohne Daten. Anwenden als Migration auf ein leeres Projekt.
-- Dokumente entsprechen den Pfaden der App (stimmen, reisen, reisen/<id>/listen, profil, einfaelle, vorschlaege);
-- Inhalte (Ideen, Grund-Profil, Vorlagen, Klima, eigene Ferienangaben) schreibt nur das Einspeisen (SQL am PC).

create table public.familien (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Familie'
);

create table public.mitglieder (
  familie_id uuid not null references public.familien(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  rolle text not null default 'eltern',
  primary key (familie_id, user_id)
);

create table public.dokumente (
  familie_id uuid not null references public.familien(id) on delete cascade,
  pfad text not null,
  id text not null,
  daten jsonb not null default '{}'::jsonb,
  geaendert timestamptz not null default now(),
  geaendert_von uuid,
  geloescht boolean not null default false,
  -- Zeit des Servers, zu der die Zeile zuletzt geschrieben wurde. Die App lädt nach dieser Zeit nach, nicht nach
  -- geaendert: eine offline gemachte Änderung kommt später an, als ihr geaendert sagt.
  eingegangen timestamptz not null default now(),
  primary key (familie_id, pfad, id)
);
create index dokumente_seit on public.dokumente (familie_id, geaendert);
create index dokumente_eingang on public.dokumente (familie_id, eingegangen);

create table public.inhalte (
  familie_id uuid not null references public.familien(id) on delete cascade,
  schluessel text not null,
  daten jsonb not null,
  stand timestamptz not null default now(),
  primary key (familie_id, schluessel)
);

-- Familie des angemeldeten Nutzers (eine je Nutzer; mehrere Familien sind nicht vorgesehen)
create function public.meine_familie() returns uuid
language sql stable security definer set search_path = public as $$
  select familie_id from public.mitglieder where user_id = auth.uid() limit 1
$$;

-- Tiefes Zusammenführen zweier Objekte wie mische() in der App: Objekte werden verschmolzen, alles andere ersetzt
create function public.jsonb_tief(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then (
      select coalesce(jsonb_object_agg(k, case
        when a ? k and b ? k then public.jsonb_tief(a -> k, b -> k)
        when b ? k then b -> k
        else a -> k end), '{}'::jsonb)
      from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) as schluessel
    )
    else b end
$$;

-- Eine Änderung aus der App. p_art: setzen | aendern | loeschen. p_zeit = Zeitpunkt der Änderung auf dem Gerät.
-- Eine Änderung, die älter ist als die gespeicherte Fassung, wird verworfen. aendern führt tief zusammen, so dass
-- zwei Geräte verschiedene Punkte derselben Liste ändern können, ohne sich zu überschreiben.
create function public.dok_schreiben(p_pfad text, p_id text, p_daten jsonb, p_art text, p_zeit timestamptz)
returns public.dokumente
language plpgsql security definer set search_path = public as $$
declare
  fam uuid := public.meine_familie();
  alt public.dokumente;
  neu public.dokumente;
begin
  if fam is null then raise exception 'kein Mitglied einer Familie' using errcode = '42501'; end if;
  if p_art not in ('setzen', 'aendern', 'loeschen') then raise exception 'unbekannte Art %', p_art; end if;
  select * into alt from public.dokumente where familie_id = fam and pfad = p_pfad and id = p_id for update;
  if found and alt.geaendert > p_zeit then
    return alt; -- neuere Fassung liegt schon da
  end if;
  insert into public.dokumente as d (familie_id, pfad, id, daten, geaendert, geaendert_von, geloescht, eingegangen)
  values (fam, p_pfad, p_id,
          case when p_art = 'loeschen' then '{}'::jsonb else coalesce(p_daten, '{}'::jsonb) end,
          p_zeit, auth.uid(), p_art = 'loeschen', now())
  on conflict (familie_id, pfad, id) do update set
    daten = case
      when p_art = 'loeschen' then '{}'::jsonb
      when p_art = 'aendern' and not d.geloescht then public.jsonb_tief(d.daten, coalesce(p_daten, '{}'::jsonb))
      else coalesce(p_daten, '{}'::jsonb) end,
    geaendert = p_zeit,
    geaendert_von = auth.uid(),
    geloescht = p_art = 'loeschen',
    eingegangen = now()
  returning * into neu;
  return neu;
end $$;

alter table public.familien enable row level security;
alter table public.mitglieder enable row level security;
alter table public.dokumente enable row level security;
alter table public.inhalte enable row level security;

create policy familie_lesen on public.familien for select to authenticated using (id = public.meine_familie());
create policy mitglieder_lesen on public.mitglieder for select to authenticated using (familie_id = public.meine_familie());
create policy dokumente_lesen on public.dokumente for select to authenticated using (familie_id = public.meine_familie());
create policy inhalte_lesen on public.inhalte for select to authenticated using (familie_id = public.meine_familie());
-- Schreiben in dokumente nur über dok_schreiben (security definer); inhalte nur per SQL am PC (Rolle postgres)

revoke all on function public.dok_schreiben(text, text, jsonb, text, timestamptz) from public, anon;
grant execute on function public.dok_schreiben(text, text, jsonb, text, timestamptz) to authenticated;
revoke all on function public.meine_familie() from public, anon;
grant execute on function public.meine_familie() to authenticated;

-- Live-Änderungen für die App
alter publication supabase_realtime add table public.dokumente;

-- Wach-Abruf (GitHub-Workflow .github/workflows/wach.yml) ohne Anmeldung: liefert nur das Datum, keine Daten
create function public.lebenszeichen() returns timestamptz language sql stable set search_path = public as $$ select now() $$;
grant execute on function public.lebenszeichen() to anon;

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
