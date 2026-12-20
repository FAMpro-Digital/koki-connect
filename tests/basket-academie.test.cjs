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
