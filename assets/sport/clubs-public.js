// Clubs & Académies — pages publiques (onglet « Académies » de la rubrique Sport, page d'une académie).
// Lecture : RPC koki_sport_public (visiteurs). Le serveur ne renvoie que les académies actives et, pour les joueurs,
// uniquement ce que le responsable de l’académie a choisi d’afficher. Suivre / signaler : compte connecté (RPC koki_sport).
// Module masqué tant que config.json › modules.clubs ne vaut pas true.
(function(){'use strict';
const K=window.KokiClubsContract;
const {n,b,jour,heure}=window.KokiClubsDom;
const state={visible:false,generation:0};
const api=()=>window.KokiClubsAPI;
function erreur(box,e,retry){box.replaceChildren(n('p',K.messageErreur(e),'portail-note'));if(retry)box.append(b('Réessayer',retry));}

// Galerie plein écran : toutes les photos visibles de la page, défilement par flèches, boutons ou balayage.
function agrandirPhoto(img){
 const declencheur=document.activeElement;
 const photos=[...document.querySelectorAll('.kc-media img, .kc-hero-visuel img')].filter(i=>i.getAttribute('src')&&!i.hidden);
 let index=Math.max(0,photos.indexOf(img));
 const dialog=document.createElement('dialog');dialog.className='kc-photo-ecran';dialog.setAttribute('aria-label','Photos en plein écran');
 const image=n('img');const compteur=n('p','','kc-photo-compteur');compteur.setAttribute('aria-live','polite');
 const close=b('×',()=>dialog.close(),'kc-photo-fermer');close.setAttribute('aria-label','Fermer la photo');
 const precedente=b('‹',()=>aller(-1),'kc-photo-nav kc-photo-precedente');precedente.setAttribute('aria-label','Photo précédente');
 const suivante=b('›',()=>aller(1),'kc-photo-nav kc-photo-suivante');suivante.setAttribute('aria-label','Photo suivante');
 function afficher(){const src=photos[index];if(!src)return;image.src=src.currentSrc||src.src;image.alt=src.alt||'Photo de l’académie';
  compteur.textContent=(index+1)+' / '+photos.length;const multi=photos.length>1;precedente.hidden=suivante.hidden=!multi;}
 function aller(pas){if(photos.length<2)return;index=(index+pas+photos.length)%photos.length;afficher();}
 dialog.append(close,precedente,image,suivante,compteur);
 dialog.addEventListener('keydown',e=>{if(e.key==='ArrowRight')aller(1);else if(e.key==='ArrowLeft')aller(-1);});
 // Balayage tactile : un geste horizontal franc change de photo ; un geste vertical ne fait rien.
 let debut=null;
 dialog.addEventListener('touchstart',e=>{debut=e.touches[0].clientX;},{passive:true});
 dialog.addEventListener('touchend',e=>{if(debut===null)return;const dx=e.changedTouches[0].clientX-debut;debut=null;if(Math.abs(dx)>50)aller(dx<0?1:-1);},{passive:true});
 // Le focus revient au bouton qui a ouvert la photo : la page reste exactement où elle était.
 dialog.addEventListener('close',()=>{dialog.remove();if(declencheur&&declencheur.isConnected)declencheur.focus();});
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
 document.body.append(dialog);afficher();dialog.showModal();close.focus();
}
// Vitrine de l'accueil : grand panneau aux couleurs du club, logo entier (sans recadrage) ou initiales.
// Fond principal, puis un ou deux accents en bandes diagonales dans le coin.
function degrade(couleurs){const [c1,c2,c3]=couleurs&&couleurs.length?couleurs:['#087a3d'];if(!c2)return c1;if(!c3)return 'linear-gradient(135deg,'+c1+' 0 55%,'+c2+' 55% 100%)';return 'linear-gradient(135deg,'+c1+' 0 58%,'+c2+' 58% 80%,'+c3+' 80% 100%)';}
function vitrine(club,urls){
 const v=n('span',undefined,'kc-vitrine');v.style.background=degrade(club.couleurs);
 if(!club.logo_path){v.append(n('span',K.initiales(club.nom),'kc-vitrine-initiales'));return v;}
 const u=urls.get(club.logo_path);const img=n('img');img.alt='Logo de '+club.nom;img.loading='lazy';img.decoding='async';img.dataset.photoPath=club.logo_path;img.hidden=!u;if(!u)img.style.display='none';if(u)img.src=u;
 v.append(img);return v;
}
function logo(club,urls,taille='m'){
 const l=n('span',undefined,'sp-logo sp-logo-'+taille);const u=club.logo_path&&urls.get(club.logo_path);
 l.style.background=degrade(club.couleurs);
 const initials=n('span',K.initiales(club.nom));if(u)initials.hidden=true;l.append(initials);
 if(club.logo_path){const img=n('img');img.alt='';img.loading='lazy';img.decoding='async';img.hidden=!u;if(!u)img.style.display='none';img.dataset.photoPath=club.logo_path;if(u)img.src=u;img.addEventListener('load',()=>initials.remove());l.append(img);}
 return l;
}

// ───── Onglet « Académies » (liste) ─────
function vue(){
 const box=n('div',undefined,'kc-liste');const g=++state.generation;
 const entete=n('div',undefined,'kc-entete');entete.append(n('p','Les académies et clubs de Koki gèrent ici leurs équipes, matchs et actualités.','portail-meta'),
  b('🎓 Mon espace académie',()=>window.KokiClubSpace?.ouvrir(),'sp-bouton sp-bouton-clair'));
 const zone=n('div');zone.append(n('p','Chargement…','portail-meta koki-chargement'));box.append(entete,zone);
 (async()=>{try{const clubs=await api().lecture('clubs');if(g!==state.generation)return;
   const urlsPromise=api().urls(clubs.map(c=>c.logo_path)).catch(()=>new Map());const urls=new Map();zone.replaceChildren();
   if(!clubs.length){zone.append(n('p','Aucune académie n’est encore publiée.','portail-note'));return;}
   const l=n('div',undefined,'sp-liste');
   for(const c of clubs){const card=n('a',undefined,'kc-carte kc-carte-vitrine');card.href='?academie='+encodeURIComponent(c.slug);card.onclick=e=>{if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();page(c.slug);};card.append(vitrine(c,urls));const t=n('span',undefined,'kc-carte-texte');
    t.append(n('strong',c.nom),n('span',[c.type,c.discipline,c.localite].filter(Boolean).join(' · '),'kc-meta'));if(c.resume)t.append(n('span',c.resume,'kc-resume'));
    t.append(n('span','👥 '+c.abonnes+' abonné'+(c.abonnes>1?'s':''),'kc-meta'));card.append(t);l.append(card);}
   zone.append(l);urlsPromise.then(us=>{if(g!==state.generation)return;for(const img of zone.querySelectorAll('img[data-photo-path]')){const url=us.get(img.dataset.photoPath);if(url){img.src=url;img.hidden=false;img.style.display='';}}});
  }catch(e){if(g===state.generation)erreur(zone,e,()=>zone.replaceWith(vue()));}})();
 return box;
}

// ───── Page d'une académie ─────
// Un seul chargement à la fois : un double appui n'ouvre pas deux fois la page de l'académie.
function page(slug){if(state.ouvertureEnCours)return Promise.resolve();state.ouvertureEnCours=true;return chargerPage(slug).finally(()=>{state.ouvertureEnCours=false;});}
async function chargerPage(slug){
 const g=++state.generation;const box=KokiPortail.ouvrir('🎓 Académie');box.append(n('p','Chargement…','portail-meta koki-chargement'));
 let c;try{c=await api().lecture('club',{slug});}catch(e){if(g===state.generation)erreur(box,e,()=>page(slug));return;}
 if(g!==state.generation)return;
 let basket=null;if(c.discipline==='Basket-ball'){try{basket=await api().basket('public',{club_id:c.id});}catch{basket={games:[],standings:{}};}for(const co of c.competitions)co.classement=basket.standings?.[co.id]||[];}
 if(g!==state.generation)return;
 // Chemins vides (null) retirés : le lien signé n'est demandé que pour de vraies images.
 const chemins=[c.logo_path,...c.encadrement.map(s=>s.photo_path),...c.joueurs.map(j=>j.photo_path),...c.galerie.map(m=>m.storage_path),...c.publications.flatMap(p=>p.medias.map(m=>m.storage_path))].filter(Boolean);
 const urlsPromise=api().urls(chemins).catch(()=>new Map());const urls=new Map();if(g!==state.generation)return;
 box.replaceChildren(); // titre « 🎓 Académie » conservé : le renommer créerait une 2e étape d'historique
 // En-tête
 const hero=n('section',undefined,'sp-hero kc-hero');
 const ht=n('div');
 ht.append(n('p',[c.type,c.discipline].join(' · ').toUpperCase(),'sp-hero-sur'),n('h3',c.nom,'sp-hero-titre'),n('p',['📍 '+(c.localite||'Koki'),c.adresse].filter(Boolean).join(' · '),'sp-hero-texte'));
 const h=n('div',undefined,'kc-hero-ligne');h.append(logo(c,urls,'l'),ht);hero.append(h);
 const actions=n('div',undefined,'kc-actions');
 const suivre=b(c.je_suis?'✓ Abonné':'＋ Suivre',async()=>{suivre.disabled=true;try{if(!await api().session()){if(confirm('Connectez-vous pour suivre cette académie et recevoir ses actualités. Ouvrir la connexion ?'))KokiPortail.profil();return;}
   const r=await api().api(c.je_suis?'unfollow':'follow',{club_id:c.id});c.je_suis=r.suivi;c.abonnes+=r.suivi?1:-1;suivre.textContent=c.je_suis?'✓ Abonné':'＋ Suivre';compteur.textContent='👥 '+c.abonnes+' abonné'+(c.abonnes>1?'s':'');}
  catch(e){alert(K.messageErreur(e));}finally{suivre.disabled=false;}},'sp-bouton');
 const compteur=n('span','👥 '+c.abonnes+' abonné'+(c.abonnes>1?'s':''),'kc-meta kc-meta-clair');
 const url=K.lienPartage((/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)?location.origin:'https://www.kokiconnect.com'),c.slug);
 const partager=n('a','Partager sur WhatsApp','sp-bouton sp-bouton-clair');partager.href=K.lienWhatsapp(K.messageWhatsapp(c,url));partager.target='_blank';partager.rel='noopener';
 actions.append(suivre,partager);
 if(c.telephone){const a=n('a','📞 Appeler','sp-bouton sp-bouton-clair');a.href='tel:'+c.telephone.replace(/[^+0-9]/g,'');actions.append(a);}
 if(c.whatsapp){const a=n('a','💬 WhatsApp','sp-bouton sp-bouton-clair');a.href=K.lienWhatsapp('Bonjour '+c.nom+',',c.whatsapp);a.target='_blank';a.rel='noopener';actions.append(a);}
 hero.append(compteur,actions);box.append(hero);

 const section=(titre,...contenu)=>{const s=n('section',undefined,'kc-section');s.append(n('h3',titre,'sp-titre'),...contenu);box.append(s);return s;};
 const une=section('À la une');
 if(c.presentation)section('Présentation',n('p',c.presentation,'kc-texte'));
 if(c.historique)section('Notre histoire',n('p',c.historique,'kc-texte'));
 if(c.activites)section('Nos activités',n('p',c.activites,'kc-texte'));
 if(c.categories.length){const ul=n('div',undefined,'kc-puces');for(const k of c.categories)ul.append(n('span',k.nom+(k.effectif?' · '+k.effectif+' joueur'+(k.effectif>1?'s':''):''),'kc-puce'));section('Catégories',ul);}
 if(c.encadrement.length){const l=n('div',undefined,'kc-personnes');for(const s of c.encadrement){const p=n('div',undefined,'kc-personne');const u=s.photo_path&&urls.get(s.photo_path);
   const av=n('span',undefined,'sp-logo sp-logo-m kc-avatar-joueur');if(u){const i=n('img');i.src=u;i.alt='';av.append(i);}else av.append(n('span',K.initiales(s.prenom+' '+s.nom)));
   if(s.photo_path){const i=av.querySelector('img');if(i){i.loading='lazy';i.decoding='async';i.dataset.photoPath=s.photo_path;}else{const attente=n('img');attente.alt='';attente.loading='lazy';attente.decoding='async';attente.hidden=true;attente.style.display='none';attente.dataset.photoPath=s.photo_path;attente.addEventListener('load',()=>av.querySelector('span')?.remove());av.append(attente);}}
   p.append(av,n('strong',s.prenom+' '+s.nom),n('span',s.fonction,'kc-meta'));l.append(p);}section('Encadrement',l);}
 // Matchs
 const avenir=c.matchs.filter(m=>['À venir','En direct','Reporté'].includes(m.statut)).reverse(),termines=c.matchs.filter(m=>m.statut==='Terminé');
 const cartesBasket=new Map(),cartesFootball=new Map();
 const carte=m=>{const a=n('article',undefined,'kc-match');const r=K.issueMatch(m);
  a.append(n('p',[m.categorie,m.competition,m.journee].filter(Boolean).join(' · '),'kc-meta'),n('p',m.domicile+'  '+K.scoreTexte(m)+'  '+m.exterieur,'kc-score'),
   n('p',jour(m.date_match)+' · '+heure(m.date_match)+(m.lieu?' · '+m.lieu:'')+(m.statut!=='Terminé'?' · '+m.statut:''),'kc-meta kc-match-status'));if(r)a.append(n('span',r,'kc-issue kc-issue-'+r.toLowerCase()));if(c.discipline==='Football'){if(window.KokiFootballMatchDetail){a.classList.add('kc-match-clickable');const lien=b('Voir le match →',()=>window.KokiFootballMatchDetail.open(c.id,m,lien),'kc-match-open');lien.setAttribute('aria-label','Voir le match '+m.domicile+' – '+m.exterieur);a.append(lien);}if(!cartesFootball.has(m.id))cartesFootball.set(m.id,[]);cartesFootball.get(m.id).push(a);}if(basket){if(!cartesBasket.has(m.id))cartesBasket.set(m.id,[]);cartesBasket.get(m.id).push(a);}const bg=basket?.games?.find(x=>x.match_id===m.id);if(bg){a.append(n('p',bg.forfeit?'Forfait':bg.periods.map((p,i)=>'P'+(i+1)+' '+p.home+'–'+p.away).join(' · '),'kc-meta'));if(m.statut==='En direct')a.append(n('p','Période '+bg.current_period+' · '+bg.clock_seconds+' s restantes','kc-meta'));}return a;};
 // À la une : prochain match et dernier résultat (données déjà chargées, aucune requête de plus).
 if(avenir[0]||termines[0]){une.classList.add('kc-une');if(avenir[0])une.append(n('p','Prochain match','kc-meta'),carte(avenir[0]));if(termines[0])une.append(n('p','Dernier résultat','kc-meta'),carte(termines[0]));}else une.remove();
 if(avenir.length){const l=n('div',undefined,'sp-liste');avenir.slice(0,6).forEach(m=>l.append(carte(m)));section('Prochains matchs',l);}
 if(termines.length){const l=n('div',undefined,'sp-liste');termines.slice(0,10).forEach(m=>l.append(carte(m)));section('Résultats',l);}
 if(c.discipline==='Football'&&cartesFootball.size&&window.KokiFootballClock)window.KokiFootballClock.watch(hero,c.id,cartesFootball,c.matchs);
 if(basket&&cartesBasket.size){const liveInfo=n('p','Scores basket actualisés automatiquement.','kc-meta');liveInfo.setAttribute('role','status');hero.append(liveInfo);
  const timer=setInterval(async()=>{if(!hero.isConnected){clearInterval(timer);return;}if(document.hidden)return;
   try{const r=await api().basket('live',{club_id:c.id});for(const game of r.games||[]){const m=c.matchs.find(x=>x.id===game.match_id);if(!m)continue;
     m.score_domicile=game.score_home;m.score_exterieur=game.score_away;m.statut=game.statut;
     for(const card of cartesBasket.get(m.id)||[]){const score=card.querySelector('.kc-score');if(score)score.textContent=m.domicile+'  '+K.scoreTexte(m)+'  '+m.exterieur;
      let clock=card.querySelector('.basket-live-clock');if(!clock){clock=n('p',undefined,'kc-meta basket-live-clock');card.append(clock);}
      clock.textContent=game.statut==='En direct'?'En direct · Période '+game.current_period+' · '+game.clock_seconds+' s restantes':game.statut==='Terminé'?'Terminé':'';}}
    liveInfo.textContent='Scores actualisés.';}catch{liveInfo.textContent='Connexion interrompue. Derniers scores affichés.';}
  },20000);}
 for(const co of c.competitions.filter(x=>x.classement.some(r=>r.joues>0))){
  const t=n('table',undefined,'kc-classement');const th=n('thead'),trh=n('tr');for(const x of ['#','Équipe','J','G','N','P','Diff.','Pts'])trh.append(n('th',x));th.append(trh);t.append(th);const tb=n('tbody');
  co.classement.forEach((r,i)=>{const tr=n('tr');if(r.moi)tr.className='kc-moi';for(const v of [i+1,r.equipe,r.joues,r.gagnes,r.nuls,r.perdus,(r.diff>0?'+':'')+r.diff,r.points])tr.append(n('td',String(v)));tb.append(tr);});
  t.append(tb);const w=n('div',undefined,'kc-tableau');w.append(t);section('🏆 '+co.nom+(co.categorie?' · '+co.categorie:''),w);}
 if(basket?.leaders?.length){const ol=n('ol',undefined,'kc-buteurs');for(const x of basket.leaders)ol.append(n('li',x.nom+' · '+x.points+' pts · '+x.rebonds+' rebonds · '+x.passes+' passes · '+x.matchs+' matchs'));section('Meilleurs marqueurs',ol);}
 if(c.discipline!=='Basket-ball'&&c.buteurs.length){const ol=n('ol',undefined,'kc-buteurs');for(const x of c.buteurs)ol.append(n('li',x.nom+' — '+x.buts+' but'+(x.buts>1?'s':'')));section('⚽ Meilleurs buteurs',ol);}
 if(c.seances.length){const l=n('ul',undefined,'kc-seances');for(const s of c.seances)l.append(n('li',jour(s.debut)+' '+heure(s.debut)+'–'+heure(s.fin)+' · '+s.categorie+(s.lieu?' · '+s.lieu:'')+(s.statut==='annulée'?' · ANNULÉE':'')));section('Entraînements à venir',l);}
 if(c.joueurs.length){const l=n('div',undefined,'kc-personnes');for(const j of c.joueurs){const p=n('div',undefined,'kc-personne');const u=j.photo_path&&urls.get(j.photo_path);
   const av=n('span',undefined,'sp-logo sp-logo-m kc-avatar-joueur');const initials=n('span',j.numero!==null?String(j.numero):K.initiales(j.nom));if(u)initials.hidden=true;av.append(initials);
   if(j.photo_path){const i=n('img');i.alt='';i.loading='lazy';i.decoding='async';i.hidden=!u;if(!u)i.style.display='none';i.dataset.photoPath=j.photo_path;if(u)i.src=u;i.addEventListener('load',()=>initials.remove());av.append(i);}
   p.append(av,n('strong',j.nom),n('span',[j.categorie,j.poste].filter(Boolean).join(' · '),'kc-meta'));l.append(p);}
  section('Jeunes talents',l);}
 const media=m=>{if(m.type==='photo'){const u=urls.get(m.storage_path);const f=n('figure',undefined,'kc-media');const i=n('img');i.alt=m.legende||'';i.loading='lazy';i.decoding='async';i.hidden=!u;if(!u)i.style.display='none';i.dataset.photoPath=m.storage_path;if(u)i.src=u;
  const ouvrir=b('',()=>agrandirPhoto(i),'kc-photo-agrandir');ouvrir.setAttribute('aria-label','Afficher la photo en plein écran');ouvrir.append(i);f.append(ouvrir);if(m.legende)f.append(n('figcaption',m.legende));return f;}
  const f=n('figure',undefined,'kc-media kc-video');const lancer=b('▶ Voir la vidéo',()=>{const fr=document.createElement('iframe');fr.src=K.lienYoutube(m.youtube_id);fr.title=m.legende||'Vidéo';fr.allow='encrypted-media; picture-in-picture';fr.allowFullscreen=true;fr.loading='lazy';lancer.replaceWith(fr);},'sp-bouton');f.append(lancer);if(m.legende)f.append(n('figcaption',m.legende));return f;};
 if(c.publications.length){const s=section('Actualités');for(const p of c.publications){const a=n('article',undefined,'kc-post');
   a.append(n('p',p.type+' · '+jour(p.publication),'kc-meta'),n('h4',p.titre));if(p.evenement)a.append(n('p','📅 '+jour(p.evenement)+' '+heure(p.evenement)+(p.lieu?' · '+p.lieu:''),'kc-meta'));
   if(p.texte)a.append(n('p',p.texte,'kc-texte'));const g2=n('div',undefined,'kc-galerie');p.medias.map(media).filter(Boolean).forEach(x=>g2.append(x));if(g2.childElementCount)a.append(g2);
   a.append(b('Signaler',()=>signaler('post',p.id),'kc-lien'));s.append(a);}}
 // Couverture de repli (académie sans logo) : première photo disponible. Avec un logo, l'en-tête en fait le visuel.
 
 const gal=c.galerie.map(media).filter(Boolean);if(gal.length){const g2=n('div',undefined,'kc-galerie');gal.forEach(x=>g2.append(x));section('Galerie',g2);}
 const contenu=c.presentation||c.historique||c.activites||c.categories.length||c.encadrement.length||c.matchs.length||c.competitions.length||c.buteurs.length||c.seances.length||c.joueurs.length||c.publications.length||c.galerie.length;
 if(!contenu)box.append(n('p','Cette académie n’a pas encore publié de contenu. Revenez bientôt.','portail-note kc-vide'));
 const pied=n('p',undefined,'kc-pied');pied.append(b('Signaler cette page',()=>signaler('club',c.id),'kc-lien'),b('← Toutes les académies',()=>{if(window.KokiNavigation?.profondeur()>0)history.back();else window.KokiSport?.accueil();},'kc-lien'));box.append(pied);
 urlsPromise.then(us=>{if(g!==state.generation)return;for(const img of box.querySelectorAll('img[data-photo-path]')){const url=us.get(img.dataset.photoPath);if(url){img.src=url;img.hidden=false;img.style.display='';}}});
}

// Signalement dans une fenêtre dédiée (plus de prompt/alert/confirm) : motif obligatoire, précisions facultatives.
function signaler(type,id){
 const fenetre=document.createElement('dialog');fenetre.className='kc-signalement';fenetre.setAttribute('aria-labelledby','kc-sig-titre');
 const titre=n('h3','Signaler un contenu','sp-titre');titre.id='kc-sig-titre';const corps=n('div');
 const fermer=()=>fenetre.close();
 fenetre.append(titre,corps);fenetre.addEventListener('close',()=>fenetre.remove());
 fenetre.addEventListener('click',e=>{if(e.target===fenetre)fermer();});
 document.body.append(fenetre);fenetre.showModal();
 (async()=>{
  let connecte=false;try{connecte=!!await api().session();}catch(_){}
  if(!connecte){corps.append(n('p','Connectez-vous pour signaler un contenu.','portail-note'),b('Se connecter',()=>{fermer();KokiPortail.profil();}),b('Annuler',fermer,'kc-lien'));return;}
  const sel=n('select');sel.id='kc-sig-motif';sel.append(Object.assign(n('option','Choisissez un motif'),{value:''}));
  for(const m of K.MOTIFS_SIGNALEMENT)sel.append(Object.assign(n('option',m),{value:m}));
  const ta=n('textarea');ta.id='kc-sig-details';ta.maxLength=1000;ta.rows=3;
  const lab1=n('label','Motif');lab1.htmlFor=sel.id;const lab2=n('label','Précisions (facultatif)');lab2.htmlFor=ta.id;
  const statut=n('p',undefined,'kc-statut');statut.setAttribute('role','status');
  const envoyer=n('button','Envoyer le signalement','sp-bouton');envoyer.type='submit';
  const f=n('form',undefined,'kc-form');f.append(lab1,sel,lab2,ta,statut,envoyer,b('Annuler',fermer,'kc-lien'));
  f.onsubmit=async e=>{e.preventDefault();if(!sel.value){statut.textContent='Choisissez un motif.';statut.dataset.type='erreur';return;}
   envoyer.disabled=true;
   try{await api().api('report',{cible_type:type,cible_id:id,motif:sel.value,details:ta.value.trim().slice(0,1000)});
    corps.replaceChildren(n('p','Merci. FAMpro Digital va examiner ce signalement.','portail-note'),b('Fermer',fermer,'sp-bouton'));}
   catch(err){statut.textContent=K.messageErreur(err);statut.dataset.type='erreur';envoyer.disabled=false;}};
  corps.append(f);sel.focus();
 })();
}

// Démarrage : l'onglet n'apparaît que si le module est activé ; lien partagé ?academie=<slug>.
(async()=>{const attendre=()=>new Promise(r=>{const t=setInterval(()=>{if(window.KokiClubsAPI){clearInterval(t);r();}},100);setTimeout(()=>{clearInterval(t);r();},15000);});
 await attendre();if(!window.KokiClubsAPI||!await api().actif())return;state.visible=true;
 // Feuille de style chargée seulement quand le module est activé (même origine : compatible avec la CSP).
 if(!document.querySelector('link[href="assets/sport/clubs.css"]')){const l=document.createElement('link');l.rel='stylesheet';l.href='assets/sport/clubs.css';document.head.append(l);}
 let slug=null;try{slug=new URLSearchParams(location.search).get('academie');}catch(_){}
 if(slug&&/^[a-z0-9-]{1,80}$/.test(slug)){try{history.replaceState(history.state,'',location.pathname);}catch(_){}page(slug);}
})();
window.KokiClubs=Object.freeze({get visible(){return state.visible;},vue,page});
})();

