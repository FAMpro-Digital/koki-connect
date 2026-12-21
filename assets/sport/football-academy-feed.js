// Matchs publics des clubs et académies de football dans la rubrique Sport.
// Réutilise les commandes clubs et football_live : aucune écriture ni duplication des matchs.
(function(root){'use strict';
const STATUTS=['En direct','À venir','Reporté','Terminé'];
const dateCle=new Intl.DateTimeFormat('fr-CA',{timeZone:'Africa/Dakar',year:'numeric',month:'2-digit',day:'2-digit'});
const local=portee=>!portee||portee==='Koki';
function selection(rows,vue,now=new Date()){
 const uniques=new Map();
 for(const row of rows){const m=row.match;if(m?.id&&STATUTS.includes(m.statut)&&Number.isFinite(Date.parse(m.date_match)))uniques.set(row.club.id+':'+m.id,row);}
 const ms=[...uniques.values()].filter(({match:m})=>vue==='all'||
  (vue==='direct'&&m.statut==='En direct')||
  (vue==='aujourdhui'&&dateCle.format(new Date(m.date_match))===dateCle.format(now))||
  (vue==='calendrier'&&['À venir','Reporté'].includes(m.statut))||
  (vue==='resultats'&&m.statut==='Terminé'));
 return ms.sort((a,b)=>vue==='resultats'?Date.parse(b.match.date_match)-Date.parse(a.match.date_match):Date.parse(a.match.date_match)-Date.parse(b.match.date_match));
}
async function charger(api){
 const clubs=await api.lecture('clubs');
 if(!Array.isArray(clubs))throw Error('Liste des académies indisponible');
 const foot=clubs.filter(c=>c.discipline==='Football'&&c.id);
 const rows=[];const erreurs=[];
 // Ne jamais interroger les fiches privées ; limiter les appels simultanés.
 for(let i=0;i<foot.length;i+=4)await Promise.all(foot.slice(i,i+4).map(async club=>{
  try{const matchs=await api.lecture('football_live',{id:club.id});if(!Array.isArray(matchs))throw Error('Matchs indisponibles');
   const at=performance.now();for(const match of matchs)rows.push({club,match,at});}
  catch{erreurs.push(club.id);}
 }));
 return {rows,erreurs};
}
function mount(zone,vue){
 const api=root.KokiClubsAPI,C=root.KokiFootballClock,K=root.KokiClubsContract,D=root.KokiFootballMatchDetail;
 const {n,b,jour,heure}=root.KokiClubsDom;
 let rows=[],busy=false,failed=false,loaded=false,partial=false,key='',stopped=false;
 const clocks=new Map(),cards=new Map();
 const title=n('h3','🎓 Matchs des académies','sp-titre');
 const info=n('p','Chargement des matchs des académies…','portail-meta');info.setAttribute('role','status');
 const list=n('div',undefined,'sp-liste');
 zone.append(title,info,list);
 const groupName={'En direct':'● En direct','À venir':'📅 Matchs programmés','Reporté':'📅 Matchs reportés','Terminé':'✅ Résultats'};
 function carte(row){
  const m=row.match,c=row.club,id=c.id+':'+m.id;
  const a=b('',()=>{const current=rows.find(r=>r.club.id+':'+r.match.id===id);if(!current)return;
   const clock=C.snapshot(current.match.clock,current.at);
   D.open(c.id,{...current.match,clock:clock?{...current.match.clock,elapsed:C.seconds(clock,Math.min(performance.now(),current.at+30000))}:null},a);
  },'sp-match'+(m.statut==='En direct'?' sp-match-direct':''));
  a.dataset.academyMatch=id;a.setAttribute('aria-label','Voir le match '+m.domicile+' contre '+m.exterieur+', '+m.statut);
  const tete=n('span',undefined,'sp-match-tete'),status=n('span',undefined,'sp-statut');
  tete.append(n('span',[c.nom,m.categorie,m.competition].filter(Boolean).join(' · '),'sp-match-comp'),status);
  const score=n('strong',m.domicile+'  '+K.scoreTexte(m)+'  '+m.exterieur,'kc-score');
  const chron=n('span',undefined,'kc-foot-clock');
  a.append(tete,score,n('span',[jour(m.date_match),heure(m.date_match),m.lieu].filter(Boolean).join(' · '),'sp-match-pied'),chron,
   n('span','Voir le match →','sp-match-pied'));
  cards.set(id,{status,chron});return a;
 }
 function tick(){
  if(!zone.isConnected){stop();return;}
  for(const row of rows){const id=row.club.id+':'+row.match.id,card=cards.get(id);if(!card)continue;
   const stale=failed||row.failed||performance.now()-row.at>30000,clock=clocks.get(id);
   C.liveStatus(card.status,'',row.match.statut,stale);
   card.chron.hidden=row.match.statut!=='En direct';
   card.chron.textContent=clock?C.display(clock,stale?Math.min(performance.now(),row.at+30000):performance.now()).replace(' · En direct',''):'Chronomètre non programmé';
  }
 }
 function draw(){
  if(stopped)return;
  const selected=selection(rows,vue);
  info.textContent=failed?'Connexion interrompue · derniers matchs connus.':partial?'Certains matchs sont temporairement indisponibles.':!loaded?'Chargement des matchs des académies…':!selected.length?'Aucun match d’académie dans cette rubrique.':'';
  info.hidden=!info.textContent;
  const next=JSON.stringify(selected.map(({club,match})=>[club.id,club.nom,match.id,match.statut,match.date_match,match.domicile,match.exterieur,match.score_domicile,match.score_exterieur,match.categorie,match.competition,match.lieu]));
  if(next!==key&&!document.querySelector('.kc-match-detail[open]')){
   key=next;const focus=document.activeElement?.dataset.academyMatch;cards.clear();list.replaceChildren();
   const groups=vue==='all'?STATUTS.map(s=>[s,selected.filter(r=>r.match.statut===s)]):[['',selected]];
   for(const [statut,group] of groups){if(!group.length)continue;if(statut==='Terminé')group.reverse();if(statut)list.append(n('h4',groupName[statut],'sp-titre'));for(const row of group)list.append(carte(row));}
   if(focus)[...list.querySelectorAll('button')].find(el=>el.dataset.academyMatch===focus)?.focus();
  }
  tick();
 }
 async function refresh(){
  if(stopped||busy||document.hidden||!zone.isConnected)return;busy=true;
  try{
   const result=await charger(api);if(stopped||!zone.isConnected)return;
   // Conserver les derniers matchs connus uniquement pour les académies en erreur ; ne pas les inventer.
   const retained=rows.filter(r=>result.erreurs.includes(r.club.id)).map(r=>({...r,failed:true}));
   rows=[...result.rows,...retained];clocks.clear();
   for(const row of rows)clocks.set(row.club.id+':'+row.match.id,C.snapshot(row.match.clock,row.at));
   loaded=true;failed=false;partial=result.erreurs.length>0;
  }catch{failed=true;}finally{busy=false;if(zone.isConnected)draw();}
 }
 function stop(){if(stopped)return;stopped=true;clearInterval(timer);clearInterval(poll);}
 const timer=setInterval(tick,1000),poll=setInterval(refresh,15000);
 // Le parent insère la section dans le DOM après mount().
 setTimeout(()=>{if(zone.isConnected)refresh();else stop();},0);
 return stop;
}
root.KokiAcademyMatches=Object.freeze({local,selection,charger,mount});
if(typeof module==='object'&&module.exports)module.exports=root.KokiAcademyMatches;
})(typeof window!=='undefined'?window:globalThis);
