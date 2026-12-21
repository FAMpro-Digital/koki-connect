const test=require('node:test'),assert=require('node:assert/strict');
const L=require('../assets/sport/football-lineup.js');
test('formations : formats jeunes et 11 joueurs',()=>{for(const [size,f] of [[5,'2-2'],[7,'2-3-1'],[8,'3-3-1'],[9,'3-3-2'],[11,'4-3-3']]){assert.ok(L.validFormation(f,size));assert.equal(L.rows(f,size).reduce((a,b)=>a+b,0),size);}assert.ok(!L.validFormation('4-4-3',11));assert.ok(!L.validFormation('0-4-6',11));});
test('titulaires, banc et postes inconnus',()=>{assert.deepEqual(L.slots(['a'],5),['a',null,null,null,null]);assert.ok(L.duplicates(['a','b','a']));assert.ok(!L.duplicates([1,null,2,null]));assert.equal(L.labelOf({number:7}),'N° 7');assert.equal(L.labelOf({name:'Joueur non publié'}),'Joueur non publié');});
