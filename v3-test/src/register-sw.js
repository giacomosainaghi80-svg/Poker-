const syncPokerViewport = () => {
  const height = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  document.documentElement.style.setProperty('--poker-vh', Math.round(height) + 'px');
};
syncPokerViewport();
window.addEventListener('resize', syncPokerViewport, { passive: true });
if (window.visualViewport) window.visualViewport.addEventListener('resize', syncPokerViewport, { passive: true });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let hasController = Boolean(navigator.serviceWorker.controller);
  let changing = false;
  const showUpdate = () => {
    if (document.getElementById('v3UpdateReady')) return;
    const box = document.createElement('div');
    box.id = 'v3UpdateReady';
    box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;z-index:1000;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(92%,420px);padding:10px;border:1px solid #e9bd62;border-radius:12px;background:#101d18;color:#f7f4ea;box-shadow:0 12px 30px rgba(0,0,0,.45);text-align:center;font:14px system-ui';
    box.append(document.createTextNode('A new Poker Score version is ready. '));
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = 'Reload now';
    button.style.cssText = 'margin-left:8px;min-height:38px;padding:0 12px;border:0;border-radius:9px;background:#e9bd62;color:#201400;font-weight:800';
    button.onclick = () => location.reload();
    box.append(button); document.body.append(box);
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hasController) { hasController = true; return; }
    if (changing) return;
    changing = true;
    if (!document.body.classList.contains('v3-active-hand') && sessionStorage.getItem('pokerV3TestReloaded') !== '1') {
      sessionStorage.setItem('pokerV3TestReloaded', '1');
      location.reload();
    } else showUpdate();
  });
  window.addEventListener('load', () => {
    setTimeout(() => sessionStorage.removeItem('pokerV3TestReloaded'), 5000);
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((registration) => registration.update()).catch(() => {
      // The app remains usable online if shell caching is unavailable.
    });
  });
}
