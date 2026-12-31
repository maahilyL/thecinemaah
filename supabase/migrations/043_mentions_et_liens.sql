-- Un « @ » dans un lien n'est pas une mention : l'adresse d'une vidéo TikTok contient
-- le nom de son auteur (tiktok.com/@lea/video/…), et Léa n'a pas à être prévenue.

begin;

create or replace function public.trouver_mentions(contenu text) returns uuid[]
language plpgsql stable security definer set search_path = ''
as $$
declare
  m record;
  motif text;
  trouves uuid[] := '{}';
begin
  contenu := regexp_replace(contenu, 'https?://[^[:space:]<>]+', ' ', 'gi');
  if position('@' in contenu) = 0 then return trouves; end if;
  for m in select id, pseudo from public.membres where pseudo is not null order by char_length(pseudo) desc loop
    motif := '(^|[^[:alnum:]_])@' || regexp_replace(m.pseudo, '([^[:alnum:][:space:]])', '\\\1', 'g') || '(?![[:alnum:]_])';
    if contenu ~* motif then
      trouves := trouves || m.id;
      contenu := regexp_replace(contenu, motif, '\1 ', 'gi');
    end if;
  end loop;
  return trouves;
end;
$$;

commit;
