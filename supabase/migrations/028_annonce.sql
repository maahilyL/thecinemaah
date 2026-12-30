-- 028 : une news ou une alerte de l'administratrice sur chaque fiche, à part de l'avant-propos.
-- Facultative, une à la fois : la suivante remplace la précédente. Tous ceux qui voient la fiche la lisent.
-- Appliqué au projet Supabase le 30 décembre 2026.

alter table public.oeuvres
  add column annonce text check (btrim(annonce) <> '' and char_length(annonce) <= 1000);

-- Un texte vide l'enlève.
create function public.annoncer(fiche bigint, le_texte text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.oeuvres set annonce = nullif(btrim(le_texte, E' \n\r\t'), '') where id = fiche;
  if not found then raise exception 'fiche introuvable' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.annoncer(bigint, text) from public, anon;
grant execute on function public.annoncer(bigint, text) to authenticated;
