-- 033 : au départ, chacun est prévenu de tout. La Waatchlist a les mêmes trois choix que le reste :
-- « favoris » veut dire qu'un titre de la publication a sa fiche dans les favoris de la personne.
-- Appliqué au projet Supabase le 30 décembre 2026.

alter table public.membres
  alter column notif_maah_posts        set default 'tous',
  alter column notif_maah_commentaires set default 'tous',
  alter column notif_news              set default 'tous',
  drop constraint membres_notif_waatchlist_check,
  add constraint membres_notif_waatchlist_check check (notif_waatchlist in ('tous', 'favoris', 'non'));

-- Personne n'avait encore choisi.
update public.membres set notif_maah_posts = 'tous', notif_maah_commentaires = 'tous', notif_news = 'tous';
