-- Football académies : compositions séparées du score/chrono. Aucun match existant modifié.
begin;
create table koki_sport.football_lineups (
 id uuid primary key references koki_sport.matches(id) on delete cascade,
 size integer not null check(size in (5,7,8,9,11)),
 formation text not null,
 starters uuid[] not null default '{}',
 substitutes uuid[] not null default '{}',
 opponent_formation text not null,
 opponent_starters integer[] not null default '{}',
 opponent_substitutes integer[] not null default '{}',
 statut text not null default 'brouillon' check(statut in ('brouillon','publié')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 revision integer not null default 1
);
alter table koki_sport.football_lineups enable row level security;
revoke all on table koki_sport.football_lineups from public,anon,authenticated;
create trigger football_lineups_stamp before insert or update on koki_sport.football_lineups for each row execute function koki_private.stamp();
create trigger football_lineups_audit after insert or update or delete on koki_sport.football_lineups for each row execute function koki_private.audit();
-- The formation counts outfield players only; one goalkeeper is implicit.
create function koki_sport.lineup_formation_valid(f text, n integer) returns boolean
 language sql immutable set search_path='' as $$
 select case when f ~ '^[1-9](-[1-9]){1,4}$' then
 (select sum(x::integer)=n-1 from unnest(string_to_array(f,'-')) as x) else false end
 $$;
create function koki_sport.lineup_side(m koki_sport.matches) returns text
 language sql stable set search_path='' as $$
 select case when m.competition_id is null then case when m.a_domicile then 'd' else 'e' end
 when (select t.is_self from koki_sport.competition_teams t where t.id=m.home_team_id) then 'd'
 when (select t.is_self from koki_sport.competition_teams t where t.id=m.away_team_id) then 'e' end
 $$;
-- Read consent on every public response. Never expose a player UUID, private name or private number.
create function koki_sport.lineup_public(m koki_sport.matches) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
declare l koki_sport.football_lineups; own_side text; own_start jsonb; own_sub jsonb; opp_start jsonb; opp_sub jsonb;
begin
 if m.statut in ('Annulé','Reporté') or not exists(select 1 from koki_sport.clubs where id=m.club_id and discipline='Football' and statut='Actif') then return null; end if;
 own_side:=koki_sport.lineup_side(m);if own_side is null then return null;end if;
 select * into l from koki_sport.football_lineups where id=m.id and statut='publié';
 if not found then return null;end if;
 select coalesce(jsonb_agg(jsonb_build_object('name',coalesce(koki_sport.public_name(p.id),'Joueur non publié'),'number',case when koki_sport.public_name(p.id) is not null then p.numero end) order by s.ord),'[]')
 into own_start from unnest(l.starters) with ordinality s(pid,ord)
 left join koki_sport.players p on p.id=s.pid and p.club_id=m.club_id and p.categorie_id=m.categorie_id;
 select coalesce(jsonb_agg(jsonb_build_object('name',coalesce(koki_sport.public_name(p.id),'Joueur non publié'),'number',case when koki_sport.public_name(p.id) is not null then p.numero end) order by s.ord),'[]')
 into own_sub from unnest(l.substitutes) with ordinality s(pid,ord)
 left join koki_sport.players p on p.id=s.pid and p.club_id=m.club_id and p.categorie_id=m.categorie_id;
 select coalesce(jsonb_agg(jsonb_build_object('number',s.num) order by s.ord),'[]') into opp_start from unnest(l.opponent_starters) with ordinality s(num,ord);
 select coalesce(jsonb_agg(jsonb_build_object('number',s.num) order by s.ord),'[]') into opp_sub from unnest(l.opponent_substitutes) with ordinality s(num,ord);
 return jsonb_build_object('size',l.size,'own_side',own_side,
 'own',jsonb_build_object('formation',l.formation,'starters',own_start,'substitutes',own_sub),
 'opponent',jsonb_build_object('formation',l.opponent_formation,'starters',opp_start,'substitutes',opp_sub));
end $$;
create function koki_sport.lineup_staff(command text,input jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare m koki_sport.matches; l koki_sport.football_lineups; n integer; f text; ofm text; st text;
 starters uuid[]; subs uuid[]; opp integer[]; oppsubs integer[]; allp uuid[]; allo integer[]; players jsonb;
begin
 perform koki_sport.actor();
 if jsonb_typeof(input) is distinct from 'object' or octet_length(input::text)>16000 then raise exception 'Requête invalide'; end if;
 perform koki_sport.keys(input,'{match_id,revision,size,formation,starters,substitutes,opponent_formation,opponent_starters,opponent_substitutes,statut}');
 select * into m from koki_sport.matches where id=koki_sport.u(input,'match_id') for update;
 if m.id is null then perform koki_sport.deny(); end if;
 perform koki_sport.require(m.club_id,'sport',m.categorie_id);
 if not exists(select 1 from koki_sport.clubs where id=m.club_id and discipline='Football') or koki_sport.lineup_side(m) is null then raise exception 'Composition réservée aux matchs de votre académie de football';end if;
 select * into l from koki_sport.football_lineups where id=m.id;
 if command='football_lineup_save' then
  if m.statut='Annulé' then raise exception 'Match annulé';end if;
  perform koki_sport.check_revision(coalesce(l.revision,0),input);
  n:=koki_sport.i(input,'size');f:=input->>'formation';ofm:=input->>'opponent_formation';st:=input->>'statut';
  if n is null or n not in (5,7,8,9,11) or not coalesce(koki_sport.lineup_formation_valid(f,n),false) or not coalesce(koki_sport.lineup_formation_valid(ofm,n),false) or st is null or st not in ('brouillon','publié') then raise exception 'Format ou formation invalide';end if;
  if jsonb_typeof(input->'starters') is distinct from 'array' or jsonb_typeof(input->'substitutes') is distinct from 'array' or jsonb_typeof(input->'opponent_starters') is distinct from 'array' or jsonb_typeof(input->'opponent_substitutes') is distinct from 'array' then raise exception 'Listes invalides';end if;
  if jsonb_array_length(input->'starters')<>n or jsonb_array_length(input->'opponent_starters')<>n or jsonb_array_length(input->'substitutes')>20 or jsonb_array_length(input->'opponent_substitutes')>20 then raise exception 'Nombre de joueurs invalide';end if;
  select array(select x::uuid from jsonb_array_elements_text(input->'starters') x),
         array(select x::uuid from jsonb_array_elements_text(input->'substitutes') x),
         array(select x::integer from jsonb_array_elements_text(input->'opponent_starters') x),
         array(select x::integer from jsonb_array_elements_text(input->'opponent_substitutes') x)
   into starters,subs,opp,oppsubs;
  allp:=array_remove(starters||subs,null);allo:=array_remove(opp||oppsubs,null);
  if cardinality(allp)<>(select count(distinct x) from unnest(allp) x) or cardinality(allo)<>(select count(distinct x) from unnest(allo) x) then raise exception 'Un joueur ne peut apparaître deux fois';end if;
  if exists(select 1 from unnest(allp) x where not exists(select 1 from koki_sport.players p where p.id=x and p.club_id=m.club_id and p.categorie_id=m.categorie_id and p.statut='actif')) then raise exception 'Joueur hors catégorie ou inactif';end if;
  if exists(select 1 from unnest(allo) x where x not between 1 and 99) then raise exception 'Numéro adverse invalide (1 à 99)';end if;
  if st='publié' and array_position(starters,null) is not null then raise exception 'Complétez les titulaires de votre académie avant publication';end if;
  -- Unknown opponent lineup is allowed; show only opponent numbers actually recorded.
  insert into koki_sport.football_lineups(id,size,formation,starters,substitutes,opponent_formation,opponent_starters,opponent_substitutes,statut)
   values(m.id,n,f,starters,array_remove(subs,null),ofm,opp,array_remove(oppsubs,null),st)
   on conflict(id) do update set size=excluded.size,formation=excluded.formation,starters=excluded.starters,substitutes=excluded.substitutes,
    opponent_formation=excluded.opponent_formation,opponent_starters=excluded.opponent_starters,opponent_substitutes=excluded.opponent_substitutes,statut=excluded.statut
   returning * into l;
 elsif command<>'football_lineup_get' then raise exception 'Commande inconnue';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.prenom||' '||p.nom,'number',p.numero) order by p.nom,p.prenom),'[]') into players
 from koki_sport.players p where p.club_id=m.club_id and p.categorie_id=m.categorie_id and p.statut='actif';
 return jsonb_build_object('lineup',case when l.id is not null then to_jsonb(l)-'created_at'-'updated_at' end,'players',players,'own_side',koki_sport.lineup_side(m));
end $$;
revoke all on function koki_sport.lineup_formation_valid(text,integer),koki_sport.lineup_side(koki_sport.matches),koki_sport.lineup_public(koki_sport.matches),koki_sport.lineup_staff(text,jsonb) from public,anon,authenticated;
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
  'date_match',m.date_match,'lieu',m.lieu,'statut',m.statut,'score_domicile',m.score_home,'score_exterieur',m.score_away,'journee',m.journee,'revision',m.revision,'clock',koki_sport.clock_json(m),'lineup',koki_sport.lineup_public(m))
$function$;
CREATE OR REPLACE FUNCTION koki_sport.dispatch(command text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if command in ('football_lineup_get','football_lineup_save') then return koki_sport.lineup_staff(command,input); end if;
 if command in ('football_clock_get','football_clock_save') then return koki_sport.football_clock(command,input); end if;
 if command in ('gardien_save','gardien_delete','gardiens_list') then return koki_sport.gardiens(command,input); end if;
 if command='post_delete' then return koki_sport.post_supprimer(input); end if;
 return koki_sport.handle(command,input);
end $function$;
commit;
