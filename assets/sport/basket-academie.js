(function(){'use strict';
const api=()=>window.KokiClubsAPI;
const {n,b}=window.KokiClubsDom;
const labels={made2:'Paniers à 2 points réussis',attempt2:'Tirs à 2 points tentés',made3:'Paniers à 3 points réussis',attempt3:'Tirs à 3 points tentés',ft:'Lancers francs réussis',ft_attempts:'Lancers francs tentés',off_reb:'Rebonds offensifs',def_reb:'Rebonds défensifs',assists:'Passes décisives',steals:'Interceptions',blocks:'Contres',turnovers:'Ballons perdus',fouls:'Fautes',seconds:'Temps joué (secondes)'};
const points=v=>2*(Number(v.made2)||0)+3*(Number(v.made3)||0)+(Number(v.ft)||0);
const kinds={shot_2:'Tir à 2 points',shot_3:'Tir à 3 points',free_throw:'Lancer franc',rebound:'Rebond',assist:'Passe décisive',steal:'Interception',block:'Contre',turnover:'Perte de balle',foul:'Faute',substitution:'Remplacement',timeout:'Temps mort',note:'Note'};
function field(parent,title,value,type='number',options={}){
 const label=n('label',title,'kc-champ');let el;
 if(type==='select'){el=n('select');for(const [v,t] of options.options||[])el.append(Object.assign(n('option',t),{value:v}));}
 else {el=n('input');el.type=type;if(type==='number'){el.min=options.min??0;el.max=options.max??99;el.step=1;}if(options.maxLength)el.maxLength=options.maxLength;}
 if(type==='checkbox')el.checked=!!value;else el.value=value??'';
 label.append(el);parent.append(label);return el;
}
function panel(parent,title){const d=n('details',undefined,'kc-details');const box=n('div',undefined,'kc-form');d.append(n('summary',title),box);parent.append(d);return {d,box};}
function message(box,s,error=false){let p=box.querySelector(':scope > .basket-message');if(!p){p=n('p',undefined,'basket-message');p.setAttribute('role','status');box.prepend(p);}p.textContent=s;p.dataset.type=error?'erreur':'ok';}
function submit(form,label,fn){const btn=n('button',label,'sp-bouton');btn.type='submit';form.append(btn);form.onsubmit=async e=>{e.preventDefault();btn.disabled=true;try{await fn();}catch(err){message(form,err.message||'Enregistrement impossible.',true);}finally{btn.disabled=false;}};return btn;}
function form(parent){const f=n('form',undefined,'kc-form');parent.append(f);return f;}
function csv(name,rows){const escape=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(escape).join(';')).join('\n')],{type:'text/csv;charset=utf-8'}));const a=n('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function regles(parent,competition){
 const {d,box}=panel(parent,'Règles de la compétition');
 d.ontoggle=async()=>{if(!d.open||box.childElementCount)return;box.append(n('p','Chargement…'));try{
 let r=await api().basket('rules_get',{competition_id:competition.id});box.replaceChildren();
 const f=form(box),fields={};
 for(const [k,label,min,max] of [['win_points','Points victoire',0,10],['loss_points','Points défaite',0,10],['forfeit_points','Points forfait',0,10],['regulation_periods','Périodes réglementaires',2,8],['period_seconds','Durée d’une période (secondes)',60,3600],['overtime_seconds','Durée prolongation (secondes)',60,1800]])fields[k]=field(f,label,r[k],'number',{min,max});
 submit(f,'Enregistrer les règles',async()=>{const data=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,Number(e.value)]));r=await api().basket('rules_save',{competition_id:competition.id,revision:r.revision,...data});message(f,'Règles enregistrées.');});
 }catch(e){box.replaceChildren();message(box,e.message,true);const retry=b('Réessayer',()=>{box.replaceChildren();d.dispatchEvent(new Event('toggle'));});box.append(retry);}};
}
async function monter(box,c,m,recharger){
 box.replaceChildren(n('p','Chargement de la table de marque…'));
 try{
 const [initial,players]=await Promise.all([api().basket('get',{match_id:m.id}),api().api('players_list',{club_id:c.id,categorie_id:m.categorie_id})]);
 let game=initial.game;const stats=new Map(initial.stats.map(s=>[s.player_id,s]));box.replaceChildren();
 const score=panel(box,'Score, périodes et horloge');const f=form(score.box);
 const status=field(f,'Statut',m.statut,'select',{options:['À venir','En direct','Terminé','Reporté','Annulé'].map(v=>[v,v])});
 const period=field(f,'Période actuelle',game.current_period,'number',{min:1,max:12});
 const clock=field(f,'Temps restant (secondes)',game.clock_seconds,'number',{max:3600});
 const possession=field(f,'Possession',game.possession||'unknown','select',{options:[['unknown','Inconnue'],['home','Domicile'],['away','Extérieur']]});
 const forfait=field(f,'Forfait',game.forfeit||'','select',{options:[['','Aucun'],['home','Domicile'],['away','Extérieur']]});
 const periods=n('div');f.append(periods);const entries=[];
 function add(data={}){if(entries.length>=12)return;const row=n('fieldset',undefined,'kc-form');const i=entries.length+1;row.append(n('legend','Période '+i));const fields={};
 for(const [k,t] of Object.entries({home:'Points domicile',away:'Points extérieur',fouls_home:'Fautes domicile',fouls_away:'Fautes extérieur',timeouts_home:'Temps morts domicile',timeouts_away:'Temps morts extérieur'}))fields[k]=field(row,t,data[k]??0,'number',{max:k==='home'||k==='away'?200:99});
 entries.push({row,fields});periods.append(row);}
 (game.periods.length?game.periods:[{}]).forEach(add);
 const addButton=b('Ajouter une période / prolongation',()=>{add();});addButton.type='button';f.append(addButton);
 submit(f,'Enregistrer le match',async()=>{const ps=entries.map(({fields})=>Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,Number(e.value)])));
 game=await api().basket('game_save',{match_id:m.id,revision:game.revision,periods:ps,current_period:Number(period.value),clock_seconds:Number(clock.value),possession:possession.value,forfeit:forfait.value,statut:status.value});message(f,'Match enregistré.');recharger?.();});
 const st=panel(box,'Statistiques individuelles');const exportButton=b('Exporter les statistiques CSV',()=>{const rows=[['Joueur','Points',...Object.values(labels)]];for(const p of players){const v=stats.get(p.id)?.stats||{};rows.push([p.prenom+' '+p.nom,points(v),...Object.keys(labels).map(k=>v[k]||0)]);}csv('basket-'+m.id+'.csv',rows);});st.box.append(exportButton);
 for(const p of players){let record=stats.get(p.id)||{revision:0,stats:{}};const section=panel(st.box,(p.numero!==null?'#'+p.numero+' · ':'')+p.prenom+' '+p.nom);const sf=form(section.box),fields={};
 for(const [k,label] of Object.entries(labels))fields[k]=field(sf,label,record.stats[k]||0,'number',{max:k==='seconds'?7200:99});
 fields.starter=field(sf,'Titulaire',record.stats.starter,'checkbox');fields.on_court=field(sf,'Sur le terrain',record.stats.on_court,'checkbox');
 submit(sf,'Enregistrer ce joueur',async()=>{const v=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,e.type==='checkbox'?e.checked:Number(e.value)]));record=await api().basket('stats_save',{match_id:m.id,player_id:p.id,revision:record.revision,stats:v});stats.set(p.id,record);message(sf,'Statistiques enregistrées · '+record.points+' points.');});}
 const log=panel(box,'Journal des actions');const lf=form(log.box);
 const player=field(lf,'Joueur de l’académie (facultatif)','','select',{options:[['','Aucun'],...players.map(p=>[p.id,p.prenom+' '+p.nom])]});
 const pk=field(lf,'Action','note','select',{options:Object.entries(kinds)});
 const side=field(lf,'Équipe','home','select',{options:[['home','Domicile'],['away','Extérieur']]});
 const lp=field(lf,'Période',1,'number',{min:1,max:12}),lc=field(lf,'Temps restant (secondes)',0,'number',{max:3600}),note=field(lf,'Note','','text',{maxLength:300});
 const list=n('div');log.box.append(list);
 function show(plays){list.replaceChildren();for(const play of plays){const line=n('p',kinds[play.kind]+' · P'+play.period+' · '+play.clock_seconds+' s · '+(play.side==='home'?'Domicile':'Extérieur')+(play.note?' · '+play.note:''));const del=b('Supprimer',async()=>{if(!confirm('Supprimer cette action ?'))return;try{await api().basket('play_delete',{match_id:m.id,id:play.id});await refresh();}catch(e){message(lf,e.message,true);}});line.append(' ',del);list.append(line);}}
 async function refresh(){show((await api().basket('get',{match_id:m.id})).plays);}
 show(initial.plays);submit(lf,'Ajouter au journal',async()=>{await api().basket('play_add',{match_id:m.id,player_id:player.value||null,period:Number(lp.value),clock_seconds:Number(lc.value),kind:pk.value,side:side.value,note:note.value});note.value='';await refresh();message(lf,'Action ajoutée.');});
 log.box.append(n('p','Le journal est indépendant du score et des statistiques saisis à la table.','kc-meta'));
 }catch(e){box.replaceChildren();message(box,e.message||'Chargement impossible.',true);box.append(b('Réessayer',()=>monter(box,c,m,recharger)));}
}
async function saison(parent,c,cats){const {d,box}=panel(parent,'Statistiques de saison');let loaded=false;
 d.ontoggle=()=>{if(!d.open||loaded)return;loaded=true;const select=field(box,'Catégorie',cats[0]?.[0]||'','select',{options:cats});const out=n('div');box.append(out);
 async function refresh(){out.replaceChildren(n('p','Chargement…'));try{const rows=await api().basket('season',{club_id:c.id,categorie_id:select.value});out.replaceChildren();if(!rows.length)out.append(n('p','Aucune statistique de match terminé.'));for(const r of rows)out.append(n('p',r.nom+' · '+r.matchs+' matchs · '+r.points+' pts · '+r.rebonds+' rebonds · '+r.passes+' passes · '+r.interceptions+' interceptions · '+r.contres+' contres · '+r.pertes+' pertes · '+r.fautes+' fautes'));}catch(e){out.replaceChildren(n('p',e.message));}}
 select.onchange=refresh;refresh();};}

