/* Ponto central da contagem de vinhos — Cloudflare Worker + KV.
 * Recebe do leitor (Chrome/Berne, Brave/Lacavi) somente adega,
 * data/hora, nº de pedidos e garrafas por rótulo. Nenhum dado de
 * comprador, pedido ou conta. A aba Totais busca as duas adegas aqui.
 * Chave simples compartilhada com o bookmarklet/página: o dado não é
 * sensível, a chave só evita escrita aberta óbvia. */
const CHAVE_SYNC = '62b1c2807320eec9142dcd8fefcf6533';
const ADEGAS = ['Adega Berne', 'Lacavi'];
const VINHOS = [
  'Alma Negra', 'Angélica Cabernet Sauvignon', 'Angélica Chardonnay',
  'Angélica Malbec', 'Cordeiro', 'DV Cabernet Malbec', 'DV Malbec-Malbec',
  'El Enemigo Malbec', 'Luigi Bosca Malbec', 'Nicolás Catena Bonarda',
  'Rutini Cabernet Malbec',
];

function resposta(corpo, status) {
  return new Response(JSON.stringify(corpo), {
    status: status || 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, x-sync-key',
      'cache-control': 'no-store',
    },
  });
}

function validar(dados) {
  if (!dados || typeof dados !== 'object') return null;
  if (!ADEGAS.includes(dados.adega)) return null;
  if (!dados.porVinho || typeof dados.porVinho !== 'object') return null;
  const porVinho = {};
  let total = 0;
  for (const [nome, qtd] of Object.entries(dados.porVinho)) {
    if (!VINHOS.includes(nome)) return null;
    const n = Number(qtd);
    if (!Number.isInteger(n) || n < 0 || n > 100000) return null;
    if (n > 0) { porVinho[nome] = n; total += n; }
  }
  if (total === 0) return null;
  const pedidos = Number.isInteger(Number(dados.pedidos)) && Number(dados.pedidos) >= 0
    ? Number(dados.pedidos) : 0;
  const quando = dados.atualizadoEm && !Number.isNaN(Date.parse(dados.atualizadoEm))
    ? new Date(dados.atualizadoEm).toISOString() : new Date().toISOString();
  const dataContagem = dados.dataContagem && !Number.isNaN(Date.parse(dados.dataContagem))
    ? new Date(dados.dataContagem).toISOString() : quando;
  return { adega: dados.adega, porVinho, totalGarrafas: total, pedidos, atualizadoEm: quando, dataContagem };
}

async function tratar(request, env) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return resposta({ ok: true });
  if (request.headers.get('x-sync-key') !== CHAVE_SYNC) {
    return resposta({ ok: false, erro: 'chave inválida' }, 401);
  }
  if (request.method === 'POST' && url.pathname === '/total') {
    let dados;
    try { dados = await request.json(); } catch { return resposta({ ok: false, erro: 'JSON inválido' }, 400); }
    const valido = validar(dados);
    if (!valido) return resposta({ ok: false, erro: 'dados inválidos' }, 400);
    await env.TOTAIS.put(valido.adega, JSON.stringify(valido));
    return resposta({ ok: true, adega: valido.adega, atualizadoEm: valido.atualizadoEm });
  }
  if (request.method === 'GET' && url.pathname === '/totais') {
    const totais = {};
    for (const adega of ADEGAS) {
      const bruto = await env.TOTAIS.get(adega);
      if (bruto) {
        try { totais[adega] = JSON.parse(bruto); } catch { /* ignora registro quebrado */ }
      }
    }
    return resposta({ ok: true, totais });
  }
  return resposta({ ok: false, erro: 'rota não encontrada' }, 404);
}

export default { fetch: tratar };
export { tratar, validar };
