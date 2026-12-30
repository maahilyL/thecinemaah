-- 023 : l'avant-propos de l'administratrice sur chaque œuvre, et la mise en page des fiches.
-- Appliqué au projet Supabase le 30 décembre 2026.

-- « texte » : son avant-propos en avant. « affiche » : l'affiche en grand.
-- Rien de choisi pour une fiche : elle suit la mise en page de départ (table reglages).
alter table public.oeuvres
  add column avant_propos    text check (btrim(avant_propos) <> '' and char_length(avant_propos) <= 5000),
  add column avant_propos_de uuid,
  add column mise_en_page    text check (mise_en_page in ('texte', 'affiche'));

-- Une seule ligne, pour toute l'appli.
create table public.reglages (
  seul          boolean primary key default true check (seul),
  mise_en_page  text not null default 'texte' check (mise_en_page in ('texte', 'affiche'))
);
insert into public.reglages default values;

alter table public.reglages enable row level security;
revoke all on public.reglages from anon, authenticated;
grant select on public.reglages to authenticated;
create policy "membres : lire les réglages"
  on public.reglages for select to authenticated using ((select public.est_membre()));

-- Un texte vide enlève l'avant-propos. Sans mise en page donnée, celle de la fiche ne change pas.
create function public.composer_fiche(fiche bigint, le_texte text, la_mise_en_page text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.oeuvres set
    avant_propos = nullif(btrim(le_texte, E' \n\r\t'), ''),
    avant_propos_de = case when btrim(le_texte, E' \n\r\t') <> '' then public.mon_id() end,
    mise_en_page = coalesce(la_mise_en_page, mise_en_page)
  where id = fiche;
  if not found then raise exception 'fiche introuvable' using errcode = 'P0002'; end if;
end;
$$;

create function public.regler_mise_en_page(laquelle text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.reglages set mise_en_page = laquelle where seul;
end;
$$;

revoke execute on function public.composer_fiche(bigint, text, text), public.regler_mise_en_page(text) from public, anon;
grant execute on function public.composer_fiche(bigint, text, text), public.regler_mise_en_page(text) to authenticated;
