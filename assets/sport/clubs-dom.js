// Clubs & Académies — utilitaires d'affichage communs au site public et à l'espace académie.
// Chargé avant clubs-public.js et club-space.js. Aucune insertion de HTML brut : tout passe par textContent.
(function(root){'use strict';
const FUSEAU='Africa/Dakar';
function n(tag,text,cls){const e=document.createElement(tag);if(text!==undefined&&text!==null)e.textContent=text;if(cls)e.className=cls;return e;}
function b(text,fn,cls){const e=n('button',text,cls||'sp-bouton');e.type='button';e.onclick=fn;return e;}
const jour=d=>new Date(d).toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short',timeZone:FUSEAU});
const heure=d=>new Date(d).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:FUSEAU});
root.KokiClubsDom=Object.freeze({FUSEAU,n,b,jour,heure});
})(typeof window!=='undefined'?window:globalThis);
