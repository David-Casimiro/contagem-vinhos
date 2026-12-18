/* Totais por adega — Contagem de Vinhos.
 * Recebe do leitor de tela (botão "Enviar para o site") somente adega,
 * quantidades por garrafa, nº de pedidos e data/hora, via hash da URL.
 * GitHub Pages é estático e cada navegador tem seu próprio armazenamento:
 * o Chrome recebe direto a Adega Berne e o Brave, a Lacavi. Para juntar as
 * duas num navegador só, cola-se o resumo copiado da outra adega.
 * Nenhum dado de comprador, pedido ou conta passa por aqui. */
const TotaisVinhos = (() => {
  'use strict';

  const ADEGAS = ['Adega Berne', 'Lacavi'];
  const VINHOS = [
    'Alma Negra', 'Angélica Cabernet Sauvignon', 'Angélica Chardonnay',
    'Angélica Malbec', 'Cordeiro', 'DV Cabernet Malbec', 'DV Malbec-Malbec',
    'El Enemigo Malbec', 'Luigi Bosca Malbec', 'Nicolás Catena Bonarda',
    'Rutini Cabernet Malbec',
  ];
  const CHAVE = 'contagem-vinhos-totais-v1';

  const normalizar = (texto) => String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  /* Valida um total recebido (hash ou colado). Retorna null se inválido —
   * nunca inventa adega, vinho ou quantidade. */
  function validarTotal(dados) {
    if (!dados || typeof dados !== 'object') return null;
    const adega = ADEGAS.find((a) => normalizar(a) === normalizar(dados.adega));
    if (!adega || !dados.porVinho || typeof dados.porVinho !== 'object') return null;
    const porVinho = {};
    let total = 0;
    for (const [nome, qtd] of Object.entries(dados.porVinho)) {
      const vinho = VINHOS.find((v) => normalizar(v) === normalizar(nome));
      const n = Number(qtd);
      if (!vinho || !Number.isInteger(n) || n < 0 || n > 100000) return null;
      if (n > 0) { porVinho[vinho] = (porVinho[vinho] || 0) + n; total += n; }
    }
    if (total === 0) return null;
    const pedidos = Number.isInteger(Number(dados.pedidos)) && Number(dados.pedidos) >= 0
      ? Number(dados.pedidos) : 0;
    const quando = dados.atualizadoEm && !Number.isNaN(Date.parse(dados.atualizadoEm))
      ? new Date(dados.atualizadoEm).toISOString() : new Date().toISOString();
    return { adega, porVinho, totalGarrafas: total, pedidos, atualizadoEm: quando };
  }

  /* Lê #dados=<JSON codificado> enviado pelo leitor. */
  function lerHash(hash) {
    try {
      const m = String(hash || '').match(/#dados=([^&]+)/);
      if (!m) return null;
      return validarTotal(JSON.parse(decodeURIComponent(m[1])));
    } catch { return null; }
  }

  /* Interpreta o resumo copiado pelo painel do leitor, ex.:
   *   Contagem de vinhos — Lacavi
   *   Total acumulado (2 pedido(s) em 1 página(s))
   *   DV Cabernet Malbec: 7
   *   ...
   *   Total: 10 garrafa(s) em 2 pedido(s) */
  function parseResumo(texto) {
    const linhas = String(texto || '').split('\n').map((l) => l.trim()).filter(Boolean);
    if (!linhas.length) return null;
    const adega = ADEGAS.find((a) => linhas.some((l) => normalizar(l).includes(normalizar(a))));
    if (!adega) return null;
    const porVinho = {};
    let pedidos = 0;
    for (const linha of linhas) {
      const mPedido = linha.match(/\((\d+)\s+pedido/);
      if (mPedido && /acumulado|página atual/i.test(linha)) pedidos = parseInt(mPedido[1], 10);
      const m = linha.match(/^-?\s*(.+?):\s*(\d+)$/);
      if (!m) continue;
      const vinho = VINHOS.find((v) => normalizar(v) === normalizar(m[1]));
      if (vinho) porVinho[vinho] = (porVinho[vinho] || 0) + parseInt(m[2], 10);
    }
    return validarTotal({ adega, porVinho, pedidos, atualizadoEm: new Date().toISOString() });
  }

  function carregar(storage) {
    try {
      const dados = JSON.parse(storage.getItem(CHAVE) || '{}');
      const saida = {};
      for (const adega of ADEGAS) {
        if (dados[adega]) {
          const valido = validarTotal({ ...dados[adega], adega });
          if (valido) saida[adega] = valido;
        }
      }
      return saida;
    } catch { return {}; }
  }

  function salvar(storage, totais) {
    try { storage.setItem(CHAVE, JSON.stringify(totais)); return true; } catch { return false; }
  }

  function registrar(storage, total) {
    const totais = carregar(storage);
    totais[total.adega] = total;
    salvar(storage, totais);
    return totais;
  }

  function limpar(storage) {
    try { storage.removeItem(CHAVE); } catch { /* segue */ }
    return {};
  }

  function combinar(totais) {
    const porVinho = {};
    let totalGarrafas = 0;
    let pedidos = 0;
    for (const adega of ADEGAS) {
      const t = totais[adega];
      if (!t) continue;
      pedidos += t.pedidos || 0;
      for (const [vinho, qtd] of Object.entries(t.porVinho)) {
        porVinho[vinho] = (porVinho[vinho] || 0) + qtd;
        totalGarrafas += qtd;
      }
    }
    return { porVinho, totalGarrafas, pedidos };
  }

  return { ADEGAS, VINHOS, validarTotal, lerHash, parseResumo, carregar, salvar, registrar, limpar, combinar };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TotaisVinhos;
}
