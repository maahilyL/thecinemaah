-- 045 : les sondages.
-- Appliqué au projet Supabase le 31 décembre 2026.

begin;

-- Un sondage est un post sans œuvre, avec des réponses à choisir (« choix »). La question est son texte.
-- Seule l'administratrice en lance.
create function public.choix_valides(choix text[]) returns boolean
language sql immutable set search_path = ''
as $$
  select cardinality(choix) between 2 and 10
    and not exists (select 1 from unnest(choix) c where c is null or btrim(c) = '' or char_length(c) > 200)
    and (select count(distinct btrim(c)) from unnest(choix) c) = cardinality(choix);
$$;

alter table public.publications
  add column choix text[],
  add column sondage_ferme_le timestamptz, -- on ne vote plus, les résultats restent
  add constraint publications_sondage check (
    choix is null or (public.choix_valides(choix) and oeuvre_id is null and blocs is null and not prive and btrim(texte) <> '')
  );
grant insert (choix), select (choix, sondage_ferme_le) on public.publications to authenticated;

create policy "sondages : l'administratrice seulement"
  on public.publications as restrictive for insert to authenticated
  with check (choix is null or (select public.est_administratrice()));

-- Un vote par personne. Personne ne lit cette table directement : elle dit qui a voté quoi.
create table public.votes (
  publication_id bigint not null references public.publications (id) on delete cascade,
  membre         uuid not null references public.membres (id) on delete cascade,
  choix          integer not null, -- la première réponse est 1
  vote_le        timestamptz not null default now(),
  primary key (publication_id, membre)
);
create index on public.votes (membre);
alter table public.votes enable row level security;
revoke all on public.votes from public, anon, authenticated;

-- « nombres » : les votes de chaque réponse. Rien tant qu'on n'a pas voté, sauf si le sondage est fermé.
-- « votants » : qui a voté quoi, pour l'administratrice seulement. Les autres n'ont que les nombres.
create function public.resultats_sondages(lesquels bigint[])
returns table (publication_id bigint, ferme boolean, mien integer, nombres integer[], votants jsonb)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.sondage_ferme_le is not null, v.choix,
    case when v.choix is not null or p.sondage_ferme_le is not null or public.est_administratrice() then
      array(select (select count(*)::integer from public.votes x where x.publication_id = p.id and x.choix = n)
        from generate_series(1, cardinality(p.choix)) n order by n) end,
    case when public.est_administratrice() then
      coalesce((select jsonb_agg(jsonb_build_object('choix', x.choix, 'pseudo', m.pseudo) order by x.vote_le)
        from public.votes x join public.membres m on m.id = x.membre where x.publication_id = p.id), '[]') end
  from public.publications p
  left join public.votes v on v.publication_id = p.id and v.membre = public.mon_id()
  where p.id = any (lesquels[1:200]) and p.choix is not null and public.est_membre()
    and (not p.masque or public.est_administratrice());
$$;

-- Voter, ou changer d'avis. Il faut un pseudo : l'administratrice voit qui a voté.
create function public.voter(sondage bigint, lequel integer)
returns table (publication_id bigint, ferme boolean, mien integer, nombres integer[], votants jsonb)
language plpgsql security definer set search_path = ''
as $$
declare
  p public.publications;
begin
  if not exists (select 1 from public.membres m where m.id = public.mon_id() and m.pseudo is not null) then
    raise exception 'interdit' using errcode = '42501';
  end if;
  -- « for share » : elle ne peut pas le fermer pendant ce vote.
  select * into p from public.publications x where x.id = voter.sondage and x.choix is not null for share;
  if not found or (p.masque and not public.est_administratrice()) then
    raise exception 'introuvable' using errcode = 'P0002';
  end if;
  if lequel is null or lequel not between 1 and cardinality(p.choix) then
    raise exception 'reponse_inconnue' using errcode = '22023';
  end if;
  -- Fermé entre-temps : rien ne change, et la réponse le dit.
  if p.sondage_ferme_le is null then
    insert into public.votes as v (publication_id, membre, choix) values (p.id, public.mon_id(), lequel)
    on conflict on constraint votes_pkey do update set choix = excluded.choix, vote_le = now()
      where v.choix <> excluded.choix;
  end if;
  return query select * from public.resultats_sondages(array[p.id]);
end;
$$;

