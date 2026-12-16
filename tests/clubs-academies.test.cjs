// Clubs & Académies (site public) : contrat partagé, activation, branchement, sécurité de l'affichage.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const K=require('../assets/sport/clubs-contract.js');
// Même empreinte dans koki-connect-admin (src/clubs-contract.js) : le contrat doit rester IDENTIQUE.
const EMPREINTE='295c5a9744565344a0b60e8f60ec413c4bccdf1d8a2489697dfa171142a877aa';
test('contrat Clubs : identique dans l’administration',()=>{assert.equal(crypto.createHash('sha256').update(fs.readFileSync('assets/sport/clubs-contract.js')).digest('hex'),EMPREINTE);});
test('codes d’invitation : saisie tolérante, alphabet sans ambiguïté',()=>{
 assert.equal(K.normaliserCode(' abcde-fgh23 '),'ABCDEFGH23');assert.ok(K.codeValide('abcde-fgh23'));
 assert.ok(!K.codeValide('ABCDE-FGH2'),'trop court');assert.ok(!K.codeValide('ABCDE-FGHI0'),'I et 0 exclus');});
test('YouTube : identifiant extrait, autres sites refusés',()=>{
 for(const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ','https://youtu.be/dQw4w9WgXcQ?t=3','https://m.youtube.com/shorts/dQw4w9WgXcQ','dQw4w9WgXcQ'])assert.equal(K.youtubeId(u),'dQw4w9WgXcQ',u);
 for(const u of ['https://vimeo.com/123','https://evil.example/watch?v=dQw4w9WgXcQ','javascript:alert(1)',''])assert.equal(K.youtubeId(u),null,u);
 assert.equal(K.lienYoutube('dQw4w9WgXcQ'),'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');assert.equal(K.lienYoutube('<script>'),null);});
test('résultats : score et issue du point de vue de l’académie',()=>{
 const m={statut:'Terminé',domicile:'KAF',exterieur:'ASC',score_domicile:3,score_exterieur:1};
 assert.equal(K.scoreTexte(m),'3 – 1');assert.equal(K.issue(m,'KAF'),'Victoire');assert.equal(K.issue(m,'ASC'),'Défaite');assert.equal(K.issue({...m,score_exterieur:3},'KAF'),'Nul');
 assert.equal(K.issue({...m,statut:'À venir'},'KAF'),null);assert.equal(K.scoreTexte({score_domicile:null}),'–');});
test('partage et WhatsApp : liens encodés',()=>{
 assert.equal(K.lienPartage('https://koki.example/','koki-academie-foot'),'https://koki.example/?academie=koki-academie-foot');
 assert.match(K.lienWhatsapp('Bonjour & bienvenue','77 287 52 52'),/^https:\/\/wa\.me\/221772875252\?text=Bonjour%20%26%20bienvenue$/);
 assert.match(K.messageInvitation('KAF','entraineur','ABCDE-FGH23'),/Entraîneur.*ABCDE-FGH23.*72 heures/);});
test('erreurs techniques jamais affichées telles quelles',()=>{
 assert.equal(K.messageErreur(Error('new row for relation "players" violates check constraint')),'Informations invalides ou déjà enregistrées. Vérifiez la saisie.');
 assert.equal(K.messageErreur(Error('Catégorie invalide')),'Catégorie invalide');});
test('dates : saisie locale ↔ ISO',()=>{const iso=K.versIso('2026-12-05T09:30');assert.ok(iso.endsWith('Z'));assert.equal(K.versSaisie(iso),'2026-12-05T09:30');assert.equal(K.versIso(''),null);});
test('activation : module piloté par modules.clubs (activé le 20/11/2026)',async()=>{
 const c=JSON.parse(fs.readFileSync('assets/business/config.json','utf8'));assert.equal(c.modules?.clubs,true,'Clubs & Académies activé en production sur autorisation du 20/11/2026');
 const rt=fs.readFileSync('assets/business/runtime.mjs','utf8');
 assert.match(rt,/export function clubsActif\(flags\)\{return flags\?\.enabled===true&&flags\?\.modules\?\.clubs===true;\}/);
 assert.match(rt,/clubs:clubsActif\(flags\)/);assert.match(rt,/window\.KokiClubsAPI=Object\.freeze\(\{/);
 assert.doesNotMatch(rt,/window\.KokiSport=/,'ne remplace pas le module Sports & ASC existant');
 assert.match(rt,/db\.rpc\('koki_sport',\{command,input\}\)/);assert.match(rt,/db\.rpc\('koki_sport_public',\{command,input\}\)/);
 assert.match(rt,/from\('koki-sport'\)\.upload\(path,f,\{contentType:f\.type,upsert:false\}\)/);assert.match(rt,/const r=await processImage\(file,progress\)/,'photo réencodée (EXIF supprimé)');});
test('branchement : scripts après Sports, onglet conditionnel, feuille à la demande',()=>{
 const html=fs.readFileSync('index.html','utf8'),sp=fs.readFileSync('assets/portail/sport.js','utf8');
 const i=f=>html.indexOf('src="assets/'+f+'"');assert.ok(i('portail/sport.js')<i('sport/clubs-contract.js')&&i('sport/clubs-contract.js')<i('sport/clubs-public.js')&&i('sport/clubs-public.js')<i('sport/club-space.js'));
 assert.doesNotMatch(html,/clubs\.css/);assert.match(fs.readFileSync('assets/sport/clubs-public.js','utf8'),/l\.href='assets\/sport\/clubs\.css'/,'feuille chargée seulement si le module est actif');
 assert.match(sp,/\.\.\.\(window\.KokiClubs\?\.visible\?\[\['Académies','🎓'\]\]:\[\]\)/);assert.match(sp,/window\.KokiSport=Object\.freeze\(\{accueil,equipe,match\}\)/);});
test('affichage sûr : pas d’innerHTML, liens externes protégés, iframe YouTube seulement',()=>{
 for(const f of ['assets/sport/clubs-public.js','assets/sport/club-space.js','assets/sport/clubs-contract.js','assets/sport/clubs-dom.js']){const s=fs.readFileSync(f,'utf8');
  assert.doesNotMatch(s,/innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function/,f);
  for(const m of s.matchAll(/target='_blank'/g))assert.match(s.slice(m.index,m.index+40),/rel='noopener'/,f);}
 const pub=fs.readFileSync('assets/sport/clubs-public.js','utf8');assert.match(pub,/fr\.src=K\.lienYoutube\(m\.youtube_id\)/);
 assert.doesNotMatch(pub,/annee_naissance|representants|telephone_parent/,'la page publique n’utilise aucun champ privé');});
test('déploiement : branche non déployable',()=>{assert.equal(JSON.parse(fs.readFileSync('vercel.json','utf8')).git.deploymentEnabled['develop/clubs-academies'],false);});
test('fiche joueur : photo affichée (lien signé), ajout dès la création, remplacement et retrait',()=>{
 const s=fs.readFileSync('assets/sport/club-space.js','utf8');
 assert.match(s,/function avatarJoueur\(p,url,taille='m'\)/);
 assert.match(s,/api\(\)\.urls\(\[p\.photo_path\]\)/,'la fiche demande un lien signé pour la photo');
 assert.match(s,/api\(\)\.urls\(xs\.map\(x=>x\.photo_path\)\)/,'la liste affiche les vignettes');
 assert.match(s,/\['numero','Numéro de maillot','number',\{min:0\}\],CHAMP_PHOTO\]/,'photo proposée dès l’ajout du joueur');
 assert.match(s,/photo_path:''/,'retrait de la photo possible');
 assert.match(fs.readFileSync('assets/sport/clubs.css','utf8'),/\.kc-avatar-joueur \{[^}]*background/);
});
test('affichage public d’un joueur : décidé par le responsable, sans date ni forme d’accord à saisir',()=>{
 const s=fs.readFileSync('assets/sport/club-space.js','utf8');
 assert.match(s,/details\('👁️ Affichage public/);
 assert.doesNotMatch(s,/recueilli_le|Autorisations parentales|Forme de l’accord/,'plus de circuit d’autorisation parentale');
 assert.match(s,/api\(\)\.api\('consent_save',\{player_id:p\.id,revision:cs\.revision,nom_public:v\.nom_public,photo:v\.photo,video:v\.video,stats:v\.stats\}\)/);
 assert.match(s,/Ne plus afficher ce joueur/);
});
test('retour : une seule étape d’historique par écran (titre jamais renommé après chargement)',()=>{
 for(const f of ['assets/sport/club-space.js','assets/sport/clubs-public.js']){const s=fs.readFileSync(f,'utf8');
  assert.doesNotMatch(s,/\$\('portail-titre'\)\.textContent\s*=/,f+' ne doit pas renommer le titre (2e étape d’historique)');}
 const cs=fs.readFileSync('assets/sport/club-space.js','utf8');
 assert.match(cs,/function retourListe\(\)\{if\(window\.KokiNavigation\?\.profondeur\(\)>0\)\{history\.back\(\);return;\}if\(modificationsEnAttente\(\)&&!confirm\(MSG_NON_ENREGISTRE\)\)return;ouvrir\(\);\}/);
  assert.match(fs.readFileSync('assets/portail/navigation.js','utf8'), /window\.KokiGardes/);
 assert.match(fs.readFileSync('assets/sport/clubs-public.js','utf8'),/sp-logo sp-logo-m kc-avatar-joueur'\);if\(u\)\{const i=n\('img'\);i\.src=u;i\.alt='';av\.append\(i\);\}else av\.append\(n\('span',K\.initiales\(s\.prenom/,'initiales des encadrants visibles');
});
test('audit : résultat de match sans comparaison de noms, signalement sans prompt()',()=>{
 const pub=fs.readFileSync('assets/sport/clubs-public.js','utf8');
 assert.match(pub,/K\.issueMatch\(m\)/,'badge calculé à partir du côté de l’académie');
 assert.doesNotMatch(pub,/K\.issue\(m,c\.nom\)/,'plus de comparaison par nom d’équipe');
 assert.doesNotMatch(pub,/prompt\(/,'signalement : fenêtre dédiée, pas de prompt()');
 const m={statut:'Terminé',competition_id:'x',domicile:'KAF',exterieur:'KAF',score_domicile:2,score_exterieur:0,a_domicile:true};
 assert.equal(K.issueMatch({...m,cote:'e'}),'Défaite','côté fourni par le serveur');
 assert.equal(K.issueMatch(m),null,'en compétition sans côté : aucun badge plutôt qu’un résultat faux');
 assert.equal(K.issueMatch({statut:'Terminé',competition_id:null,a_domicile:false,score_domicile:1,score_exterieur:0}),'Défaite');
 assert.equal(K.issueMatch({statut:'Terminé',competition_id:null,a_domicile:true,score_domicile:1,score_exterieur:1}),'Nul');});
test('audit : helpers communs chargés avant le site public et l’espace académie',()=>{
 const html=fs.readFileSync('index.html','utf8');const i=f=>html.indexOf('src="assets/sport/'+f+'"');
 assert.ok(i('clubs-dom.js')>i('clubs-contract.js')&&i('clubs-dom.js')<i('clubs-public.js'));
 assert.match(fs.readFileSync('assets/sport/club-space.js','utf8'),/window\.KokiClubsDom/);});
test('gardiens : titulaire et arrêts par match, staff seulement, jamais dans la page publique',()=>{
 const s=fs.readFileSync('assets/sport/club-space.js','utf8'),pub=fs.readFileSync('assets/sport/clubs-public.js','utf8');
 for(const cmd of ['gardien_save','gardien_delete','gardiens_list'])assert.match(s,new RegExp("'"+cmd+"'"),cmd);
 assert.match(s,/Ces statistiques restent privées/);
 assert.doesNotMatch(pub,/gardien|arrets|buts_encaisses/,'aucune statistique gardien sur la page publique');});

test('retour : les onglets de Mon espace académie ont leur propre étape d’historique',()=>{const s=fs.readFileSync('assets/sport/club-space.js','utf8');assert.match(s,/kokiOnglet/);assert.match(s,/function allerOnglet/);});

// Corrections d'accueil et d'accessibilité : visionneuse, signalement, couverture, « À la une », onglets ARIA.
test('académie : styles de la visionneuse limités au bouton de fermeture, fenêtre de signalement séparée', () => {
  const css = fs.readFileSync('assets/sport/clubs.css', 'utf8');
  const pub = fs.readFileSync('assets/sport/clubs-public.js', 'utf8');
  assert.doesNotMatch(css, /\.kc-photo-ecran button\b/, 'la règle ne doit plus viser tous les boutons');
  assert.match(css, /\.kc-photo-ecran \.kc-photo-fermer \{/);
  assert.match(pub, /fenetre\.className='kc-signalement';/);
  assert.match(css, /\.kc-signalement \{/);
});

test('académie : couverture, « À la une », état vide et focus rendu après la visionneuse', () => {
  const pub = fs.readFileSync('assets/sport/clubs-public.js', 'utf8');
  assert.doesNotMatch(pub, /kc-couverture/);
  assert.match(pub, /À la une/);
  assert.match(pub, /Cette académie n’a pas encore publié de contenu/);
  assert.match(pub, /declencheur\.focus\(\)/);
  assert.doesNotMatch(pub, /innerHTML/);
});

test('académie : onglets de l’espace relié à leur panneau (ARIA)', () => {
  const s = fs.readFileSync('assets/sport/club-space.js', 'utf8');
  assert.match(s, /zone\.setAttribute\('role','tabpanel'\)/);
  assert.match(s, /aria-controls','kc-zone'/);
  assert.match(s, /zone\.setAttribute\('aria-labelledby',t\.id\)/);
});

test('académie : en-tête d’origine, logo à côté du nom (sans panneau blanc)', () => {
  const pub = fs.readFileSync('assets/sport/clubs-public.js', 'utf8');
  assert.match(pub, /n\('div',undefined,'kc-hero-ligne'\)|kc-hero-ligne/);
  assert.match(pub, /h\.append\(logo\(c,urls,'l'\),ht\)/);
});

test('entraînements : modification d’une séance par session_save (id + révision)', () => {
  const s = fs.readFileSync('assets/sport/club-space.js', 'utf8');
  assert.match(s, /session_save',\{id:s\.id,revision:s\.revision,club_id:c\.id/);
  assert.match(s, /Modifier cet entraînement/);
});

test('publications : photo jointe directement à une nouvelle publication', () => {
  const s = fs.readFileSync('assets/sport/club-space.js', 'utf8');
  assert.match(s, /\['photo','Photo \(facultatif\)','file'/);
  assert.match(s, /media_add',\{club_id:c\.id,post_id:r\.id,type:'photo'/);
  assert.match(s, /const \{photo,legende_photo,contient_mineurs,joueurs,\.\.\.publication\}=v;/);
});

test('publications : suppression d’un brouillon (post_delete, définitive, réservée aux brouillons)', () => {
  const s = fs.readFileSync('assets/sport/club-space.js', 'utf8');
  assert.match(s, /if\(p\.statut==='brouillon'\)a\.append\(b\('🗑️ Supprimer ce brouillon'/);
  assert.match(s, /api\(\)\.api\('post_delete',\{id:p\.id,revision:p\.revision\}\)/);
});

test('académie : après enregistrement, la fiche se referme et affiche les informations', () => {
  const s = fs.readFileSync('assets/sport/club-space.js', 'utf8');
  assert.match(s, /function resumeAcademie\(z,c,fiche\)/);
  assert.match(s, /details\('✏️ Modifier la page publique',fiche\)/);
  assert.match(s, /resumeAcademie\(z,c,fiche\);/);
});

test('galerie plein écran : défilement par flèches, balayage et compteur ; mouvement réduit respecté', () => {
  const pub = fs.readFileSync('assets/sport/clubs-public.js', 'utf8');
  const css = fs.readFileSync('assets/sport/clubs.css', 'utf8');
  assert.match(pub, /ArrowRight/);
  assert.match(pub, /touchend/);
  assert.match(pub, /kc-photo-compteur/);
  assert.match(css, /prefers-reduced-motion: no-preference/);
});

test('navigation académies : formulaires non enregistrés protégés, panneau mobile, vitrine et focus visible', () => {
  const s = fs.readFileSync('assets/sport/club-space.js', 'utf8');
  const pub = fs.readFileSync('assets/sport/clubs-public.js', 'utf8');
  const css = fs.readFileSync('assets/sport/clubs.css', 'utf8');
  assert.match(s, /modificationsEnAttente\(\)&&!confirm\(MSG_NON_ENREGISTRE\)/);
  assert.match(s, /addEventListener\('beforeunload'/);
  assert.match(s, /f\.dataset\.modifie='1'/);
  assert.match(pub, /function vitrine\(club,urls\)/);
  assert.match(css, /\.kc-carte-vitrine/);
  assert.match(css, /@media \(max-width: 640px\)\s*\{\s*\.kc-signalement/);
  assert.match(css, /:focus-visible/);
});

test("académies : un seul chargement de page à la fois (pas de double ouverture)", () => {
  const pub = fs.readFileSync('assets/sport/clubs-public.js','utf8');
  assert.match(pub, /if\(state\.ouvertureEnCours\)return Promise\.resolve\(\);/);
  assert.match(pub, /\.finally\(\(\)=>\{state\.ouvertureEnCours=false;\}\)/);
});

test("académies : la carte de la liste est un vrai lien partageable", () => {
  const pub = fs.readFileSync('assets/sport/clubs-public.js','utf8');
  assert.match(pub, /n\('a',undefined,'kc-carte kc-carte-vitrine'\)/);
  assert.match(pub, /card\.href='\?academie='\+encodeURIComponent\(c\.slug\)/);
  assert.match(pub, /e\.metaKey\|\|e\.ctrlKey/);
});

test("académies : onglets lisibles sur téléphone (grille de 3) et actions en lignes comme l'aperçu validé", () => {
  const css = fs.readFileSync('assets/sport/clubs.css','utf8');
  assert.match(css, /@media \(max-width: 640px\)\s*\{[^}]*\.kc-onglets\s*\{[^}]*repeat\(3, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(css, /\.kc-actions a, \.kc-actions button \{ width: 100%/);
  assert.match(css, /\.kc-actions \{ display: flex; flex-wrap: wrap;/);
});

test("académies : jusqu'à trois couleurs (fond principal, deux accents)", () => {
  const space = fs.readFileSync('assets/sport/club-space.js','utf8');
  const pub = fs.readFileSync('assets/sport/clubs-public.js','utf8');
  assert.match(space, /couleurs:\[couleur1,couleur2,couleur3\]/);
  assert.match(space, /\['couleur3','Accent 2','color'/);
  assert.match(pub, /function degrade\(couleurs\)/);
  assert.match(pub, /80% 100%\)'/);
});
