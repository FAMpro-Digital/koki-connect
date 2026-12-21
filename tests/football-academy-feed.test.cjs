const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../assets/sport/football-academy-feed.js');
const club={id:'a',nom:'Koki',discipline:'Football'};
const row=(id,statut,date,owner=club)=>({club:owner,match:{id,statut,date_match:date}});
const today=new Date('2026-12-21T15:00:00Z');
const rows=[row('live','En direct','2026-12-21T13:50:00Z'),row('future','À venir','2026-12-22T14:00:00Z'),
 row('done','Terminé','2026-12-20T14:00:00Z'),row('today','À venir','2026-12-21T16:00:00Z'),
 row('canceled','Annulé','2026-12-21T16:00:00Z'),row('postponed','Reporté','2026-12-23T14:00:00Z')];
test('Portée locale : Tout et Koki uniquement',()=>{
 assert.equal(A.local(''),true);assert.equal(A.local('Koki'),true);assert.equal(A.local('Sénégal'),false);assert.equal(A.local('International'),false);
});
test('Matchs classés selon les filtres Sport, heure de Dakar',()=>{
 const ids=vue=>A.selection(rows,vue,today).map(r=>r.match.id);
 assert.deepEqual(ids('direct'),['live']);assert.deepEqual(ids('aujourdhui'),['live','today']);
 assert.deepEqual(ids('calendrier'),['today','future','postponed']);assert.deepEqual(ids('resultats'),['done']);
 assert.equal(ids('all').length,5);
});
test('Déduplication par académie et par match, rejet des dates et statuts invalides',()=>{
 const xs=[rows[0],rows[0],row('live','En direct','2026-12-21T15:00:00Z',{id:'b'}),row('bad','En direct','invalid')];
 assert.equal(A.selection(xs,'direct',today).length,2);
});
test('Lecture publique : football uniquement, aucune écriture, erreur partielle isolée',async()=>{
 const calls=[];const api={async lecture(command,input){calls.push([command,input]);
  if(command==='clubs')return [club,{id:'b',discipline:'Football'},{id:'basket',discipline:'Basket-ball'}];
  if(input.id==='b')throw Error('offline');
  return [rows[0].match];}};
 const result=await A.charger(api);
 assert.deepEqual(calls,[['clubs',undefined],['football_live',{id:'a'}],['football_live',{id:'b'}]]);
 assert.equal(result.rows.length,1);assert.equal(result.rows[0].club.id,'a');assert.deepEqual(result.erreurs,['b']);
});
test('Un changement de statut déplace automatiquement le match entre les vues',()=>{
 const match=rows[0];const fini={...match,match:{...match.match,statut:'Terminé'}};
 assert.equal(A.selection([fini],'direct',today).length,0);
 assert.equal(A.selection([fini],'resultats',today).length,1);
});
