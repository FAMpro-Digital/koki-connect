const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('calcul des points de la feuille de match',()=>{
 const window={KokiClubsDom:{}};vm.runInNewContext(read('assets/sport/basket-academie.js'),{window});
 assert.equal(window.KokiBasket.points({made2:3,made3:2,ft:1}),13);
 assert.equal(window.KokiBasket.points({}),0);
});
test('chargement et séparation des écrans basket et football',()=>{
 assert.match(read('index.html'),/assets\/sport\/basket-academie\.js/);
 assert.match(read('index.html'),/assets\/sport\/academy-gestion\.js/);
 assert.match(read('assets/sport/club-space.js'),/\['Football','Basket-ball'\]/);
 assert.match(read('assets/sport/academy-gestion.js'),/dues:'Cotisations des joueurs'/);
 assert.match(read('assets/sport/club-space.js'),/c\.discipline==='Basket-ball'.*Table de marque/);
 assert.match(read('assets/business/runtime.mjs'),/rpc\('koki_basket'/);
 assert.match(read('assets/sport/clubs-public.js'),/basket\.standings/);
});

test('l’onglet Gestion appelle son écran pour les académies',()=>{
 const source=read('assets/sport/club-space.js');
 const match=source.match(/\(\{([^\n]+)\}\[onglet\]\)\(zone,c,recharger\)/);
 assert.ok(match,'Table des écrans introuvable');
 const calls=[];const context={tableau(){},joueurs(){},seances(){},matchs(){},publications(){},equipe(){},academie(){},gestionAcademie:(zone,c)=>calls.push(c.discipline)};
 const render=vm.runInNewContext('({'+match[1]+'})',context);
 for(const discipline of ['Football','Basket-ball']){assert.equal(typeof render.Gestion,'function');render.Gestion({}, {discipline});}
 assert.deepEqual(calls,['Football','Basket-ball']);
});

test('espacement et fiches de gestion sur mobile',()=>{
 const css=read('assets/sport/clubs.css'),ui=read('assets/sport/academy-gestion.js');
 assert.match(css,/\.kc-gestion-actions\s*\{[^}]*gap:\s*8px/);
 assert.match(css,/\.kc-gestion\s*\{[^}]*gap:\s*14px/);
 assert.match(ui,/kc-gestion-fiche/);
 assert.match(read('assets/sport/club-space.js'),/classList\.add\('kc-gestion'\)/);
});

test('export football partagé sur iPhone avec encodage CSV',async()=>{
 let shared;
 const window={KokiClubsDom:{}};
 const navigator={userAgent:'iPhone',canShare:()=>true,share:async data=>{shared=data.files[0];}};
 vm.runInNewContext(read('assets/sport/academy-gestion.js'),{window,navigator,File,Blob});
 const gestion=window.KokiAcademyGestion;
 assert.equal(gestion.nomCSV({discipline:'Football'},'finances'),'football-finances.csv');
 assert.equal(gestion.nomCSV({discipline:'Basket-ball'},'finances'),'basket-finances.csv');
 assert.equal(await gestion.csv('football-finances.csv',[['Libellé','Montant'],['=1+1',5000]]),'shared');
 assert.equal(shared.name,'football-finances.csv');
 const bytes=new Uint8Array(await shared.arrayBuffer());
 assert.deepEqual([...bytes.slice(0,3)],[239,187,191]);
 assert.equal(await shared.text(),'"Libellé";"Montant"\r\n"\'=1+1";"5000"');
});
