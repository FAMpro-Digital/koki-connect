-- Chronomètre football des académies : colonne additive, aucun changement des matchs existants.
begin;
alter table koki_sport.matches
 add column clock_phase smallint,
 add column clock_state text,
 add column clock_half integer not null default 45 check(clock_half between 1 and 60),
 add column clock_extra integer not null default 0 check(clock_extra between 0 and 20),
 add column clock_break integer not null default 15 check(clock_break between 0 and 30),
 add column clock_elapsed integer not null default 0 check(clock_elapsed between 0 and 14400),
 add column clock_anchor timestamptz,
 add column clock_added integer not null default 0 check(clock_added between 0 and 30),
 add constraint football_clock_valid check (
 (clock_phase is null and clock_state is null and clock_anchor is null) or
 (clock_phase between 1 and 4 and clock_state in ('ready','running','paused','break','finished')
 and ((clock_state='running') = (clock_anchor is not null))));
create function koki_sport.clock_seconds(m koki_sport.matches) returns integer
 language sql stable set search_path='' as $$
 select least(14400,m.clock_elapsed+case when m.clock_state='running'
 then greatest(0,floor(extract(epoch from statement_timestamp()-m.clock_anchor))::integer) else 0 end)
 $$;
create function koki_sport.clock_json(m koki_sport.matches) returns jsonb
 language sql stable set search_path='' as $$
 select case when m.clock_phase is null then null else jsonb_build_object(
 'phase',m.clock_phase,'state',m.clock_state,'half',m.clock_half,'extra',m.clock_extra,
 'break_minutes',m.clock_break,'elapsed',koki_sport.clock_seconds(m),'added',m.clock_added,
 'server_now',statement_timestamp()) end
 $$;
-- Keep old status editing working for unconfigured matches; protect configured live clocks.
create function koki_sport.clock_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if old.clock_phase is not null and new.statut is distinct from old.statut then
  if new.statut='En direct' and new.clock_state not in ('running','paused','break') then
   raise exception 'Démarrez le match depuis le chronomètre';
  elsif new.statut='Terminé' and new.clock_state<>'finished' then
   raise exception 'Terminez le match depuis le chronomètre';
  elsif new.statut in ('À venir','Reporté','Annulé') then
   new.clock_state:='ready'; new.clock_phase:=1; new.clock_elapsed:=0; new.clock_anchor:=null; new.clock_added:=0;
  end if;
 end if;
 return new;
