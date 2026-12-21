const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../assets/sport/football-clock.js');
const snap=(v={})=>C.snapshot({phase:1,state:'running',half:45,extra:15,elapsed:0,added:0,...v},1000);
test('chrono monotone : pas de dépendance à la date locale',()=>{assert.equal(C.seconds(snap(),6500),5);assert.equal(C.seconds(snap(),0),0);});
test('pause, mi-temps et fin figées',()=>{for(const state of ['paused','break','finished'])assert.equal(C.seconds(snap({state,elapsed:122}),7000),122);});
test('mi-temps personnalisée et temps additionnel',()=>{assert.match(C.display(snap({half:35,elapsed:35*60+123,added:3}),1000),/^35:00 \+ 02:03.*\+3 min/);assert.match(C.display(snap({half:35,phase:2,elapsed:24}),1000),/^35:24/);});
test('prolongations, transition et fin',()=>{assert.match(C.display(snap({phase:4,elapsed:60}),1000),/^106:00/);assert.ok(C.actions(snap({phase:2})).some(a=>a[0]==='finish'));assert.ok(!C.actions(snap({phase:1})).some(a=>a[0]==='finish'));assert.deepEqual(C.actions(snap({state:'finished'})),[]);});

test('voyant rouge uniquement en direct confirmé, retiré à la fin ou en cas de perte de connexion',()=>{
 const old=globalThis.KokiClubsDom;globalThis.KokiClubsDom={n:(tag,text,cls)=>({tag,text,cls})};
 try {const el={dataset:{},items:[],set textContent(v){this.items=[v];},append(v){this.items.push(v);}};
 C.liveStatus(el,'21/12 · 15:00','À venir');assert.equal(el.items[1],'À venir');
 C.liveStatus(el,'21/12 · 15:00','En direct');assert.equal(el.items[1].cls,'kc-live-badge');assert.equal(el.items[1].text,'En direct');
 const badge=el.items[1];C.liveStatus(el,'21/12 · 15:00','En direct');assert.equal(el.items[1],badge);
 C.liveStatus(el,'21/12 · 15:00','En direct',true);assert.equal(el.items[1].cls,'kc-live-badge kc-live-uncertain');assert.equal(el.items[1].text,'Direct à confirmer');
 C.liveStatus(el,'21/12 · 15:00','Terminé');assert.equal(el.items[1],'Terminé');
 }finally{globalThis.KokiClubsDom=old;}
});
