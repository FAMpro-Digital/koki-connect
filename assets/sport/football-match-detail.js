// Fiche de match football : dialogue plein écran, actualisation et retour à l'académie.
(function(root){'use strict';
const LABELS={but:'⚽ But',passe:'Passe décisive',carton_jaune:'🟨 Carton jaune',carton_rouge:'🟥 Carton rouge'};
function eventText(event){return (event.minute==null?'—':event.minute+'′')+' · '+(LABELS[event.type]||'Action')+' · '+event.name;}
function matchMeta(m){const {jour,heure}=root.KokiClubsDom;return [m.categorie,m.competition,m.journee,jour(m.date_match),heure(m.date_match),m.lieu].filter(Boolean).join(' · ');}
function open(clubId,initial,trigger){
 if(document.querySelector('.kc-match-detail[open]'))return;
 const {n,b}=root.KokiClubsDom,K=root.KokiClubsContract,C=root.KokiFootballClock;
 const d=n('dialog',undefined,'kc-match-detail');d.setAttribute('aria-label','Informations du match');
 const header=n('header',undefined,'kc-detail-header'),close=b('← Retour',()=>d.close(),'kc-detail-back');header.append(close,n('h2','Match'));
 const body=n('div',undefined,'kc-detail-body'),summary=n('section',undefined,'kc-detail-score');
 const status=n('p',undefined,'kc-detail-status'),score=n('p',undefined,'kc-score'),meta=n('p',undefined,'kc-meta'),chrono=n('p',undefined,'kc-foot-clock');summary.append(status,score,chrono,meta);
 const msg=n('p','Chargement des informations…','kc-meta');msg.setAttribute('role','status');
 const lineups=n('section',undefined,'kc-detail-section');lineups.append(n('h3','Compositions des équipes'));
 const lineupBody=n('div'),emptyLineup=n('p','Composition non publiée.','kc-meta');lineups.append(emptyLineup,lineupBody);
 const events=n('section',undefined,'kc-detail-section'),list=n('ol',undefined,'kc-detail-events');events.append(n('h3','Événements publiés'),list);
 body.append(summary,msg,lineups,events);d.append(header,body);document.body.append(d);
 let m=initial,c=C.snapshot(initial.clock),rows=[],last=performance.now(),busy=false,failed=false,unavailable=false,closed=false,lastEvents='';
 const token='match-'+initial.id;let historyEntry=false;
 const render=()=>{
  const now=performance.now(),stale=failed||now-last>30000;
  if(unavailable){summary.hidden=lineups.hidden=events.hidden=true;msg.textContent='Ce match n’est plus disponible.';return;}
  summary.hidden=lineups.hidden=events.hidden=false;
  C.liveStatus(status,'',m.statut,stale);score.textContent=m.domicile+'  '+K.scoreTexte(m)+'  '+m.exterieur;meta.textContent=matchMeta(m);
  chrono.hidden=m.statut!=='En direct'&&!c;chrono.textContent=c?C.display(c,stale?Math.min(now,last+30000):now).replace(' · En direct',''):'Chronomètre non programmé';
  const safe=stale?{...m,lineup:null}:m;root.KokiFootballLineup?.renderPublic(lineupBody,safe);
  const tactical=lineupBody.querySelector('details');if(tactical&&!tactical.dataset.initialOpen){tactical.open=true;tactical.dataset.initialOpen='1';}
  emptyLineup.hidden=!!tactical;emptyLineup.textContent=stale?'Composition à confirmer après reconnexion.':'Composition non publiée.';
  const visible=stale?[]:rows,key=JSON.stringify([stale,visible]);
  if(key!==lastEvents){lastEvents=key;list.replaceChildren();if(!visible.length)list.append(n('li',stale?'Événements à confirmer après reconnexion.':'Aucun événement publié.'));
   else for(const e of visible)list.append(n('li',eventText(e)));}
  if(stale)msg.textContent='Connexion interrompue. Dernier score connu.';else if(!busy)msg.textContent='';
 };
 async function refresh(){
  if(busy||closed||document.hidden)return;busy=true;
  try{const data=await root.KokiClubsAPI.lecture('football_match_detail',{club_id:clubId,match_id:initial.id});if(closed)return;
   if(data===null){unavailable=true;return;}
   if(data?.match?.id!==initial.id||!Array.isArray(data.events))throw Error('Réponse invalide');
   m=data.match;c=C.snapshot(m.clock);rows=data.events;last=performance.now();failed=false;unavailable=false;
  }catch{failed=true;}finally{busy=false;if(!closed)render();}
 }
 function pop(){if(history.state?.kcMatchDetail!==token&&d.open)d.close();}
 d.addEventListener('close',()=>{closed=true;clearInterval(tick);clearInterval(poll);window.removeEventListener('popstate',pop);
  if(historyEntry&&history.state?.kcMatchDetail===token)history.back();d.remove();if(trigger?.isConnected)trigger.focus();});
 d.showModal();close.focus();
 try{history.pushState({...history.state,kcMatchDetail:token},'');historyEntry=true;window.addEventListener('popstate',pop);}catch{}
 const tick=setInterval(render,1000),poll=setInterval(refresh,10000);render();refresh();
}
root.KokiFootballMatchDetail=Object.freeze({open,eventText});
if(typeof module==='object'&&module.exports)module.exports=root.KokiFootballMatchDetail;
})(typeof window!=='undefined'?window:globalThis);
