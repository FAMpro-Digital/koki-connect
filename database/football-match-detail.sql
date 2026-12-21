-- Fiche publique football : seuls les événements publiables sont inclus.
begin;
CREATE OR REPLACE FUNCTION koki_sport.public_api(command text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c koki_sport.clubs; po koki_sport.posts; co koki_sport.competitions;
begin
 if input is null or jsonb_typeof(input)<>'object' or octet_length(input::text)>4096 then raise exception 'Requête invalide'; end if;
 if command='clubs' then
  perform koki_sport.keys(input,'{}');
  return coalesce((select jsonb_agg(jsonb_build_object('id',c2.id,'slug',c2.slug,'type',c2.type,'nom',c2.nom,'discipline',c2.discipline,
     'localite',(select l.nom from public.koki_localites l where l.id=c2.localite_id),'logo_path',c2.logo_path,'couleurs',to_jsonb(c2.couleurs),
     'resume',left(c2.presentation,200),'abonnes',(select count(*) from koki_sport.follows f where f.club_id=c2.id)) order by c2.nom)
   from koki_sport.clubs c2 where c2.statut='Actif'),'[]');

 elsif command='club' then
  perform koki_sport.keys(input,'{slug,id}');
  select * into c from koki_sport.clubs c2 where c2.statut='Actif' and (c2.slug=koki_sport.t(input,'slug') or c2.id::text=koki_sport.t(input,'id'));
  if c.id is null then raise exception 'Académie introuvable'; end if;
  return jsonb_build_object('id',c.id,'slug',c.slug,'type',c.type,'nom',c.nom,'discipline',c.discipline,'presentation',c.presentation,'historique',c.historique,'activites',c.activites,
   'localite',(select l.nom from public.koki_localites l where l.id=c.localite_id),'adresse',c.adresse,'latitude',c.latitude,'longitude',c.longitude,
   'telephone',c.telephone,'whatsapp',c.whatsapp,'logo_path',c.logo_path,'couleurs',to_jsonb(c.couleurs),
   'abonnes',(select count(*) from koki_sport.follows f where f.club_id=c.id),
   'je_suis',case when auth.uid() is not null then exists(select 1 from koki_sport.follows f where f.club_id=c.id and f.user_id=auth.uid()) else false end,
   'categories',coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'nom',k.nom,'effectif',(select count(*) from koki_sport.players p where p.categorie_id=k.id and p.statut='actif')) order by k.ordre,k.nom)
      from koki_sport.categories k where k.club_id=c.id and k.statut='active'),'[]'),
   'encadrement',coalesce((select jsonb_agg(jsonb_build_object('prenom',s.prenom,'nom',s.nom,'fonction',s.fonction,'photo_path',s.photo_path) order by s.nom)
      from koki_sport.staff s where s.club_id=c.id and s.public and s.statut='actif'),'[]'),
   'joueurs',coalesce((select jsonb_agg(jsonb_build_object('nom',koki_sport.public_name(p.id),'categorie',k.nom,'poste',p.poste,'numero',p.numero,
       'photo_path',case when pc.photo then p.photo_path end) order by k.ordre,p.numero nulls last)
      from koki_sport.players p join koki_sport.player_consents pc on pc.player_id=p.id and pc.statut='actif' and pc.nom_public<>'aucun'
      join koki_sport.categories k on k.id=p.categorie_id where p.club_id=c.id and p.statut='actif'),'[]'),
   'seances',coalesce((select jsonb_agg(jsonb_build_object('categorie',k.nom,'debut',s.debut,'fin',s.fin,'lieu',s.lieu,'theme',s.theme,'statut',s.statut) order by s.debut)
      from koki_sport.sessions s join koki_sport.categories k on k.id=s.categorie_id where s.club_id=c.id and s.debut between now()-interval '3 hours' and now()+interval '14 days'),'[]'),
   'matchs',coalesce((select jsonb_agg(koki_sport.match_json(m)-'revision'-'home_team_id'-'away_team_id' order by m.date_match desc)
      from (select * from koki_sport.matches m2 where m2.club_id=c.id and m2.statut<>'Annulé' order by m2.date_match desc limit 30) m),'[]'),
   'competitions',coalesce((select jsonb_agg(jsonb_build_object('id',co2.id,'nom',co2.nom,'saison',co2.saison,'type',co2.type,'statut',co2.statut,
       'categorie',(select k.nom from koki_sport.categories k where k.id=co2.categorie_id),'classement',koki_sport.standings(co2.id)) order by co2.created_at desc)
      from koki_sport.competitions co2 where co2.club_id=c.id and co2.statut<>'archivée'),'[]'),
   'buteurs',coalesce((select jsonb_agg(jsonb_build_object('nom',z.nom,'buts',z.buts) order by z.buts desc) from (
      select koki_sport.public_name(e.player_id) nom, count(*)::int buts from koki_sport.match_events e
      join koki_sport.player_consents pc on pc.player_id=e.player_id and pc.statut='actif' and pc.stats and pc.nom_public<>'aucun'
      where e.club_id=c.id and e.type='but' group by e.player_id order by count(*) desc limit 10) z where z.nom is not null),'[]'),
   'publications',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'type',p.type,'titre',p.titre,'texte',p.texte,'publication',p.publication,'evenement',p.evenement,'lieu',p.lieu,
       'medias',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'type',m.type,'storage_path',m.storage_path,'youtube_id',m.youtube_id,'legende',m.legende) order by m.created_at),'[]')
                 from koki_sport.media m where m.post_id=p.id and koki_sport.media_public(m.id))) order by p.publication desc)
      from (select * from koki_sport.posts p2 where p2.club_id=c.id and p2.statut='publié' and p2.publication<=now() order by p2.publication desc limit 20) p),'[]'),
   'galerie',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'type',m.type,'storage_path',m.storage_path,'youtube_id',m.youtube_id,'legende',m.legende) order by m.created_at desc)
      from (select * from koki_sport.media m2 where m2.club_id=c.id and m2.post_id is null order by m2.created_at desc limit 60) m where koki_sport.media_public(m.id)),'[]'));

 elsif command='football_match_detail' then
  perform koki_sport.keys(input,'{club_id,match_id}');
  select * into c from koki_sport.clubs where id=koki_sport.u(input,'club_id') and statut='Actif' and discipline='Football';
  if c.id is null then raise exception 'Match introuvable'; end if;
  return coalesce((select jsonb_build_object('match',koki_sport.match_json(m)-'revision'-'home_team_id'-'away_team_id',
    'events',coalesce((select jsonb_agg(jsonb_build_object('type',ev.type,'minute',ev.minute,'name',ev.public_name) order by ev.minute nulls last,ev.created_at)
      from (select e.type,e.minute,e.created_at,koki_sport.public_name(e.player_id) as public_name
      from koki_sport.match_events e
      join koki_sport.players p2 on p2.id=e.player_id and p2.club_id=m.club_id
      where e.match_id=m.id and e.club_id=m.club_id and e.type in ('but','passe','carton_jaune','carton_rouge')
        and exists(select 1 from koki_sport.player_consents pc where pc.player_id=e.player_id and pc.club_id=m.club_id and pc.statut='actif' and pc.stats and pc.nom_public<>'aucun')
      order by e.minute nulls last,e.created_at limit 200) ev where ev.public_name is not null),'[]'))
    from koki_sport.matches m where m.id=koki_sport.u(input,'match_id') and m.club_id=c.id and m.statut<>'Annulé'),'null'::jsonb);
 elsif command='football_live' then
  perform koki_sport.keys(input,'{id}');
  select * into c from koki_sport.clubs where id=koki_sport.u(input,'id') and statut='Actif' and discipline='Football';
  if c.id is null then raise exception 'Académie introuvable'; end if;
  return coalesce((select jsonb_agg(koki_sport.match_json(m)-'revision'-'home_team_id'-'away_team_id')
    from (select * from koki_sport.matches where club_id=c.id and statut<>'Annulé' order by date_match desc limit 30) m),'[]');
 elsif command='standings' then
  perform koki_sport.keys(input,'{competition_id}');
  select co2.* into co from koki_sport.competitions co2 join koki_sport.clubs c2 on c2.id=co2.club_id
  where co2.id=koki_sport.u(input,'competition_id') and c2.statut='Actif' and co2.statut<>'archivée';
  if co.id is null then raise exception 'Compétition introuvable'; end if;
  return koki_sport.standings(co.id);
 end if;
 raise exception 'Commande inconnue';
end $function$;
commit;
