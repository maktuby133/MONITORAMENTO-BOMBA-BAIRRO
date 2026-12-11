(function () {
  'use strict';
  // Preencha com o endereço HTTPS onde o serviço de avisos foi publicado.
  const PUSH_API_URL = 'https://agua-bairro-avisos.sedatela.workers.dev';
  const keyLocal = 'aguaBairro_webpush_v1';
  const card = document.createElement('div');
  card.id = 'localNotifyCard';
  card.innerHTML = '<div class="notify-line"><div><h3>🔔 Avisos da bomba</h3>' +
    '<p>Receba avisos mesmo com o aplicativo fechado.</p></div>' +
    '<button type="button" class="btn primary" id="localNotifyButton" disabled>Ativar avisos</button></div>' +
    '<div id="localNotifyStatus" role="status" aria-live="polite"></div>';
  const target = document.getElementById('publicAlerts');
  target.before(card);
  const button = card.querySelector('button');
  const status = card.querySelector('[role="status"]');
  let registration, appKey, enabled = false;
  const base = PUSH_API_URL.replace(/\/+$/, '');

  function label() {
    button.textContent = enabled ? 'Desativar avisos' : 'Ativar avisos';
    button.disabled = false;
    status.textContent = enabled ? 'Avisos ativados neste aparelho.' : 'Avisos desativados neste aparelho.';
  }
  function saved(value) {
    try {
      if (value !== undefined) localStorage.setItem(keyLocal, value ? '1' : '0');
      return localStorage.getItem(keyLocal) === '1';
    } catch { return false; }
  }
  async function api(path, data) {
    const options = { cache: 'no-store', signal: AbortSignal.timeout(15000) };
    if (data !== undefined) Object.assign(options, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
    const response = await fetch(base + path, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Erro no serviço de avisos.');
    return result;
  }
  async function prepare() {
    if (!isSecureContext || location.protocol === 'file:') {
      status.textContent = 'Abra a página publicada em HTTPS para ativar os avisos.';
      return;
    }
    if (!('PushManager' in window) || !('serviceWorker' in navigator) || !('Notification' in window)) {
      status.textContent = 'O modo atual do navegador não oferece Web Push. No iPhone ou iPad, abra o painel pela tela de início.';
      return;
    }
    if (Notification.permission === 'denied') {
      status.textContent = 'Permissão bloqueada. Libere as notificações nos ajustes do aparelho.';
      return;
    }
    if (!base.startsWith('https://')) {
      status.textContent = 'O serviço de avisos ainda precisa ser configurado.';
      return;
    }
    status.textContent = 'Preparando avisos…';
    try {
      const scoped = await navigator.serviceWorker.register('./push-service-worker.js', { scope: './', updateViaCache: 'none' });
      registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(() => reject(new Error('O app demorou para iniciar. Reabra e tente novamente.')), 15000))
      ]);
      if (!registration.active || registration.active.scriptURL !== new URL('./push-service-worker.js', location.href).href) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            navigator.serviceWorker.removeEventListener('controllerchange', check);
            reject(new Error('Feche e reabra o app para concluir a atualização.'));
          }, 12000);
          function check() {
            if (scoped.active?.scriptURL !== new URL('./push-service-worker.js', location.href).href) return;
            clearTimeout(timer);
            navigator.serviceWorker.removeEventListener('controllerchange', check);
            resolve();
          }
          navigator.serviceWorker.addEventListener('controllerchange', check);
          check();
        });
      }
      registration = scoped;
      const config = await api('/key');
      appKey = config.publicKey;
      if (typeof appKey !== 'string' || !appKey) throw new Error('Chave pública do serviço indisponível.');
      enabled = saved() && !!(await registration.pushManager.getSubscription());
      label();
    } catch (error) {
      status.textContent = error.message || 'Serviço de avisos indisponível.';
    }
  }

  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      if (enabled) {
        const sub = await registration.pushManager.getSubscription();
        if (sub) {
          await api('/unsubscribe', { endpoint: sub.endpoint });
          await sub.unsubscribe();
        }
        enabled = false;
      } else {
        // O pedido nativo é iniciado diretamente pelo toque do morador.
        const permissao = Notification.permission === 'default' &&
            typeof Notification.requestPermission === 'function'
          ? await Notification.requestPermission()
          : Notification.permission;
        if (permissao !== 'granted') {
          throw new Error(permissao === 'denied'
            ? 'Permissão bloqueada. Libere as notificações nos ajustes do aparelho.'
            : 'Permita as notificações na janela do navegador para continuar.');
        }
        const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
        await api('/subscribe', sub.toJSON());
        enabled = true;
      }
      saved(enabled);
      label();
    } catch (error) {
      label();
      status.textContent = Notification.permission === 'denied'
        ? 'Permissão bloqueada. Libere as notificações nos ajustes do aparelho.'
        : error.message || 'Não foi possível atualizar os avisos.';
    }
  });
  prepare();
})();
