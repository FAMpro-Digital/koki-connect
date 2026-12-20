(function(){'use strict';
const api=()=>window.KokiClubsAPI;
const {n,b}=window.KokiClubsDom;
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
function nomCSV(c,kind){
 const discipline=c.discipline==='Football'?'football':c.discipline==='Basket-ball'?'basket':'academie';
 return discipline+'-'+kind+'.csv';
}
async function csv(name,rows){
 const escape=v=>{let s=String(v??'');if(/^\\s*[=+@\\-]/.test(s)||/^[\\t\\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const blob=new Blob(['\\uFEFF'+rows.map(r=>r.map(escape).join(';')).join('\\r\\n')],{type:'text/csv;charset=utf-8'});
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent||'')||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(ios&&typeof File==='function'&&navigator.share&&navigator.canShare){
  const file=new File([blob],name,{type:'text/csv'});
  if(navigator.canShare({files:[file]})){
   try{await navigator.share({files:[file]});return 'shared';}
   catch(e){if(e.name==='AbortError')return 'cancelled';}
  }
 }
 const url=URL.createObjectURL(blob);const link=n('a');link.href=url;link.download=name;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 return 'downloaded';
}
async function exporter(box,name,rows){
 if(rows.length<2){message(box,'Aucune donnée à exporter pour le moment.');return;}
 try{const result=await csv(name,rows);if(result==='downloaded')message(box,'Export CSV préparé.');}
 catch(e){message(box,'Export impossible. Réessayez.',true);}
}
function gestion(parent,c,cats){
 const kinds=c.role==='responsable'?['finance','dues','inventory',...(c.discipline==='Basket-ball'?['availability']:[])]:['availability'];
 const names={finance:'Finances',dues:'Cotisations des joueurs',inventory:'Inventaire du matériel',availability:'Disponibilité des joueurs'};
 for(const kind of kinds){
  const {d,box}=panel(parent,names[kind]);let started=false;
  d.ontoggle=()=>{if(!d.open||started)return;started=true;
   let cat=cats[0]?.[0]||'',players=[];const scope=n('div');box.append(scope);
   const selector=kind==='availability'?field(scope,'Catégorie',cat,'select',{options:cats}):null;
   const out=n('div',undefined,'kc-gestion-liste');box.append(out);
   async function refresh(){
    if(selector)cat=selector.value;
    out.replaceChildren(n('p','Chargement…'));
    if(kind==='availability'&&!cat){out.replaceChildren(n('p','Aucune catégorie attribuée.'));return;}
    const base={club_id:c.id,kind,...(kind==='availability'?{categorie_id:cat}:{})};
    try{
     const [rows,ps]=await Promise.all([api().academyOps('list',base),kind==='availability'||kind==='dues'?api().api('players_list',{club_id:c.id,categorie_id:kind==='availability'?cat:null}):Promise.resolve([])]);players=ps;out.replaceChildren();
     if(kind==='dues'){
      const due=rows.reduce((s,r)=>s+Number(r.data.amount),0),paid=rows.reduce((s,r)=>s+Number(r.data.paid),0);
      out.append(n('p','Dû : '+due+' FCFA · Versé : '+paid+' FCFA · Reste : '+(due-paid)+' FCFA'));
      out.append(b('Exporter les cotisations CSV',()=>exporter(out,nomCSV(c,'cotisations'),[['Joueur','Mois','Dû','Versé','Échéance'],...rows.map(r=>[([players.find(p=>p.id===r.player_id)?.prenom,players.find(p=>p.id===r.player_id)?.nom].filter(Boolean).join(' ')),r.data.period,r.data.amount,r.data.paid,r.data.date])])));
     }
     if(kind==='finance'){
      const [dues,players]=await Promise.all([api().academyOps('list',{club_id:c.id,kind:'dues'}),api().api('players_list',{club_id:c.id,categorie_id:null}).catch(()=>[])]);
      const collected=dues.reduce((s,r)=>s+Number(r.data.paid),0);
      const paid=rows.filter(r=>r.data.status==='payé');const incoming=collected+paid.filter(r=>r.data.type!=='dépense').reduce((s,r)=>s+Number(r.data.amount),0);
      const outgoing=paid.filter(r=>r.data.type==='dépense').reduce((s,r)=>s+Number(r.data.amount),0);
      out.append(n('p','Entrées : '+incoming+' FCFA · Dépenses : '+outgoing+' FCFA · Solde : '+(incoming-outgoing)+' FCFA'));
      out.append(n('p','Dont cotisations versées : '+collected+' FCFA. Les cotisations sont incluses automatiquement dans le solde.','kc-meta'));
      out.append(b('Exporter le registre CSV',()=>exporter(out,nomCSV(c,'finances'),[
       ['Libellé','Type','Montant','Montant payé','Date ou échéance','Statut'],
       ...rows.map(r=>[r.data.label,r.data.type,r.data.amount,r.data.status==='payé'?r.data.amount:0,r.data.date,r.data.status]),
       ...dues.map(r=>{const p=players.find(p=>p.id===r.player_id);return ['Cotisation '+[p?.prenom,p?.nom,r.data.period].filter(Boolean).join(' '),'cotisation',r.data.amount,r.data.paid,r.data.date,r.data.paid>=r.data.amount?'payée':r.data.paid>0?'partielle':'impayée'];})
      ])));
     }
     const editor=n('div');const add=b('Ajouter une fiche',()=>edit(null));out.append(add,editor);
     function edit(row){
      editor.replaceChildren();const f=form(editor),v=row?.data||{},fields={};
      if(kind==='availability'||kind==='dues')fields.player=field(f,'Joueur',row?.player_id||'','select',{options:[['','Choisir'],...players.map(p=>[p.id,p.prenom+' '+p.nom])]});
      else fields.label=field(f,'Libellé',v.label||'','text',{maxLength:120});
      if(kind==='finance'){
       fields.type=field(f,'Type',v.type||'recette','select',{options:['recette','dépense'].map(x=>[x,x])});
       fields.amount=field(f,'Montant (FCFA)',v.amount??0,'number',{max:999999999});
       fields.status=field(f,'Statut',v.status||'prévu','select',{options:['prévu','payé'].map(x=>[x,x])});
      }else if(kind==='dues'){
       fields.period=field(f,'Mois de cotisation',v.period||new Date().toISOString().slice(0,7),'month');
       fields.amount=field(f,'Montant dû (FCFA)',v.amount??0,'number',{max:999999999,min:1});
       fields.paid=field(f,'Montant versé (FCFA)',v.paid??0,'number',{max:999999999});
      }else if(kind==='inventory'){
       fields.quantity=field(f,'Quantité',v.quantity??0,'number',{max:999999});
       fields.condition=field(f,'État',v.condition||'bon','select',{options:['neuf','bon','usé','à réparer','hors service'].map(x=>[x,x])});
      }else fields.status=field(f,'Disponibilité',v.status||'à confirmer','select',{options:['disponible','indisponible','à confirmer'].map(x=>[x,x])});
      fields.date=field(f,kind==='dues'?'Échéance':'Date',v.date||new Date().toISOString().slice(0,10),'date');
      if(kind==='availability')fields.fin=field(f,'Fin (facultative)',v.fin||'','date');
      submit(f,'Enregistrer',async()=>{
       const data=Object.fromEntries(Object.entries(fields).filter(([k])=>k!=='player').map(([k,e])=>[k,['amount','paid','quantity'].includes(k)?Number(e.value):e.value]));
       if((kind==='availability'||kind==='dues')&&!fields.player.value)throw Error('Choisissez un joueur.');
       await api().academyOps('save',{...base,...(row?{id:row.id,revision:row.revision}:{}),...((kind==='availability'||kind==='dues')?{player_id:fields.player.value}:{}),data});await refresh();
      });f.append(b('Fermer',()=>editor.replaceChildren()));
     }
     const fiches=n('div',undefined,'kc-gestion-fiches');out.append(fiches);
     for(const row of rows){const r=row.data;const name=(kind==='availability'||kind==='dues')?(players.find(p=>p.id===row.player_id)?.prenom||'')+' '+(players.find(p=>p.id===row.player_id)?.nom||''):r.label;
      const line=n('div',undefined,'kc-gestion-fiche');const description=n('p',[name,r.type,r.amount!=null?r.amount+' FCFA':'',r.quantity!=null?'Qté '+r.quantity:'',r.condition,r.status,r.period,r.paid!=null?'Versé '+r.paid+' FCFA · '+(r.paid>=r.amount?'Payée':r.paid>0?'Partielle':r.date<new Date().toISOString().slice(0,10)?'En retard':'Impayée'):'',r.date,r.fin].filter(Boolean).join(' · '));
      const actions=n('div',undefined,'kc-gestion-actions');actions.append(b('Modifier',()=>edit(row),'sp-bouton kc-gestion-secondaire'),b('Supprimer',async()=>{if(!confirm('Supprimer cette fiche ?'))return;try{await api().academyOps('delete',{...base,id:row.id,revision:row.revision});await refresh();}catch(e){message(out,e.message,true);}},'sp-bouton kc-gestion-secondaire'));line.append(description,actions);fiches.append(line);
     }
    }catch(e){out.replaceChildren();message(out,e.message,true);out.append(b('Réessayer',refresh));}
   }
   if(selector)selector.onchange=refresh;refresh();
  };
 }
}
window.KokiAcademyGestion={ouvrir:gestion,csv,nomCSV};
})();
