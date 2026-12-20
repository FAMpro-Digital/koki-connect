// Une version en attente s'active lorsque toutes les fenêtres de l'application sont fermées.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  function signalerMiseAJour() {
    if (document.getElementById('koki-update')) return;
    const message = document.createElement('p');
    message.id = 'koki-update';
    message.setAttribute('role', 'status');
    message.textContent = 'Mise à jour prête. Enregistrez votre travail, puis fermez toutes les fenêtres KOKI CONNECT et rouvrez l’application.';
    document.body.append(message);
  }
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) signalerMiseAJour();
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (worker) worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) signalerMiseAJour();
      });
    });
    reg.update().catch(() => {});
  }).catch(() => {});
}
if (typeof window !== 'undefined') {
  function signalerConnexion() {
    const connexion = navigator.connection;
    const faible = !navigator.onLine || ['slow-2g', '2g'].includes(connexion?.effectiveType);
    let message = document.getElementById('koki-connexion-faible');
    if (!faible) { if (message) message.remove(); return; }
    if (!message) {
      message = document.createElement('p');
      message.id = 'koki-connexion-faible';
      message.setAttribute('role', 'status');
      message.textContent = 'Connexion faible ou indisponible. Certaines informations peuvent être indisponibles.';
      document.body.prepend(message);
    }
  }
  window.addEventListener('online', signalerConnexion);
  window.addEventListener('offline', signalerConnexion);
  navigator.connection?.addEventListener('change', signalerConnexion);
  signalerConnexion();
}
