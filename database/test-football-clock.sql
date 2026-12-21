-- Test on an EMPTY disposable PostgreSQL database only (not production).
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create schema koki_sport;
create table koki_sport.clubs(id uuid primary key, discipline text, statut text, nom text);
create table koki_sport.categories(id uuid primary key, nom text);
create table koki_sport.competitions(id uuid primary key, nom text);
create table koki_sport.competition_teams(id uuid primary key, nom text, is_self boolean);
create table koki_sport.posts(id uuid primary key);
create table koki_sport.matches(id uuid primary key, club_id uuid references koki_sport.clubs,
 categorie_id uuid, competition_id uuid, home_team_id uuid, away_team_id uuid, adversaire text, a_domicile boolean,
 date_match timestamptz default now(), lieu text, journee text, revision integer default 1, statut text default 'À venir',
 score_home integer, score_away integer);
create table koki_sport.match_events(match_id uuid, minute integer check(minute between 0 and 130));
create function koki_sport.actor() returns uuid language sql as $$select current_setting('test.actor',true)::uuid$$;
create function koki_sport.deny() returns void language plpgsql as $$begin raise exception 'Refus';end$$;
create function koki_sport.require(uuid,text,uuid) returns void language plpgsql as $$begin
 if current_setting('test.actor',true) is distinct from '11111111-1111-1111-1111-111111111111' then raise exception 'Refus';end if;end$$;
create function koki_sport.keys(jsonb,text[]) returns void language plpgsql as $$begin end$$;
create function koki_sport.u(jsonb,text) returns uuid language sql as $$select ($1->>$2)::uuid$$;
create function koki_sport.i(jsonb,text) returns integer language sql as $$select ($1->>$2)::integer$$;
create function koki_sport.check_revision(integer,jsonb) returns void language plpgsql as $$begin
 if $1 is distinct from ($2->>'revision')::int then raise exception 'Conflit';end if;end$$;
create function koki_sport.stamp() returns trigger language plpgsql as $$begin new.revision=old.revision+1;return new;end$$;
create trigger matches_stamp before update on koki_sport.matches for each row execute function koki_sport.stamp();
set test.actor='11111111-1111-1111-1111-111111111111';
insert into koki_sport.clubs values('22222222-2222-2222-2222-222222222222','Football','Actif','Koki');
insert into koki_sport.matches(id,club_id,adversaire,a_domicile) values('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222','Test',true);
\ir football-clock.sql
create function pg_temp.command(action text, options jsonb default '{}') returns jsonb language sql as $$
 select koki_sport.dispatch('football_clock_save',jsonb_build_object('match_id',m.id,'revision',m.revision,'action',action)||options) from koki_sport.matches m
$$;
do $$
declare r jsonb; v integer; 
begin
 begin perform pg_temp.command('start'); raise exception 'Démarrage non configuré accepté'; exception when others then if sqlerrm not like 'Programmez%' then raise; end if; end;
 r:=pg_temp.command('configure','{"half":35,"extra":10,"break_minutes":10}');
 if r->'clock'->>'half' <> '35' then raise exception 'Durée incorrecte'; end if;
 begin perform pg_temp.command('start','{"revision":1}'); raise exception 'Révision périmée acceptée'; exception when others then if sqlerrm<>'Conflit' then raise; end if; end;
 r:=pg_temp.command('start'); if r->>'statut'<>'En direct' or r->>'score_domicile'<>'0' then raise exception 'Démarrage incorrect';end if;
 update koki_sport.matches set clock_anchor=statement_timestamp()-interval '62 seconds';
 r:=pg_temp.command('pause'); if r->'clock'->>'elapsed'<>'62' then raise exception 'Pause incorrecte';end if;
 r:=pg_temp.command('correct','{"seconds":125}');
 insert into koki_sport.match_events(match_id) select id from koki_sport.matches;
 select minute into v from koki_sport.match_events; if v<>3 then raise exception 'Minute incorrecte';end if;
 perform pg_temp.command('resume');
 perform pg_temp.command('added','{"added":3}');
 perform pg_temp.command('break');
 r:=pg_temp.command('next'); if r->'clock'->>'phase'<>'2' then raise exception 'Seconde mi-temps incorrecte';end if;
 perform pg_temp.command('break');
 r:=pg_temp.command('next'); if r->'clock'->>'phase'<>'3' then raise exception 'Prolongation incorrecte';end if;
 perform pg_temp.command('break'); perform pg_temp.command('next');
 r:=pg_temp.command('finish'); if r->>'statut'<>'Terminé' or r->'clock'->>'state'<>'finished' then raise exception 'Fin incorrecte';end if;
 r:=koki_sport.public_api('football_live','{"id":"22222222-2222-2222-2222-222222222222"}');
 if r->0->'clock'->>'state'<>'finished' or (r->0 ? 'revision') then raise exception 'Lecture publique incorrecte';end if;
 perform set_config('test.actor','44444444-4444-4444-4444-444444444444',true);
 begin perform pg_temp.command('configure','{"half":45,"extra":0,"break_minutes":15}'); raise exception 'Permission non vérifiée'; exception when others then if sqlerrm<>'Refus' then raise;end if;end;
end $$;
select 'Chronomètre SQL : tests OK' as resultat;
