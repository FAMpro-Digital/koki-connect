// Chronomètre football : instantané autoritaire du serveur + temps monotone local.
(function(root){'use strict';
const labels={ready:'Prêt pour le coup d’envoi',running:'En direct',paused:'Suspendu',break:'Pause',finished:'Terminé'};
const periods=['','1re mi-temps','2e mi-temps','1re prolongation','2e prolongation'];
const ms=()=>performance.now();
function snapshot(clock,at=ms()){return clock?{...clock,at}:null;}
function seconds(c,at=ms()){return c?Math.min(14400,Math.max(0,c.elapsed+(c.state==='running'?Math.floor(Math.max(0,at-c.at)/1000):0))):0;}
function base(c){return (Math.min(c.phase-1,2)*c.half+Math.max(c.phase-3,0)*c.extra)*60;}
function mmss(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
function display(c,at=ms()){
 if(!c)return 'Chrono non programmé';
 const e=seconds(c,at),limit=(c.phase<=2?c.half:c.extra)*60;
 const time=mmss(base(c)+Math.min(e,limit))+(e>limit?' + '+mmss(e-limit):'');
 return time+' · '+periods[c.phase]+' · '+labels[c.state]+(c.added?' · +'+c.added+' min annoncées':'');
}
// Le point rouge reflète un statut serveur confirmé, pas l’écoulement du chrono.
function liveStatus(element,prefix,status,stale=false){
 const live=status==='En direct',uncertain=live&&stale;
 const label=uncertain?'Direct à confirmer':status;
 const key=JSON.stringify([prefix,label]);
 if(element.dataset.liveStatusKey===key)return;
 element.dataset.liveStatusKey=key;
 element.textContent=prefix?(prefix+' · '):'';
 if(live)element.append(root.KokiClubsDom.n('span',label,uncertain?'kc-live-badge kc-live-uncertain':'kc-live-badge'));
 else element.append(label);
}
const controls={
 ready:[['start','▶ Coup d’envoi']],
 running:[['pause','⏸ Suspendre']],
 paused:[['resume','▶ Reprendre']],
 break:[['next','▶ Période suivante']],
 finished:[]
};
function actions(c){
 if(!c)return [];
 let a=[...(controls[c.state]||[])];
 if(['running','paused'].includes(c.state)){
  if(c.phase===1||c.phase===3||(c.phase===2&&c.extra>0))a.push(['break',c.phase===1?'Mi-temps':c.phase===2?'Pause avant prolongations':'Pause des prolongations']);
 }
 if(['running','paused','break'].includes(c.state)&&[2,4].includes(c.phase))a.push(['finish','Terminer le match']);
 return a;
}
function mount(zone,m,onUpdate){
 const {n,b}=root.KokiClubsDom,api=()=>root.KokiClubsAPI;
 let c=null,busy=false, timer,last=0;
 const clock=n('p','Chargement du chrono…','kc-foot-clock'),msg=n('p','','kc-meta'),panel=n('div',undefined,'kc-form');
 msg.setAttribute('role','status');zone.append(clock,msg,panel);
 function tick(){if(!zone.isConnected){clearInterval(timer);return;}if(c)clock.textContent=display(c);}
 function number(label,value,min,max){
  const l=n('label',label),input=n('input');input.type='number';input.min=min;input.max=max;input.step=1;input.value=value;input.required=true;l.append(input);panel.append(l);return input;
 }
 const valid=(el)=>el.checkValidity();
 async function request(action,extra={}){
  if(busy)return;busy=true;for(const el of panel.querySelectorAll('button'))el.disabled=true;msg.textContent='Synchronisation…';
  try{
   const fresh=await api().api('football_clock_save',{match_id:m.id,revision:m.revision,request_id:crypto.randomUUID(),action,...extra});
   Object.assign(m,fresh);c=snapshot(fresh.clock);last=ms();onUpdate?.(m);msg.textContent='Chronomètre synchronisé.';render();
  }catch(e){msg.textContent=root.KokiClubsContract.messageErreur(e)+' · Actualisez le chrono avant de réessayer.';}
  finally{busy=false;for(const el of panel.querySelectorAll('button'))el.disabled=false;}
 }
 async function refresh(){
  if(busy)return;busy=true;msg.textContent='Synchronisation…';
  try{const fresh=await api().api('football_clock_get',{match_id:m.id});Object.assign(m,fresh);c=snapshot(fresh.clock);last=ms();onUpdate?.(m);msg.textContent='Chronomètre synchronisé.';render();}
  catch(e){msg.textContent='Chronomètre indisponible : '+root.KokiClubsContract.messageErreur(e);}
  finally{busy=false;}
 }
 function render(){
  panel.replaceChildren();clock.textContent=display(c);
  if(m.statut==='À venir'&&(!c||c.state==='ready')){
   const h=number('Durée d’une mi-temps (min)',c?.half??45,1,60),x=number('Durée d’une prolongation (0 = aucune)',c?.extra??0,0,20),p=number('Pause de mi-temps (min)',c?.break_minutes??15,0,30);
   panel.append(b('Enregistrer la programmation',()=>{if([h,x,p].every(valid))request('configure',{half:Number(h.value),extra:Number(x.value),break_minutes:Number(p.value)});else msg.textContent='Vérifiez les durées.';},'sp-bouton'));
  }
  for(const [action,label] of actions(c))panel.append(b(label,()=>{if(['break','finish','next','start'].includes(action)&&!confirm(label+' ?'))return;request(action);},'sp-bouton'));
  if(c&&['running','paused'].includes(c.state)){
   const a=number('Temps additionnel annoncé (min)',c.added,0,30);
   panel.append(b('Confirmer le temps additionnel',()=>{if(valid(a))request('added',{added:Number(a.value)});},'kc-lien'));
   const e=number('Correction : minutes écoulées dans cette période',Math.floor(seconds(c)/60),0,240),s=number('Secondes',seconds(c)%60,0,59);
   panel.append(b('Corriger le chrono',()=>{if(valid(e)&&valid(s)&&confirm('Appliquer cette correction ?'))request('correct',{seconds:Number(e.value)*60+Number(s.value)});},'kc-lien'));
  }
  if(c?.state==='break')panel.append(n('p','Pause prévue : '+c.break_minutes+' min. Reprise manuelle.','kc-meta'));
  panel.append(b('Actualiser le chrono',refresh,'kc-lien'));
 }
 timer=setInterval(()=>{tick();if(last&&ms()-last>45000&&c?.state==='running'&&!busy)msg.textContent='Chrono indicatif · Actualisez avant toute correction.';},1000);
 refresh();
}
function watch(zone,clubId,cards,initial){
 const {n}=root.KokiClubsDom,K=root.KokiClubsContract, rows=new Map(initial.map(m=>[m.id,{m,c:snapshot(m.clock)}]));
 let last=ms(),busy=false,failed=false;
 function draw(){
  if(!zone.isConnected){clearInterval(tick);clearInterval(poll);return;}
  const stale=failed||ms()-last>30000;
  for(const [id,list] of cards){const row=rows.get(id);if(!row)continue;const {m,c}=row;
   for(const card of list){
    const score=card.querySelector('.kc-score');if(score)score.textContent=m.domicile+'  '+K.scoreTexte(m)+'  '+m.exterieur;
    let clock=card.querySelector('.kc-foot-clock');if(!clock){clock=n('p',undefined,'kc-foot-clock');card.append(clock);}
    clock.hidden=!c&&m.statut!=='En direct';
    const status=card.querySelector('.kc-match-status');if(status)liveStatus(status,root.KokiClubsDom.jour(m.date_match)+' · '+root.KokiClubsDom.heure(m.date_match)+(m.lieu?' · '+m.lieu:''),m.statut,stale);
    clock.textContent=m.statut==='En direct'?(c?display(c,stale?Math.min(ms(),last+30000):ms()).replace(' · En direct','')+(stale?' · Connexion faible, à confirmer':''):'Chrono non programmé'):m.statut==='Terminé'?'Terminé':c?.state==='ready'?'Durée : '+c.half+' min par mi-temps':m.statut;
   }
  }
 }
 async function refresh(){if(busy||document.hidden||!zone.isConnected)return;busy=true;
  try{const data=await root.KokiClubsAPI.lecture('football_live',{id:clubId});if(!Array.isArray(data))throw Error('Réponse invalide');
   const received=new Set(data.map(m=>m.id));for(const m of data){const original=initial.find(x=>x.id===m.id);if(original)Object.assign(original,m);rows.set(m.id,{m,c:snapshot(m.clock)});}for(const [id,row] of rows)if(!received.has(id)&&cards.has(id))rows.set(id,{m:{...row.m,statut:'Indisponible'},c:null});last=ms();failed=false;
  }catch{failed=true;}finally{busy=false;draw();}
 }
 const tick=setInterval(draw,1000),poll=setInterval(refresh,10000);draw();refresh();
}
const api={snapshot,seconds,base,mmss,display,actions,liveStatus,mount,watch};
root.KokiFootballClock=Object.freeze(api);
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