create function public.fermer_sondage(sondage bigint, fermer boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.publications set sondage_ferme_le = case when fermer then coalesce(sondage_ferme_le, now()) end
  where id = sondage and choix is not null;
  if not found then raise exception 'introuvable' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.resultats_sondages(bigint[]), public.voter(bigint, integer), public.fermer_sondage(bigint, boolean) from public, anon;
grant execute on function public.resultats_sondages(bigint[]), public.voter(bigint, integer), public.fermer_sondage(bigint, boolean) to authenticated;

-- La cloche, avec les sondages.
CREATE OR REPLACE FUNCTION public.mes_notifications()
 RETURNS TABLE(quoi text, publication_id bigint, serie_fr text, serie_en text, saison integer, numero integer, titre text, quand timestamp with time zone, neuf boolean, geste text, qui text, conversation uuid, adresse text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with moi as (
    select * from public.membres where id = public.mon_id()
  ), ecrits as (
    select p.id, p.auteur, p.creee_le as quand, false as commentaire, p.masque, p.mentions,
      -- Pour les autres, un post validé date du moment où elle l'a validé.
      greatest(p.creee_le, p.validee_le) as visible_le from public.publications p
    union all
    select c.publication_id, c.auteur, c.cree_le, true, c.masque, c.mentions, c.cree_le from public.commentaires c
  ), retenus as (
    -- un membre : on l'a mentionné, on a commenté son post, l'administratrice lui a répondu en privé,
    -- ou elle a écrit sur une fiche ou publié dans la Waatchlist.
    select p.id,
      case when p.prive then 'reponse' when moi.id = any (x.mentions) then 'mention' when p.auteur = moi.id then 'commentaire_mien' end as geste,
      case when p.auteur = moi.id or moi.id = any (x.mentions) then a.pseudo end as qui, x.visible_le as quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur
    join public.publications p on p.id = x.id
    where moi.role = 'membre' and (p.prive or not p.en_attente) and case
      when p.prive then p.auteur = moi.id and x.commentaire and a.role = 'administratrice'
      when p.masque or x.masque then false
      when public.est_masque(p.oeuvre_id, p.episode_id) then false
      when p.auteur = moi.id or moi.id = any (x.mentions) then true
      else a.role = 'administratrice' and x.quand > moi.ajoute_le and not (p.blocs is not null and x.commentaire) end
    union all
    -- l'administratrice : un membre a publié ou commenté
    select p.id,
      case when p.en_attente then 'a_valider'
        when p.prive then 'prive'
        when moi.id = any (x.mentions) then 'mention'
        when not x.commentaire and p.recommandation then 'recommandation'
        when not x.commentaire then 'publication'
        when p.auteur = moi.id then 'commentaire_mien' else 'commentaire' end,
      a.pseudo, case when p.en_attente then greatest(x.quand, p.modifiee_le) else x.quand end
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur
    join public.publications p on p.id = x.id
    where moi.role = 'administratrice' and not (p.en_attente and x.commentaire)
  )
  select * from (
  select case when p.blocs is not null then 'watchlist' when p.choix is not null then 'sondage' when p.oeuvre_id is null then 'chitchat' when o.categorie = 'series' then 'serie' else 'fiche' end,
    p.id, o.titre_fr, o.titre_en, e.saison, e.numero, p.titre,
    max(r.quand), max(r.quand) > moi.notifications_vues_le, r.geste, r.qui, null::uuid, null::text
  from moi
  cross join retenus r
  join public.publications p on p.id = r.id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  group by p.id, o.id, e.id, moi.notifications_vues_le, r.geste, r.qui
  union all
  -- la messagerie : une ligne par conversation. Un message déjà lu n'est plus du nouveau.
  select 'message', null, null, null, null, null, null, max(m.cree_le),
    bool_or(m.cree_le > moi.notifications_vues_le and not m.lu), 'prive', a.pseudo, m.membre, null
  from moi
  join public.messages m on moi.role = 'administratrice' or m.membre = moi.id
  join public.membres a on a.id = m.auteur
  where m.auteur <> moi.id
  group by m.membre, a.id, a.pseudo
  union all
  -- son avant-propos
  select 'avant_propos', null, o.titre_fr, o.titre_en, null, null, null, o.avant_propos_le,
    o.avant_propos_le > moi.notifications_vues_le, null, null, null, o.adresse
  from moi
  join public.oeuvres o on o.etat = 'validee' and o.avant_propos is not null
  where moi.role = 'membre' and o.avant_propos_le > moi.ajoute_le
  union all
  -- une news ou une alerte
  select 'annonce', null, o.titre_fr, o.titre_en, null, null,
    case when char_length(o.annonce) > 200 then left(o.annonce, 199) || '…' else o.annonce end, o.annonce_le,
    o.annonce_le > moi.notifications_vues_le, null, null, null, o.adresse
  from moi
  join public.oeuvres o on o.etat = 'validee' and o.annonce is not null
  where moi.role = 'membre' and o.annonce_le > moi.ajoute_le
  ) tout (quoi, publication_id, serie_fr, serie_en, saison, numero, titre, quand, neuf, geste, qui, conversation, adresse)
  order by tout.quand desc
  limit 30;
$function$;

-- La messagerie dit si le post est un sondage.
drop function public.conversation(uuid, integer);
CREATE FUNCTION public.conversation(avec uuid, nombre integer)
 RETURNS TABLE(sorte text, id bigint, auteur uuid, texte text, images text[], quand timestamp with time zone, publication_id bigint, publication_auteur uuid, publication_titre text, serie_fr text, serie_en text, saison integer, numero integer, modifie boolean, lu boolean, chit_chat boolean, sondage boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with tout as (
    select 'message' as sorte, m.id, m.auteur, m.texte, m.images, m.cree_le as quand, m.publication_id,
      m.modifie_le is not null as modifie
    from public.messages m where m.membre = avec
    union all
    select 'publication', p.id, p.auteur, p.texte, p.images, p.creee_le, p.id, p.modifiee_le is not null
    from public.publications p where p.prive and p.auteur = avec
    union all
    select 'commentaire', c.id, c.auteur, c.texte, '{}', c.cree_le, c.publication_id, c.modifie_le is not null
    from public.commentaires c join public.publications p on p.id = c.publication_id
    where p.prive and p.auteur = avec
  ), derniers as (
    select * from tout order by tout.quand desc, tout.id desc limit least(nombre, 1000)
  )
  select d.sorte, d.id, d.auteur, d.texte, d.images, d.quand, p.id, p.auteur, p.titre,
    o.titre_fr, o.titre_en, e.saison, e.numero, d.modifie, l.id is not null,
    p.id is not null and p.oeuvre_id is null and p.blocs is null and p.choix is null,
    p.id is not null and p.choix is not null
  from derniers d
  left join public.publications p on p.id = d.publication_id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  left join public.lus_par(avec) l on l.sorte = d.sorte and l.id = d.id
  order by d.quand, d.id;
$function$;
revoke execute on function public.conversation(uuid, integer) from public, anon;
grant execute on function public.conversation(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
