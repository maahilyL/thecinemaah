-- 021 : dans la messagerie, les membres voient eux aussi si leurs messages ont été lus (décidé par M).
-- Appliqué au projet Supabase le 24 décembre 2026.

-- Les publications privées que l'administratrice a lues. L'appli n'y touche pas directement.
create table public.publications_lues (
  publication_id bigint primary key references public.publications (id) on delete cascade
);
alter table public.publications_lues enable row level security;
revoke all on public.publications_lues from anon, authenticated;

-- La publication privée est à l'écran, avec ses commentaires jusqu'à celui-ci.
create or replace function public.lire_commentaires(publication bigint, jusqua bigint) returns void
language sql security definer set search_path = ''
as $$
  insert into public.commentaires_lus
  select c.id from public.commentaires c join public.publications p on p.id = c.publication_id
  where p.id = publication and p.prive and c.id <= jusqua and c.auteur is distinct from public.mon_id()
    and (p.auteur = public.mon_id() or public.est_administratrice())
  on conflict do nothing;
  insert into public.publications_lues
  select p.id from public.publications p
  where p.id = publication and p.prive and public.est_administratrice()
  on conflict do nothing;
$$;

-- La conversation est à l'écran, jusqu'à ce message, ce commentaire et cette publication.
drop function public.lire_messages(uuid, bigint, bigint);
create function public.lire_messages(avec uuid, jusqua bigint, commentaire bigint default 0,
  publication bigint default 0) returns void
language sql security definer set search_path = ''
as $$
  update public.messages x set lu = true
  where x.membre = avec and x.id <= jusqua and not x.lu and x.auteur is distinct from public.mon_id()
    and (x.membre = public.mon_id() or public.est_administratrice());
  insert into public.commentaires_lus
  select c.id from public.commentaires c join public.publications p on p.id = c.publication_id
  where p.prive and p.auteur = avec and c.id <= commentaire and c.auteur is distinct from public.mon_id()
    and (avec = public.mon_id() or public.est_administratrice())
  on conflict do nothing;
  insert into public.publications_lues
  select p.id from public.publications p
  where p.prive and p.auteur = avec and p.id <= publication and public.est_administratrice()
  on conflict do nothing;
$$;

-- Ce que l'autre a lu de la personne connectée, dans cette conversation.
create or replace function public.lus_par(avec uuid) returns table (sorte text, id bigint)
language sql stable security definer set search_path = ''
as $$
  select 'message', m.id from public.messages m
  where m.membre = avec and m.auteur = public.mon_id() and m.lu
    and (avec = public.mon_id() or public.est_administratrice())
  union all
  select 'commentaire', c.id from public.commentaires_lus l
  join public.commentaires c on c.id = l.commentaire_id
  join public.publications p on p.id = c.publication_id
  where p.auteur = avec and c.auteur = public.mon_id()
    and (avec = public.mon_id() or public.est_administratrice())
  union all
  select 'publication', p.id from public.publications_lues l
  join public.publications p on p.id = l.publication_id
  where p.auteur = avec and avec = public.mon_id();
$$;

revoke execute on function public.lire_messages(uuid, bigint, bigint, bigint) from public, anon;
grant execute on function public.lire_messages(uuid, bigint, bigint, bigint) to authenticated;
