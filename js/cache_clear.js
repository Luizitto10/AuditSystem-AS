// Limpa TODOS os caches HTTP e service workers ao carregar (uma vez por sessao)
if (!sessionStorage.getItem('upcard_cache_cleared')) {
  try {
    if ('caches' in window) {
      caches.keys().then(names => names.forEach(n => caches.delete(n)));
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister()));
    }
    sessionStorage.setItem('upcard_cache_cleared', '1');
    console.log('[UpCard] cache HTTP e Service Workers limpos');
  } catch(e){ console.warn('cache clean:', e); }
}