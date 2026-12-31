-- La photo de profil : chacun met, change ou retire la sienne. Elle est dans le rangement
-- « images », dans son dossier (« numéro/profil/… »), et seuls les membres la voient.

begin;

alter table public.membres add column photo text;

create function public.choisir_photo(chemin text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_membre() then raise exception 'interdit' using errcode = '42501'; end if;
  -- Seulement une image de son propre dossier ; rien, pour ne plus avoir de photo.
  if chemin is not null and chemin !~ ('^' || public.mon_id()::text || '/profil/[0-9a-zA-Z-]+\.jpg$') then
    raise exception 'photo refusée' using errcode = '22023';
  end if;
  update public.membres set photo = chemin where id = public.mon_id();
end;
$$;
revoke execute on function public.choisir_photo(text) from public, anon;
grant execute on function public.choisir_photo(text) to authenticated;

-- Les pseudos de tout le monde, avec les photos. Toujours sans les adresses mail.
drop function public.les_pseudos();
create function public.les_pseudos() returns table (id uuid, pseudo text, photo text)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.pseudo, m.photo from public.membres m
  where m.pseudo is not null and public.est_membre();
$$;
revoke execute on function public.les_pseudos() from public, anon;
grant execute on function public.les_pseudos() to authenticated;

notify pgrst, 'reload schema';
commit;
