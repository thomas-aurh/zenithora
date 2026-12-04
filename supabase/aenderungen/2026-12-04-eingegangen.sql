-- Änderung am laufenden Projekt (schema.sql hat sie schon): Spalte eingegangen = Zeit des Servers beim Schreiben.
-- Die App lädt danach nach statt nach geaendert (Gerätezeit). Vor dem Merge der App-Änderung anwenden; die alte
-- App läuft damit unverändert weiter. Mehrfach ausführbar.
alter table public.dokumente add column if not exists eingegangen timestamptz not null default now();
create index if not exists dokumente_eingang on public.dokumente (familie_id, eingegangen);

create or replace function public.dok_schreiben(p_pfad text, p_id text, p_daten jsonb, p_art text, p_zeit timestamptz)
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

revoke all on function public.dok_schreiben(text, text, jsonb, text, timestamptz) from public, anon;
grant execute on function public.dok_schreiben(text, text, jsonb, text, timestamptz) to authenticated;
