-- 009 : le fil suit aussi les commentaires, et les brouillons sont gardés dans le compte.
-- Appliqué au projet Supabase le 23 décembre 2026.

-- activite_le : la date de la publication, ou de son dernier commentaire.
alter table public.publications add column activite_le timestamptz not null default now();
update public.publications p set activite_le = greatest(p.creee_le,
  (select max(c.cree_le) from public.commentaires c where c.publication_id = p.id));
create index on public.publications (activite_le desc, id desc);

create function public.noter_activite() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  cible bigint := case when tg_op = 'DELETE' then old.publication_id else new.publication_id end;
begin
  update public.publications p set activite_le = greatest(p.creee_le,
    (select max(c.cree_le) from public.commentaires c where c.publication_id = cible))
  where p.id = cible;
  return null;
end;
$$;
revoke execute on function public.noter_activite() from public, anon, authenticated;
create trigger commentaire_ajoute_ou_retire after insert or delete on public.commentaires
  for each row execute function public.noter_activite();

-- Le texte en train d'être écrit. « cle » dit où : oeuvre/the-bear/saison-1/episode-3, publication/12.
-- Un brouillon n'est lisible que par la personne qui l'écrit.
create table public.brouillons (
  membre  uuid not null default public.mon_id() references public.membres (id) on delete cascade,
  cle     text not null check (char_length(cle) between 1 and 200),
  texte   text not null check (char_length(texte) <= 5000),
  primary key (membre, cle)
);
alter table public.brouillons enable row level security;
revoke all on public.brouillons from anon, authenticated;
grant select, delete, insert (cle, texte), update (cle, texte) on public.brouillons to authenticated;

create policy "brouillons : chacun les siens"
  on public.brouillons for all to authenticated
  using (membre = (select public.mon_id()))
  with check (membre = (select public.mon_id()));
