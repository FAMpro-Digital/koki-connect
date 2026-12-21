-- Base jetable : les compositions et le chronomètre sont testés en amont.
\set ON_ERROR_STOP on
\ir test-football-lineups.sql
alter table koki_sport.match_events add column club_id uuid,add column player_id uuid,add column type text,add column created_at timestamptz default now();
create table koki_sport.player_consents(player_id uuid,club_id uuid,statut text,stats boolean,nom_public text);
update koki_sport.players set public_ok=true where numero in (1,2);
insert into koki_sport.player_consents values
 ('10000000-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','actif',true,'complet'),
 ('10000000-0000-0000-0000-000000000002','22222222-2222-2222-2222-222222222222','actif',false,'complet');
insert into koki_sport.match_events(match_id,minute,club_id,player_id,type) values
 ('33333333-3333-3333-3333-333333333333',20,'22222222-2222-2222-2222-222222222222','10000000-0000-0000-0000-000000000002','but'),
 ('33333333-3333-3333-3333-333333333333',23,'22222222-2222-2222-2222-222222222222','10000000-0000-0000-0000-000000000001','but');
\ir football-match-detail.sql
do $$
declare r jsonb; arg jsonb:='{"club_id":"22222222-2222-2222-2222-222222222222","match_id":"33333333-3333-3333-3333-333333333333"}';
begin
 r:=koki_sport.public_api('football_match_detail',arg);
 if r->'match'->>'id'<>'33333333-3333-3333-3333-333333333333' or r->'match' ? 'revision' or jsonb_array_length(r->'events')<>1 or r->'events'->0->>'minute'<>'23' or r->'events'->0->>'name'<>'Test Joueur 1' or (r->'events')::text like '%10000000-%' then raise exception 'Détail ou confidentialité incorrect';end if;
 update koki_sport.player_consents set stats=false;
 r:=koki_sport.public_api('football_match_detail',arg);
 if jsonb_array_length(r->'events')<>0 then raise exception 'Consentement retiré ignoré';end if;
 r:=koki_sport.public_api('football_match_detail',arg||'{"match_id":"44444444-4444-4444-4444-444444444444"}');if r is distinct from 'null'::jsonb then raise exception 'Match absent exposé';end if;
end $$;
select 'Fiche match SQL : tests OK' as resultat;