function gestion(parent,c,cats){
 const kinds=c.role==='responsable'?['finance','inventory','availability']:['availability'];
 const names={finance:'Finances et cotisations',inventory:'Inventaire du matériel',availability:'Disponibilité des joueurs'};
 for(const kind of kinds){
  const {d,box}=panel(parent,names[kind]);let started=false;
  d.ontoggle=()=>{if(!d.open||started)return;started=true;
   let cat=cats[0]?.[0]||'',players=[];const scope=n('div');box.append(scope);
   const selector=kind==='availability'?field(scope,'Catégorie',cat,'select',{options:cats}):null;
   const out=n('div');box.append(out);
   async function refresh(){
    if(selector)cat=selector.value;
    out.replaceChildren(n('p','Chargement…'));
    if(kind==='availability'&&!cat){out.replaceChildren(n('p','Aucune catégorie attribuée.'));return;}
    const base={club_id:c.id,kind,...(kind==='availability'?{categorie_id:cat}:{})};
    try{
     const [rows,ps]=await Promise.all([api().basketOps('list',base),kind==='availability'?api().api('players_list',{club_id:c.id,categorie_id:cat}):Promise.resolve([])]);players=ps;out.replaceChildren();
     if(kind==='finance'){
      const paid=rows.filter(r=>r.data.status==='payé');const incoming=paid.filter(r=>r.data.type!=='dépense').reduce((s,r)=>s+Number(r.data.amount),0);
      const outgoing=paid.filter(r=>r.data.type==='dépense').reduce((s,r)=>s+Number(r.data.amount),0);
      out.append(n('p','Entrées : '+incoming+' FCFA · Dépenses : '+outgoing+' FCFA · Solde : '+(incoming-outgoing)+' FCFA'));
      out.append(b('Exporter le registre CSV',()=>csv('basket-finances.csv',[['Libellé','Type','Montant','Date','Statut'],...rows.map(r=>[r.data.label,r.data.type,r.data.amount,r.data.date,r.data.status])])));
     }
     const editor=n('div');const add=b('Ajouter une fiche',()=>edit(null));out.append(add,editor);
     function edit(row){
      editor.replaceChildren();const f=form(editor),v=row?.data||{},fields={};
      if(kind==='availability')fields.player=field(f,'Joueur',row?.player_id||'','select',{options:[['','Choisir'],...players.map(p=>[p.id,p.prenom+' '+p.nom])]});
      else fields.label=field(f,'Libellé',v.label||'','text',{maxLength:120});
      if(kind==='finance'){
       fields.type=field(f,'Type',v.type||'recette','select',{options:['recette','dépense','cotisation'].map(x=>[x,x])});
       fields.amount=field(f,'Montant (FCFA)',v.amount??0,'number',{max:999999999});
       fields.status=field(f,'Statut',v.status||'prévu','select',{options:['prévu','payé'].map(x=>[x,x])});
      }else if(kind==='inventory'){
       fields.quantity=field(f,'Quantité',v.quantity??0,'number',{max:999999});
       fields.condition=field(f,'État',v.condition||'bon','select',{options:['neuf','bon','usé','à réparer','hors service'].map(x=>[x,x])});
      }else fields.status=field(f,'Disponibilité',v.status||'à confirmer','select',{options:['disponible','indisponible','à confirmer'].map(x=>[x,x])});
      fields.date=field(f,'Date',v.date||new Date().toISOString().slice(0,10),'date');
      if(kind==='availability')fields.fin=field(f,'Fin (facultative)',v.fin||'','date');
      submit(f,'Enregistrer',async()=>{
       const data=Object.fromEntries(Object.entries(fields).filter(([k])=>k!=='player').map(([k,e])=>[k,['amount','quantity'].includes(k)?Number(e.value):e.value]));
       if(kind==='availability'&&!fields.player.value)throw Error('Choisissez un joueur.');
       await api().basketOps('save',{...base,...(row?{id:row.id,revision:row.revision}:{}),...(kind==='availability'?{player_id:fields.player.value}:{}),data});await refresh();
      });f.append(b('Fermer',()=>editor.replaceChildren()));
     }
     for(const row of rows){const r=row.data;const name=kind==='availability'?(players.find(p=>p.id===row.player_id)?.prenom||'')+' '+(players.find(p=>p.id===row.player_id)?.nom||''):r.label;
      const line=n('p',[name,r.type,r.amount!=null?r.amount+' FCFA':'',r.quantity!=null?'Qté '+r.quantity:'',r.condition,r.status,r.date,r.fin].filter(Boolean).join(' · '));
      line.append(' ',b('Modifier',()=>edit(row)),b('Supprimer',async()=>{if(!confirm('Supprimer cette fiche ?'))return;try{await api().basketOps('delete',{...base,id:row.id,revision:row.revision});await refresh();}catch(e){message(out,e.message,true);}}));out.append(line);
     }
    }catch(e){out.replaceChildren();message(out,e.message,true);out.append(b('Réessayer',refresh));}
   }
   if(selector)selector.onchange=refresh;refresh();
  };
 }
}
window.KokiBasket={monter,regles,saison,gestion,points};

})();