end $$;
create trigger football_clock_guard before update on koki_sport.matches for each row execute function koki_sport.clock_guard();
create function koki_sport.football_clock(command text,input jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare m koki_sport.matches; action text; h integer; x integer; p integer; e integer; next_status text;
begin
 perform koki_sport.actor();
 perform koki_sport.keys(input,'{match_id,revision,action,half,extra,break_minutes,seconds,added}');
 select * into m from koki_sport.matches where id=koki_sport.u(input,'match_id') for update;
 if m.id is null then perform koki_sport.deny(); end if;
 perform koki_sport.require(m.club_id,'sport',m.categorie_id);
 if not exists(select 1 from koki_sport.clubs where id=m.club_id and discipline='Football') then raise exception 'Chronomètre réservé au football'; end if;
 if command='football_clock_get' then return koki_sport.match_json(m); end if;
 perform koki_sport.check_revision(m.revision,input);
 action:=input->>'action'; next_status:=m.statut;
 if m.statut in ('Terminé','Annulé','Reporté') then raise exception 'Match non modifiable'; end if;
 if action='configure' then
  if m.statut<>'À venir' or (m.clock_state is not null and m.clock_state<>'ready') then raise exception 'Configurez avant le coup d’envoi'; end if;
  h:=koki_sport.i(input,'half'); x:=koki_sport.i(input,'extra'); p:=koki_sport.i(input,'break_minutes');
  if h is null or h not between 1 and 60 or x is null or x not between 0 and 20 or p is null or p not between 0 and 30 then raise exception 'Durées invalides'; end if;
  m.clock_half:=h; m.clock_extra:=x; m.clock_break:=p; m.clock_phase:=1; m.clock_state:='ready'; m.clock_elapsed:=0; m.clock_anchor:=null; m.clock_added:=0;
 else
  if m.clock_phase is null then raise exception 'Programmez d’abord le chronomètre'; end if;
  e:=koki_sport.clock_seconds(m);
  if action='start' and m.clock_state='ready' then
   m.clock_state:='running'; m.clock_anchor:=statement_timestamp(); next_status:='En direct';
  elsif action='pause' and m.clock_state='running' then
   m.clock_elapsed:=e; m.clock_anchor:=null; m.clock_state:='paused';
  elsif action='resume' and m.clock_state='paused' then
   m.clock_anchor:=statement_timestamp(); m.clock_state:='running';
  elsif action='added' and m.clock_state in ('running','paused') then
   p:=koki_sport.i(input,'added'); if p is null or p not between 0 and 30 then raise exception 'Temps additionnel invalide'; end if;
   m.clock_added:=p;
  elsif action='correct' and m.clock_state in ('running','paused') then
   p:=koki_sport.i(input,'seconds'); if p is null or p not between 0 and 14400 then raise exception 'Temps invalide'; end if;
   m.clock_elapsed:=p; if m.clock_state='running' then m.clock_anchor:=statement_timestamp(); end if;
  elsif action='break' and m.clock_state in ('running','paused') and (m.clock_phase=1 or m.clock_phase=3 or (m.clock_phase=2 and m.clock_extra>0)) then
   m.clock_elapsed:=e; m.clock_anchor:=null; m.clock_state:='break';
  elsif action='next' and m.clock_state='break' then
   m.clock_phase:=m.clock_phase+1; m.clock_elapsed:=0; m.clock_added:=0; m.clock_anchor:=statement_timestamp(); m.clock_state:='running';
  elsif action='finish' and m.clock_state in ('running','paused','break') and m.clock_phase in (2,4) then
   m.clock_elapsed:=e; m.clock_anchor:=null; m.clock_state:='finished'; next_status:='Terminé';
  else raise exception 'Action impossible dans cet état'; end if;
 end if;
 update koki_sport.matches set clock_phase=m.clock_phase,clock_state=m.clock_state,clock_half=m.clock_half,clock_extra=m.clock_extra,
 clock_break=m.clock_break,clock_elapsed=m.clock_elapsed,clock_anchor=m.clock_anchor,clock_added=m.clock_added,
 statut=next_status,score_home=case when next_status='En direct' then coalesce(m.score_home,0) else m.score_home end,
 score_away=case when next_status='En direct' then coalesce(m.score_away,0) else m.score_away end
 where id=m.id returning * into m;
 return koki_sport.match_json(m);
end $$;
-- Auto-minute only when no explicit minute is supplied. Keep existing event cap of 130.
create function koki_sport.clock_event_minute() returns trigger language plpgsql set search_path='' as $$
declare m koki_sport.matches; base integer;
begin
 if new.minute is not null then return new; end if;
 select * into m from koki_sport.matches where id=new.match_id;
 if m.clock_state in ('running','paused','break','finished') then
  base:=least(m.clock_phase-1,2)*m.clock_half + greatest(m.clock_phase-3,0)*m.clock_extra;
  new.minute:=least(130,base+ceil(koki_sport.clock_seconds(m)/60.0)::integer);
 end if;
 return new;
end $$;
create trigger football_clock_event_minute before insert on koki_sport.match_events for each row execute function koki_sport.clock_event_minute();
revoke all on function koki_sport.clock_seconds(koki_sport.matches),koki_sport.clock_json(koki_sport.matches),koki_sport.clock_guard(),koki_sport.football_clock(text,jsonb),koki_sport.clock_event_minute() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION koki_sport.match_json(m koki_sport.matches)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',m.id,'categorie_id',m.categorie_id,'categorie',(select k.nom from koki_sport.categories k where k.id=m.categorie_id),
  'competition_id',m.competition_id,'competition',(select co.nom from koki_sport.competitions co where co.id=m.competition_id),
  'domicile',case when m.competition_id is not null then (select t.nom from koki_sport.competition_teams t where t.id=m.home_team_id)
                  when m.a_domicile then (select c.nom from koki_sport.clubs c where c.id=m.club_id) else m.adversaire end,
  'exterieur',case when m.competition_id is not null then (select t.nom from koki_sport.competition_teams t where t.id=m.away_team_id)
                  when m.a_domicile then m.adversaire else (select c.nom from koki_sport.clubs c where c.id=m.club_id) end,
  'home_team_id',m.home_team_id,'away_team_id',m.away_team_id,'adversaire',m.adversaire,'a_domicile',m.a_domicile,
  'cote',case when m.competition_id is null then (case when m.a_domicile then 'd' else 'e' end)
              when (select t.is_self from koki_sport.competition_teams t where t.id=m.home_team_id) then 'd'
              when (select t.is_self from koki_sport.competition_teams t where t.id=m.away_team_id) then 'e'
              else null end,
  'date_match',m.date_match,'lieu',m.lieu,'statut',m.statut,'score_domicile',m.score_home,'score_exterieur',m.score_away,'journee',m.journee,'revision',m.revision,'clock',koki_sport.clock_json(m))
$function$;

CREATE OR REPLACE FUNCTION koki_sport.dispatch(command text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if command in ('football_clock_get','football_clock_save') then return koki_sport.football_clock(command,input); end if;
 if command in ('gardien_save','gardien_delete','gardiens_list') then return koki_sport.gardiens(command,input); end if;
 if command='post_delete' then return koki_sport.post_supprimer(input); end if;
 return koki_sport.handle(command,input);
end $function$;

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
