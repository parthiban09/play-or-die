/* The app part of the website: offline copy and the Install button. */
(() => {
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  const inApp = () => matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || navigator.standalone === true;
  if (inApp()) return;
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const macSafari = !ios && /Macintosh/.test(ua) && /Version\/(\d+).*Safari/.test(ua) && +RegExp.$1 >= 17;
  const b = document.createElement('button'), tip = document.createElement('p');
  let ask = null;
  b.id = 'bInstall'; b.type = 'button'; b.textContent = 'Install app'; b.hidden = !(ios || macSafari);
  tip.id = 'installTip'; tip.setAttribute('role', 'status'); tip.hidden = true;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; b.hidden = false; });
  addEventListener('appinstalled', () => { b.hidden = true; tip.hidden = true; });
  b.onclick = async () => {
    if (ask) { const a = ask; ask = null; b.hidden = true; a.prompt(); if ((await a.userChoice).outcome !== 'accepted') { ask = a; } return; }
    tip.textContent = ios ? 'Tap the Share button in your browser, then choose "Add to Home Screen".' : 'In the menu bar choose File, then "Add to Dock".';
    tip.hidden = !tip.hidden;
  };
  document.querySelector('#setup .tabs').after(b, tip);
})();
