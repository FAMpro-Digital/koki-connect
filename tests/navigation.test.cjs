// Navigation façon application : étapes d'historique par page, retour du téléphone, Accueil, animations, toucher.
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
test('module de navigation chargé après les pages, avec sa feuille de style',()=>{
 const html=require('./_aide.cjs').accueil();
 assert.ok(html.indexOf('assets/portail/navigation.js')>html.indexOf('assets/portail/app.js'),'après les pages du portail');
 assert.match(html,/<link rel="stylesheet" href="assets\/portail\/fluidite\.css">/);
 new (require('node:vm').Script)(fs.readFileSync('assets/portail/navigation.js','utf8'));
});
test('retour du téléphone : page précédente restaurée ; Accueil : toutes les étapes remontées',()=>{
 const js=fs.readFileSync('assets/portail/navigation.js','utf8');
 assert.match(js,/history\.pushState = function \(etat, t, u\) \{ pas\+\+; return pousser\(\{ \.\.\.\(etat \|\| \{\}\), kokiPas: pas \}, t, u\); \}/,'chaque étape numérotée, y compris boutique et espace pro');
 assert.match(js,/window\.addEventListener\('popstate'/);assert.match(js,/vue\.replaceChildren\(\.\.\.etape\.noeuds\)/,'contenu de la page précédente réaffiché');
 assert.match(js,/history\.go\(-n\)/,'Accueil remonte toutes les étapes');assert.match(js,/window\.scrollTo\(0, etape\.scroll \|\| 0\)/,'position retrouvée');
 assert.match(js,/if \(cible >= pile\.length\) return;/,'retours internes laissés aux pages');
 for(const id of ['vue-transport','vue-commerce','vue-portail','vue-carte','vue-menu'])assert.ok(js.includes("'"+id+"'"),id);
});
test('fluidité : toucher immédiat, retour visuel, animations désactivables',()=>{
 const css=fs.readFileSync('assets/portail/fluidite.css','utf8');
 assert.match(css,/touch-action: manipulation/);assert.match(css,/-webkit-tap-highlight-color: transparent/);
 assert.match(css,/@keyframes koki-page-entree/);assert.match(css,/@keyframes koki-page-retour/);
 assert.match(css,/@media \(prefers-reduced-motion: reduce\)/);assert.match(css,/aria-current="page"/);
});

test('page ouverte en plein écran : barre Retour + titre, bannière et retours internes masqués, barre du bas conservée', () => {
  const nav = require('node:fs').readFileSync('assets/portail/navigation.js', 'utf8');
  const css = require('node:fs').readFileSync('assets/portail/fluidite.css', 'utf8');
  assert.match(nav, /document\.body\.classList\.toggle\('page-pleine', ouverte\); barre\.hidden = !ouverte; titreBarre\.textContent = titrePage\(\);/);
  assert.match(nav, /retourBarre\.onclick = \(\) => \{ if \(pile\.length\) history\.back\(\); else if/);
  assert.match(nav, /requestAnimationFrame\(\(\) => \{ if \(!document\.querySelector\('#vue-transport:not\(\[hidden\]\) \.tr-mode-placement'\)\) window\.scrollTo\(0, 0\); \}\);/);
  assert.match(css, /body\.page-pleine \.entete-koki, body\.page-pleine #portail-sync, body\.page-pleine \.search,\nbody\.page-pleine \.section > button\[data-clic="fermerOpportunites\(\)"\] \{ display: none !important; \}/);
  assert.doesNotMatch(css, /body\.page-pleine button\[data-clic="fermerOpportunites\(\)"\]/, 'le bouton Accueil de la barre du bas reste visible');
  assert.match(css, /\.barre-page \{ position: sticky; top: 0;/);
  assert.match(css, /background: #0b5a3c; border-bottom: 4px solid #f28c28;/, 'vert foncé et orange Koki Connect');
  assert.match(css, /\.barre-retour \{[^}]*background: #f28c28; color: #fff;/);
  assert.match(css, /\.barre-titre \{[^}]*color: #fff;/);
});

test('fluidité : plus aucun sélecteur [onclick] ; la règle ne vise que les boutons Retour enfants directs d’une section, pas la barre du bas', () => {
  const css = fs.readFileSync('assets/portail/fluidite.css', 'utf8');
  const index = fs.readFileSync('index.html', 'utf8');
  assert.doesNotMatch(css, /\[onclick/);
  assert.match(css, /\.section > button\[data-clic="fermerOpportunites\(\)"\]/);
  assert.match(index, /<button type="button" data-nav="accueil" data-clic="fermerOpportunites\(\)">/, 'le bouton Accueil du bas reste hors .section');
});

test('barre du bas : Sport ouvre le portail sportif, Transport reste accessible',()=>{
 const html=fs.readFileSync('index.html','utf8');
 const nav=fs.readFileSync('assets/portail/navigation.js','utf8');
 const barre=html.match(/<nav aria-label="Navigation principale">[^]*?<\/nav>/)[0];
 assert.deepEqual([...barre.matchAll(/data-nav="([^"]+)"/g)].map(m=>m[1]),['accueil','sport','boutique','activite','profil']);
 assert.match(barre,/data-nav="sport" data-clic="KokiPortail\.liste\(Sports &amp; ASC\)"/);
 assert.ok(html.includes('data-rubrique="Transport" data-clic="afficherTransport()"'));
 assert.ok(nav.includes("t === '⚽ Sport' ? 'sport'"));
 assert.match(nav,/ORDRE_ONGLETS = \['accueil', 'sport', 'boutique', 'activite', 'profil'\]/);
});
