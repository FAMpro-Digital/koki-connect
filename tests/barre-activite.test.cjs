// Barre du bas : Accueil, Sport, Boutique, Activité, Profil ; page Activité.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=require('./_aide.cjs').accueil(),nav=fs.readFileSync('assets/portail/navigation.js','utf8'),act=fs.readFileSync('assets/portail/activite.js','utf8'),rt=fs.readFileSync('assets/business/runtime.mjs','utf8');
test('barre du bas : 5 onglets utiles, plus de Carte / Publier / Favoris',()=>{
 const barre=html.slice(html.indexOf('<nav aria-label="Navigation principale">'),html.indexOf('</nav>',html.indexOf('<nav aria-label="Navigation principale">')));
 assert.deepEqual([...barre.matchAll(/data-nav="([a-z]+)"/g)].map(m=>m[1]),['accueil','sport','boutique','activite','profil']);
 assert.match(barre,/data-clic="KokiPortail\.liste\(Sports &amp; ASC\)"/);assert.match(barre,/data-clic="afficherCommerce\(\)"/);assert.match(barre,/data-clic="KokiActivite\.ouvrir\(\)"/);
 assert.doesNotMatch(barre,/Publier|Favoris|afficherCarte/);
 assert.match(html,/data-clic="afficherCarte\(\)"/,'la carte reste accessible depuis l’accueil');
 assert.doesNotMatch(html,/KokiPortail\.admin\(\)/,'pas de lien d’administration dans l’app publique (accès direct à l’admin)');
});
test('onglet actif : Activité couvre favoris, livres et notifications',()=>{
 assert.match(nav,/courante === 'vue-notifications' \|\| \(courante === 'vue-portail' && \/\^\(Activité\|Favoris\|📥 Mes livres\)\/\.test\(t\)\) \? 'activite'/);
 assert.match(nav,/const actif = b\.dataset\.nav === onglet;/);
});
test('Activité : course en cours, commandes, demandes du compte connecté ; raccourcis hors connexion',()=>{
 assert.match(rt,/const uid=api\.user\?\.id,lire=async k=>\{try\{return \(await api\.history\(k\)\)\.filter\(r=>r\.client_id===uid\);\}catch\{return \[\];\}\};/);
 assert.match(rt,/window\.KokiBusiness=\{show,catalogueRecherche,apercuCommerces,ouvrirFiche,activite,/);
 assert.match(act,/if\(!a\.connecte\)/);assert.match(act,/KokiBibliotheque\.mesLivres\(\)/);assert.match(act,/KokiPortail\.favoris\(\)/);assert.match(act,/afficherNotifications\(\)/);
 assert.doesNotMatch(act,/innerHTML/);
 assert.ok(html.indexOf('assets/portail/activite.js')>html.indexOf('assets/portail/app.js"'));
});
test('glisser pour changer d’onglet : ordre de la barre, jamais sur la carte, les rayons, les champs ni les bords',()=>{
 assert.match(nav,/const ORDRE_ONGLETS = \['accueil', 'sport', 'boutique', 'activite', 'profil'\];/);
 assert.match(nav,/x\.matches\('input, select, textarea, \.leaflet-container, \[data-sans-glisser\], \.tr-carte-zone'\)/);
 assert.match(nav,/if \(\/\(auto\|scroll\)\/\.test\(st\.overflowX\) && x\.scrollWidth > x\.clientWidth \+ 4\) return true;/);
 assert.match(nav,/if \(t\.clientX < 24 \|\| t\.clientX > window\.innerWidth - 24/);
 assert.match(nav,/if \(Math\.abs\(dx\) < 70 \|\| Math\.abs\(dx\) < Math\.abs\(dy\) \* 1\.8 \|\| duree > 700\) return;/);
 assert.match(nav,/\{ passive: true \}/,'défilement vertical jamais bloqué');
});
