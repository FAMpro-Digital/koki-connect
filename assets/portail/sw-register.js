// Versions de l'application : mise à jour sûre (jamais pendant une saisie) et signalement « Connexion faible ».
// - Une nouvelle version s'installe en entier en arrière-plan (sw.js) ; elle ne prend la main que sur demande de la page.
// - La page la demande dès qu'aucun champ n'est en cours de saisie, puis se recharge : aucun formulaire perdu.
// - La connexion est testée pour de bon (petit fichier pwa-version.json, jamais mis en cache), sans dépendre de
//   navigator.connection (absent sur iPhone/Safari et Firefox).
(function () {
  'use strict';
  const SEUIL_LENT = 2500;        // ms : au-delà, la connexion est dite faible
  const DELAI_SONDE = 4000;       // ms : sans réponse, la connexion est dite faible
  const CONTROLE_MAJ = 5 * 60e3;  // vérification d'une nouvelle version, page visible
  const SONDE_REGULIERE = 60e3;   // test de connexion, page visible
  const SONDE_RAPIDE = 15e3;      // test de connexion tant que la connexion est faible
  const sw = 'serviceWorker' in navigator;
  const protege = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  let aUnControleur = sw && !!navigator.serviceWorker.controller; // faux à la toute première visite, avant la prise de contrôle
  let registration = null, demande = false, rechargement = false, prete = false, derniereMaj = 0, minuteSonde = 0;

  // Vrai si l'utilisateur a commencé à remplir quelque chose (champ modifié, fichier choisi, case cochée).
  function saisieEnCours() {
    for (const c of document.querySelectorAll('input,textarea,select,[contenteditable="true"],[contenteditable=""]')) {
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName)) { if (c.textContent.trim()) return true; continue; }
      if (c.tagName === 'SELECT') {
        const defaut = Math.max(0, Array.from(c.options).findIndex(o => o.defaultSelected));
        if (c.selectedIndex !== defaut) return true;
        continue;
      }
      if (c.tagName === 'INPUT') {
        const t = c.type;
        if (['hidden', 'button', 'submit', 'reset', 'image', 'search', 'range', 'color'].includes(t)) continue;
        if (t === 'checkbox' || t === 'radio') { if (c.checked !== c.defaultChecked) return true; continue; }
        if (t === 'file') { if (c.files && c.files.length) return true; continue; }
      }
      if (c.value && c.value !== c.defaultValue) return true;
    }
    return false;
  }

  function creer(tag, id, classe, texte) {
    const n = document.createElement(tag);
    n.id = id; n.className = classe;
    if (texte) n.textContent = texte;
    return n;
  }

  // ---- Mise à jour ----
  function afficherMiseAJour(occupe) {
    let zone = document.getElementById('koki-update');
    if (!zone) {
      zone = creer('div', 'koki-update', 'koki-maj');
      zone.setAttribute('role', 'status');
      zone.append(creer('p', 'koki-update-texte', 'koki-maj-texte'));
      const bouton = creer('button', 'koki-update-bouton', 'koki-maj-bouton', 'Mettre à jour maintenant');
      bouton.type = 'button';
      bouton.addEventListener('click', () => appliquer(true));
      zone.append(bouton);
      document.body.append(zone);
    }
    zone.querySelector('p').textContent = occupe
      ? 'Nouvelle version prête. Terminez votre saisie : la mise à jour se fera ensuite, sans perdre ce que vous avez écrit.'
      : 'Nouvelle version prête. Mise à jour en cours…';
  }

  function recharger() {
    if (rechargement) return;
    rechargement = true;
    location.reload();
  }

  function appliquer(forcer) {
    if (!prete) return;
    if (!forcer && saisieEnCours()) { afficherMiseAJour(true); return; }
    const attente = registration && registration.waiting;
    if (attente) { demande = true; attente.postMessage({ type: 'SKIP_WAITING' }); } else recharger();
  }

  function versionPrete() {
    prete = true;
    afficherMiseAJour(saisieEnCours());
    appliquer(false);
  }

  function surveiller(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) versionPrete();
    });
  }

  function verifierVersion() {
    if (!registration) return;
    derniereMaj = Date.now();
    registration.update().catch(() => {});
  }

  // ---- Connexion ----
  function afficherConnexion(faible) {
    let zone = document.getElementById('koki-connexion-faible');
    if (!faible) { if (zone) zone.remove(); return; }
    if (!zone) {
      zone = creer('div', 'koki-connexion-faible', 'koki-connexion');
      zone.setAttribute('role', 'status');
      zone.append(creer('strong', 'koki-connexion-titre', 'koki-connexion-titre', 'Connexion faible'));
      zone.append(creer('span', 'koki-connexion-detail', 'koki-connexion-detail'));
      document.body.prepend(zone);
    }
    zone.querySelector('span').textContent = sw && navigator.serviceWorker.controller
      ? ' — dernière version enregistrée sur cet appareil'
      : '';
  }

  async function sonder() {
    clearTimeout(minuteSonde);
    let lent = !navigator.onLine;
    if (!lent) {
      const controle = new AbortController();
      const arret = setTimeout(() => controle.abort(), DELAI_SONDE);
      const debut = performance.now();
      try {
        // Toute réponse HTTP prouve que le serveur répond (404 en développement local, par exemple).
        await fetch('pwa-version.json?t=' + Date.now(), { cache: 'no-store', credentials: 'omit', signal: controle.signal });
        lent = performance.now() - debut > SEUIL_LENT;
      } catch { lent = true; } finally { clearTimeout(arret); }
    }
    afficherConnexion(lent);
    if (!lent && Date.now() - derniereMaj > 60e3) verifierVersion();
    minuteSonde = setTimeout(sonder, lent ? SONDE_RAPIDE : SONDE_REGULIERE);
  }

  window.addEventListener('online', sonder);
  window.addEventListener('offline', () => { clearTimeout(minuteSonde); afficherConnexion(true); minuteSonde = setTimeout(sonder, SONDE_RAPIDE); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    sonder();
    if (prete) appliquer(false);
  });
  sonder();

  // ---- Service Worker ----
  if (!sw || !protege) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // La première prise de contrôle (installation initiale) n'est pas une mise à jour.
    const premiere = !aUnControleur;
    aUnControleur = true;
    if (premiere || rechargement) return;
    // Cas normal : la page l'a demandé. Cas de migration (ancien worker remplacé) : jamais pendant une saisie.
    if (demande || !saisieEnCours()) recharger(); else { prete = true; afficherMiseAJour(true); }
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    registration = reg;
    if (reg.waiting && navigator.serviceWorker.controller) versionPrete();
    reg.addEventListener('updatefound', () => surveiller(reg.installing));
    surveiller(reg.installing);
    verifierVersion();
    setInterval(() => { if (document.visibilityState === 'visible') verifierVersion(); }, CONTROLE_MAJ);
    // Une nouvelle version en attente s'applique dès que la saisie est terminée.
    setInterval(() => { if (prete && !rechargement && !saisieEnCours()) appliquer(false); }, 3000);
  }).catch(() => {});
})();
