// Football académies : gestion et présentation des compositions.
(function(root){'use strict';
const DEFAULTS={5:'2-2',7:'2-3-1',8:'3-3-1',9:'3-3-2',11:'4-3-3'};
const SIZES=[5,7,8,9,11];
function validFormation(value,size){return /^[1-9](-[1-9]){1,4}$/.test(value)&&value.split('-').reduce((n,x)=>n+Number(x),0)===size-1;}
function rows(formation,size){return validFormation(formation,size)?[1,...formation.split('-').map(Number)]:[1,...DEFAULTS[size].split('-').map(Number)];}
function slots(arr,size){return Array.from({length:size},(_,i)=>arr?.[i]??null);}
function duplicates(arr){const chosen=arr.filter(x=>x!==null&&x!=='');return new Set(chosen).size!==chosen.length;}
function labelOf(p){return p?.name||(p?.number!=null?'N° '+p.number:'Non renseigné');}
function pitch(team,size){
 const {n}=root.KokiClubsDom,field=n('div',undefined,'kc-lineup-pitch'),formation=rows(team.formation,size);
 anAccessible(field);
 let cursor=0;
 const groups=formation.map(count=>{const list=slots(team.starters,size).slice(cursor,cursor+count);cursor+=count;return list;});
 // Goal at the bottom, attackers at the top.
 for(const group of groups.reverse()){
  const row=n('div',undefined,'kc-lineup-row');
  for(const p of group){const player=n('div',undefined,'kc-lineup-player'),shirt=n('span',p?.number!=null?String(p.number):'–','kc-lineup-shirt');player.append(shirt,n('span',labelOf(p),'kc-lineup-name'));row.append(player);}
  field.append(row);
 }
 return field;
}
function anAccessible(field){field.setAttribute('role','group');field.setAttribute('aria-label','Disposition des titulaires sur le terrain');}
function sectionTeam(name,team,size,isOpponent){
 const {n}=root.KokiClubsDom,section=n('section',undefined,'kc-lineup-team');section.append(n('strong',name+' · '+team.formation));
 if(isOpponent&&!(team.starters||[]).some(p=>p?.number!=null)&&!(team.substitutes||[]).length){section.append(n('p','Composition adverse non renseignée.','kc-meta'));return section;}
 section.append(pitch(team,size),n('h5','Remplaçants'));
 const bench=n('ul',undefined,'kc-lineup-bench');
 for(const p of team.substitutes||[])bench.append(n('li',(p.number!=null?'#'+p.number+' · ':'')+labelOf(p)));
 if(!bench.childElementCount)bench.append(n('li','Aucun remplaçant renseigné.'));
 section.append(bench);return section;
}
function renderPublic(card,m){
 const {n}=root.KokiClubsDom;const l=m.lineup;
 let d=card.querySelector('.kc-lineup-public');
 if(!l||!SIZES.includes(l.size)||!l.own||!l.opponent){d?.remove();return;}
 const key=JSON.stringify([m.domicile,m.exterieur,l]);if(d?.dataset.lineupKey===key)return;
 if(!d){d=n('details',undefined,'kc-lineup-public kc-details');card.append(d);}
 d.dataset.lineupKey=key;d.replaceChildren(n('summary','Compositions des équipes · '+l.size+' joueurs'));
 const home=l.own_side==='d'?l.own:l.opponent,away=l.own_side==='d'?l.opponent:l.own;
 const wrap=n('div',undefined,'kc-lineup-teams');
 wrap.append(sectionTeam(m.domicile,home,l.size,l.own_side!=='d'),sectionTeam(m.exterieur,away,l.size,l.own_side==='d'));d.append(wrap);
}
function mount(zone,m){
 const {n,b}=root.KokiClubsDom,K=root.KokiClubsContract;
 const msg=n('p','Chargement des compositions…','kc-meta'),form=n('div',undefined,'kc-form');
 msg.setAttribute('role','status');zone.append(msg,form);
 let data=null,busy=false;
 function status(t){msg.textContent=t;}
 function field(parent,lab,el){const l=n('label',lab);l.append(el);parent.append(l);return el;}
 function number(v){const e=n('input');e.type='number';e.min=1;e.max=99;e.step=1;e.value=v??'';return e;}
 function textInput(v){const e=n('input');e.type='text';e.value=v;e.maxLength=12;return e;}
 function render(){
  form.replaceChildren();
  let l=data.lineup||{},size=l.size||11;
  const ownName=data.own_side==='d'?m.domicile:m.exterieur,oppName=data.own_side==='d'?m.exterieur:m.domicile;
  const select=n('select');for(const v of SIZES)select.append(Object.assign(n('option',String(v)),{value:String(v)}));select.value=String(size);
  field(form,'Nombre de joueurs par équipe',select);
  const ownForm=field(form,'Formation '+ownName+' (hors gardien)',textInput(l.formation||DEFAULTS[size]));
  const oppForm=field(form,'Formation '+oppName+' (hors gardien)',textInput(l.opponent_formation||DEFAULTS[size]));
  const slotWrap=n('div',undefined,'kc-lineup-edit');form.append(slotWrap);
  let ownSlots=[],oppSlots=[],checks=[];
  const selectedBench=new Set(l.substitutes||[]);
  let opponentBench=n('input');opponentBench.type='text';opponentBench.placeholder='12, 14, 15';opponentBench.value=(l.opponent_substitutes||[]).join(', ');
  const players=data.players||[];
  function rebuild(oldOwn,oldOpp){
   slotWrap.replaceChildren();ownSlots=[];oppSlots=[];checks=[];
   const own=n('section',undefined,'kc-lineup-edit-team'),opp=n('section',undefined,'kc-lineup-edit-team');
   own.append(n('h4',ownName+' — titulaires'));opp.append(n('h4',oppName+' — titulaires'));
   for(let i=0;i<size;i++){
    const sel=n('select');sel.append(Object.assign(n('option','— Choisir —'),{value:''}));
    for(const p of players)sel.append(Object.assign(n('option',(p.number==null?'':'#'+p.number+' · ')+p.name),{value:p.id}));
    sel.value=oldOwn[i]||'';ownSlots.push(sel);field(own,i===0?'Gardien':'Joueur '+(i+1),sel);
    const num=number(oldOpp[i]);oppSlots.push(num);field(opp,i===0?'Gardien (n°)':'Joueur '+(i+1)+' (n°)',num);
   }
   own.append(n('h4','Remplaçants'));const bench=n('div',undefined,'kc-lineup-checks');
   for(const p of players){const cb=n('input');cb.type='checkbox';cb.value=p.id;cb.checked=selectedBench.has(p.id);
    cb.addEventListener('change',()=>{if(cb.checked)selectedBench.add(p.id);else selectedBench.delete(p.id);});
    const lab=n('label');lab.append(cb,n('span',(p.number==null?'':'#'+p.number+' · ')+p.name));bench.append(lab);checks.push(cb);}
   own.append(bench);field(opp,'Remplaçants (numéros séparés par des virgules)',opponentBench);
   opp.append(n('p','Saisissez les numéros officiels disponibles ; laissez vide si la composition adverse est inconnue.','kc-meta'));
   slotWrap.append(own,opp);
  }
  rebuild(slots(l.starters,size),slots(l.opponent_starters,size));
  select.addEventListener('change',()=>{const x=ownSlots.map(e=>e.value||null),y=oppSlots.map(e=>e.value===''?null:Number(e.value));size=Number(select.value);ownForm.value=oppForm.value=DEFAULTS[size];rebuild(slots(x,size),slots(y,size));});
  async function save(statut){
   if(busy)return;
   const formation=ownForm.value.trim(),opponent_formation=oppForm.value.trim();
   const starters=ownSlots.map(e=>e.value||null),substitutes=checks.filter(e=>e.checked).map(e=>e.value),opponent_starters=oppSlots.map(e=>e.value===''?null:Number(e.value));
   const raw=opponentBench.value.trim();const opponent_substitutes=raw?raw.split(',').map(x=>Number(x.trim())):[];
   if(!validFormation(formation,size)||!validFormation(opponent_formation,size)){status('Formation invalide : total des lignes = '+(size-1)+' joueurs de champ.');return;}
   if(duplicates(starters.concat(substitutes))||duplicates(opponent_starters.concat(opponent_substitutes))){status('Un joueur ou numéro ne peut pas figurer deux fois.');return;}
   if(opponent_starters.concat(opponent_substitutes).some(x=>x!==null&&(!Number.isInteger(x)||x<1||x>99))){status('Numéros adverses : 1 à 99.');return;}
   if(statut==='publié'&&starters.includes(null)){status('Complétez les titulaires avant publication.');return;}
   if(statut==='publié'&&!confirm('Publier la composition ? Les noms privés resteront masqués.'))return;
   busy=true;for(const e of form.querySelectorAll('button,input,select'))e.disabled=true;status('Enregistrement…');
   try{data=await root.KokiClubsAPI.api('football_lineup_save',{request_id:crypto.randomUUID(),match_id:m.id,revision:l.revision||0,size,formation,starters,substitutes,opponent_formation,opponent_starters,opponent_substitutes,statut});
    status(statut==='publié'?'Composition publiée.':'Brouillon enregistré : non visible publiquement.');render();
   }catch(e){status(K.messageErreur(e)+' · Rechargez si la composition a été modifiée.');}
   finally{busy=false;for(const e of form.querySelectorAll('button,input,select'))e.disabled=false;}
  }
  form.append(n('p','Formation : par exemple 4-3-3. L’ordre des titulaires va du gardien vers les attaquants.','kc-meta'));
  form.append(b(l.statut==='publié'?'Retirer de la publication / brouillon':'Enregistrer le brouillon',()=>save('brouillon'),'sp-bouton'),b('Publier la composition',()=>save('publié'),'sp-bouton'));
 }
 async function load(){try{data=await root.KokiClubsAPI.api('football_lineup_get',{match_id:m.id});status(data.lineup?.statut==='publié'?'Composition publiée.':'Préparez la composition puis publiez-la.');render();}catch(e){status(K.messageErreur(e));form.replaceChildren(b('Réessayer',load,'kc-lien'));}}
 load();
}
const api={validFormation,rows,slots,duplicates,labelOf,mount,renderPublic};
root.KokiFootballLineup=Object.freeze(api);
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
