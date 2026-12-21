-- Disposable PostgreSQL only. Reuse the tested football clock fixture.
\set ON_ERROR_STOP on
\ir test-football-clock.sql
create schema koki_private;
create function koki_private.stamp() returns trigger language plpgsql as $$begin
 if tg_op='INSERT' then new.revision=1;else new.revision=old.revision+1;end if;new.updated_at=now();return new;end$$;
create function koki_private.audit() returns trigger language plpgsql as $$begin if tg_op='DELETE' then return old;else return new;end if;end$$;
create table koki_sport.players(id uuid primary key,club_id uuid,categorie_id uuid,prenom text,nom text,numero integer,statut text,public_ok boolean);
create function koki_sport.public_name(p_player uuid) returns text language sql stable as $$select prenom||' '||nom from koki_sport.players where id=p_player and public_ok and statut='actif'$$;
insert into koki_sport.categories values('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','U11');
update koki_sport.matches set categorie_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
insert into koki_sport.players
 select ('10000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,'22222222-2222-2222-2222-222222222222','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','Test','Joueur '||i,i,'actif',i=1
 from generate_series(1,6) i;
insert into koki_sport.players values('10000000-0000-0000-0000-000000000007','22222222-2222-2222-2222-222222222222',null,'Autre','Catégorie',7,'actif',true);
\ir football-lineups.sql
set test.actor='11111111-1111-1111-1111-111111111111';
do $$
declare input jsonb; r jsonb; l jsonb; all_ids jsonb;
begin
 select jsonb_agg(id order by id) into all_ids from koki_sport.players where numero<=5;
 input:=jsonb_build_object('match_id','33333333-3333-3333-3333-333333333333','revision',0,'size',5,'formation','2-2','starters',all_ids,'substitutes',jsonb_build_array('10000000-0000-0000-0000-000000000006'),'opponent_formation','2-2','opponent_starters','[1,2,3,4,5]'::jsonb,'opponent_substitutes','[6]'::jsonb,'statut','brouillon');
 r:=koki_sport.dispatch('football_lineup_save',input);
 if r->'lineup'->>'revision'<>'1' then raise exception 'Brouillon incorrect';end if;
 l:=koki_sport.public_api('football_live','{"id":"22222222-2222-2222-2222-222222222222"}')->0->'lineup';
 if l is distinct from 'null'::jsonb then raise exception 'Brouillon public';end if;
 begin perform koki_sport.dispatch('football_lineup_save',input||'{"statut":"publié"}');raise exception 'Conflit non détecté';exception when others then if sqlerrm<>'Conflit' then raise;end if;end;
 input:=input||'{"revision":1,"statut":"publié"}';
 begin perform koki_sport.dispatch('football_lineup_save',input||jsonb_build_object('substitutes',jsonb_build_array('10000000-0000-0000-0000-000000000001')));raise exception 'Doublon accepté';exception when others then if sqlerrm not like 'Un joueur%' then raise;end if;end;
 begin perform koki_sport.dispatch('football_lineup_save',input||jsonb_build_object('substitutes',jsonb_build_array('10000000-0000-0000-0000-000000000007')));raise exception 'Mauvaise catégorie acceptée';exception when others then if sqlerrm not like 'Joueur hors%' then raise;end if;end;
 r:=koki_sport.dispatch('football_lineup_save',input);
 l:=koki_sport.public_api('football_live','{"id":"22222222-2222-2222-2222-222222222222"}')->0->'lineup';
 if l->'own'->'starters'->0->>'name'<>'Test Joueur 1' or l->'own'->'starters'->1->>'name'<>'Joueur non publié' or l->'own'->'starters'->1->>'number' is not null or l::text like '%10000000-%' then raise exception 'Confidentialité incorrecte';end if;
 if l->'opponent'->'starters'->0->>'number'<>'1' then raise exception 'Adversaire incorrect';end if;
 update koki_sport.players set public_ok=false where numero=1;
 l:=koki_sport.public_api('football_live','{"id":"22222222-2222-2222-2222-222222222222"}')->0->'lineup';
 if l->'own'->'starters'->0->>'name'<>'Joueur non publié' then raise exception 'Retrait consentement ignoré';end if;
 perform set_config('test.actor','44444444-4444-4444-4444-444444444444',true);
 begin perform koki_sport.dispatch('football_lineup_get',jsonb_build_object('match_id','33333333-3333-3333-3333-333333333333'));raise exception 'Accès non autorisé';exception when others then if sqlerrm<>'Refus' then raise;end if;end;
 if has_table_privilege('anon','koki_sport.football_lineups','SELECT') or has_function_privilege('authenticated','koki_sport.lineup_staff(text,jsonb)','EXECUTE') then raise exception 'Privilège direct excessif';end if;
end $$;
select 'Compositions SQL : tests OK' as resultat;
