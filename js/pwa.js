'use strict';

// ---------------------------------------------------------------------------
// PWA: service worker e instalação.
// ---------------------------------------------------------------------------

// Regista o service worker: a aplicação passa a abrir sem ligação e pode ser instalada.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker não registado:', err));
  });
}

// Botão «Instalar a aplicação…» (menu Quiz Creator).
// 1. Web Install API: navigator.install() instala este documento, a partir do
//    manifesto (que tem de ter "id"). Precisa de um gesto da pessoa (o clique).
// 2. Sem ela, nos browsers Chromium: o evento beforeinstallprompt.
// 3. Sem nenhum dos dois (Safari, Firefox) ou já instalada, ou na app de Windows: o botão fica escondido.
(() => {
  const button = document.getElementById('btn-install');
  if (!button) return;

  const installed = () => window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: window-controls-overlay)').matches
    || navigator.standalone === true;
  const insideDesktopApp = !!window.__TAURI__;
  let deferredPrompt = null;

  const update = () => {
    const can = 'install' in navigator || deferredPrompt !== null;
    button.hidden = insideDesktopApp || installed() || !can;
  };

  window.addEventListener('beforeinstallprompt', event => {
    // Guarda o pedido para o mostrar quando a pessoa carregar no botão.
    event.preventDefault();
    deferredPrompt = event;
    update();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    button.hidden = true;
    if (typeof toast === 'function') toast('Aplicação instalada.');
  });

  window.matchMedia('(display-mode: standalone)').addEventListener('change', update);

  button.addEventListener('click', async () => {
    if ('install' in navigator) {
      try {
        await navigator.install();
        // O evento appinstalled trata do resto.
      } catch (err) {
        if (err && err.name === 'AbortError') return; // a pessoa cancelou
        console.warn('navigator.install falhou:', err);
        // Se o browser recusar (p. ex. manifesto inválido), tenta o pedido clássico.
        if (deferredPrompt) await classicPrompt();
        else if (typeof tell === 'function') tell('O browser não deixou instalar a aplicação agora. Podes instalá-la pelo menu do browser.', 'Não foi possível instalar');
      }
      return;
    }
    if (deferredPrompt) await classicPrompt();
  });

  async function classicPrompt() {
    const prompt = deferredPrompt;
    deferredPrompt = null;
    prompt.prompt();
    await prompt.userChoice.catch(() => null);
    update();
  }

  update();
})();
