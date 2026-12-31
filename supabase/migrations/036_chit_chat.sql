-- 036 : les Chit chat, des posts qui ne parlent d'aucune œuvre.
-- Appliqué au projet Supabase le 30 décembre 2026.

-- Un Chit chat est une publication sans œuvre et sans blocs (avec des blocs, c'est la Waatchlist).
-- Celui d'un membre attend que l'administratrice le valide : d'ici là, lui et elle seuls le voient.
-- Refusé, il est supprimé. Les commentaires, une fois validé, sont libres.
alter table public.publications
  add column validee_le timestamptz, -- quand l'administratrice l'a validé, s'il a attendu
  drop constraint publications_forme,
  add constraint publications_forme check (
    case when blocs is null
      then titre is null and (oeuvre_id is not null or episode_id is null)
        and (btrim(texte) <> '' or cardinality(images) > 0)
      else oeuvre_id is null and episode_id is null
        and texte = '' and cardinality(images) = 0
        and public.blocs_valides(blocs)
    end
  );
create index on public.publications (id) where en_attente and oeuvre_id is null;

-- Dans la Waatchlist, seule l'administratrice publie. Un Chit chat, tous les membres.
drop policy "membres : publier" on public.publications;
create policy "membres : publier"
  on public.publications for insert to authenticated
  with check (
    auteur = (select public.mon_id())
    and exists (select 1 from public.membres m where m.id = auteur and m.pseudo is not null)
    and case when blocs is not null then (select public.est_administratrice())
      when oeuvre_id is null then true
      else exists (select 1 from public.oeuvres o where o.id = oeuvre_id) end
    and not exists (
      select 1 from unnest(images) i
      where i not like (select public.mon_id())::text || '/%'
    )
  );

-- Ce qui attend : sur une fiche en attente, ou un Chit chat d'un membre. « Seulement Maah » n'attend
-- rien : elle seule le lit.
create or replace function public.noter_attente() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.prive := new.prive and not public.est_administratrice();
  new.en_attente := exists (select 1 from public.oeuvres where id = new.oeuvre_id and etat = 'en_attente')
    or (new.oeuvre_id is null and new.blocs is null and not new.prive and not public.est_administratrice());
  return new;
end;
$$;

-- Un Chit chat modifié par un membre repasse par elle : elle n'a pas lu le nouveau texte.
create function public.revalider_chit_chat() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.texte is distinct from old.texte and new.oeuvre_id is null and new.blocs is null
    and not new.prive and not public.est_administratrice() then new.en_attente := true; end if;
  return new;
end;
$$;
revoke execute on function public.revalider_chit_chat() from public, anon, authenticated;
create trigger chit_chat_modifie before update of texte on public.publications
  for each row execute function public.revalider_chit_chat();

-- « le_texte » : celui qu'elle a lu. S'il a changé entre-temps, on ne valide pas.
create function public.valider_chit_chat(lequel bigint, le_texte text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  -- La première fois, il arrive en haut du fil.
  update public.publications
    set en_attente = false, validee_le = coalesce(validee_le, now()),
      activite_le = case when validee_le is null then now() else activite_le end
  where id = lequel and en_attente and oeuvre_id is null and blocs is null and texte = le_texte;
  if not found then raise exception 'introuvable' using errcode = 'P0002'; end if;
end;
$$;
revoke execute on function public.valider_chit_chat(bigint, text) from public, anon;
grant execute on function public.valider_chit_chat(bigint, text) to authenticated;

-- Ouvrir une fiche : ses posts datent aussi de ce moment-là, pour ceux qui y sont mentionnés.
CREATE OR REPLACE FUNCTION public.ouvrir_fiche(fiche bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.oeuvres set etat = 'validee', creee_le = now() where id = fiche and etat = 'en_attente';
  if not found then return; end if; -- déjà ouverte
  -- Ce qui attendait arrive maintenant, en haut du fil.
  update public.publications set en_attente = false, activite_le = now(), validee_le = now() where oeuvre_id = fiche;
  delete from public.propositions where oeuvre_id = fiche;
end;
$function$;

-- La cloche, avec les Chit chat.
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
  select case when p.blocs is not null then 'watchlist' when p.oeuvre_id is null then 'chitchat' when o.categorie = 'series' then 'serie' else 'fiche' end,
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

-- La messagerie dit si le post est un Chit chat.
drop function public.conversation(uuid, integer);
CREATE FUNCTION public.conversation(avec uuid, nombre integer)
 RETURNS TABLE(sorte text, id bigint, auteur uuid, texte text, images text[], quand timestamp with time zone, publication_id bigint, publication_auteur uuid, publication_titre text, serie_fr text, serie_en text, saison integer, numero integer, modifie boolean, lu boolean, chit_chat boolean)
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
    p.id is not null and p.oeuvre_id is null and p.blocs is null
  from derniers d
  left join public.publications p on p.id = d.publication_id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  left join public.lus_par(avec) l on l.sorte = d.sorte and l.id = d.id
  order by d.quand, d.id;
$function$;
revoke execute on function public.conversation(uuid, integer) from public, anon;
grant execute on function public.conversation(uuid, integer) to authenticated;
