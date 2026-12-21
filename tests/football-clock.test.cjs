const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../assets/sport/football-clock.js');
const snap=(v={})=>C.snapshot({phase:1,state:'running',half:45,extra:15,elapsed:0,added:0,...v},1000);
test('chrono monotone : pas de dépendance à la date locale',()=>{assert.equal(C.seconds(snap(),6500),5);assert.equal(C.seconds(snap(),0),0);});
test('pause, mi-temps et fin figées',()=>{for(const state of ['paused','break','finished'])assert.equal(C.seconds(snap({state,elapsed:122}),7000),122);});
test('mi-temps personnalisée et temps additionnel',()=>{assert.match(C.display(snap({half:35,elapsed:35*60+123,added:3}),1000),/^35:00 \+ 02:03.*\+3 min/);assert.match(C.display(snap({half:35,phase:2,elapsed:24}),1000),/^35:24/);});
test('prolongations, transition et fin',()=>{assert.match(C.display(snap({phase:4,elapsed:60}),1000),/^106:00/);assert.ok(C.actions(snap({phase:2})).some(a=>a[0]==='finish'));assert.ok(!C.actions(snap({phase:1})).some(a=>a[0]==='finish'));assert.deepEqual(C.actions(snap({state:'finished'})),[]);});
