const test=require('node:test'),assert=require('node:assert/strict');const D=require('../assets/sport/football-match-detail.js');
test('événements du match libellés sans exposer d’identifiant',()=>{assert.equal(D.eventText({minute:25,type:'but',name:'Joueur A.'}),'25′ · ⚽ But · Joueur A.');assert.match(D.eventText({minute:null,type:'carton_jaune',name:'Joueur B.'}),/^— · 🟨 Carton jaune/);});
