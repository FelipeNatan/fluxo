/* =====================================================================
   Service Worker do Fluxo
   Guarda os arquivos essenciais para o app abrir offline (modo avião).

   Estratégia: entrega o que está no cache na hora e, em paralelo, busca
   a versão nova na rede para a próxima abertura.

   Ao publicar uma mudança grande, troque o número de VERSAO: isso apaga
   o cache antigo de uma vez.
   ===================================================================== */

const PREFIXO = 'fluxo-';
const VERSAO = PREFIXO + 'v1';

// Caminhos relativos: funcionam na raiz do domínio ou em subpasta (GitHub Pages)
const ESSENCIAIS = ['./', './index.html', './manifest.json'];

/* Instalação: baixa e guarda os arquivos essenciais. */
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSAO)
      .then((cache) => cache.addAll(ESSENCIAIS))
      .then(() => self.skipWaiting())
  );
});

/* Ativação: remove caches de versões antigas deste app (e só deste app). */
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(
        nomes
          .filter((nome) => nome.startsWith(PREFIXO) && nome !== VERSAO)
          .map((nome) => caches.delete(nome))
      ))
      .then(() => self.clients.claim())
  );
});

/* Requisições: cache primeiro, rede em segundo plano para atualizar. */
self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;

  // Só cuidamos de leituras (GET) do próprio site
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) return;

  evento.respondWith((async () => {
    const cache = await caches.open(VERSAO);
    const guardado = await cache.match(pedido, { ignoreSearch: true });

    // Busca na rede e atualiza o cache; sem conexão, devolve null
    const daRede = fetch(pedido)
      .then((resposta) => {
        if (resposta && resposta.ok) cache.put(pedido, resposta.clone());
        return resposta;
      })
      .catch(() => null);

    if (guardado) {
      evento.waitUntil(daRede); // mantém o worker vivo até a atualização terminar
      return guardado;
    }

    const resposta = await daRede;
    if (resposta) return resposta;

    // Offline e fora do cache: para navegação, entrega a página principal
    if (pedido.mode === 'navigate') {
      const pagina = await cache.match('./index.html');
      if (pagina) return pagina;
    }
    return Response.error();
  })());
});
