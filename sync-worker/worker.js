/* Ponto central da contagem de vinhos — Cloudflare Worker + KV.
 * Recebe do leitor (Chrome/Berne, Brave/Lacavi) somente adega,
 * data/hora, nº de pedidos e garrafas por rótulo. Nenhum dado de
 * comprador, pedido ou conta. A aba Totais busca as duas adegas aqui.
 * Cada contagem sincronizada entra também no histórico (chave KV
 * "historico"), que guarda só os últimos 30 dias: a poda roda a cada
 * escrita e leitura, excluindo o que passar de 30 dias.
 * Chave simples compartilhada com o bookmarklet/página: o dado não é
 * sensível, a chave só evita escrita aberta óbvia. */
const CHAVE_SYNC = '62b1c2807320eec9142dcd8fefcf6533';
const ADEGAS = ['Adega Berne', 'Lacavi'];
const CHAVE_HISTORICO = 'historico';
const RETENCAO_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_HISTORICO = 500;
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


/* Histórico: lista de contagens (mais recente primeiro), só 30 dias. */
function podarHistorico(historico, agora) {
  const limite = (agora ? Date.parse(agora) : Date.now()) - RETENCAO_MS;
  return (Array.isArray(historico) ? historico : [])
    .filter((e) => e && ADEGAS.includes(e.adega) && Date.parse(e.atualizadoEm) >= limite)
    .sort((a, b) => Date.parse(b.atualizadoEm) - Date.parse(a.atualizadoEm))
    .slice(0, MAX_HISTORICO);
}
function mesmaContagem(a, b) {
  return a.adega === b.adega && a.atualizadoEm === b.atualizadoEm
    && a.totalGarrafas === b.totalGarrafas && a.pedidos === b.pedidos
    && JSON.stringify(a.porVinho) === JSON.stringify(b.porVinho);
}
/* Lê o histórico podado; na primeira vez (sem a chave), migra os
 * totais atuais das duas adegas para o histórico, sem perder nada.
 * Persiste quando migrou ou a poda removeu algo. */
async function carregarHistorico(env, agora) {
  const bruto = await env.TOTAIS.get(CHAVE_HISTORICO);
  let historico = null;
  if (bruto) { try { historico = JSON.parse(bruto); } catch { historico = null; } }
  let mudou = false;
  if (!Array.isArray(historico)) {
    historico = [];
    for (const adega of ADEGAS) {
      const atual = await env.TOTAIS.get(adega);
      if (!atual) continue;
      try { const v = validar(JSON.parse(atual)); if (v) historico.push(v); } catch { /* ignora */ }
    }
    mudou = true;
  }
  const podado = podarHistorico(historico, agora);
  if (podado.length !== historico.length) mudou = true;
  if (mudou) await env.TOTAIS.put(CHAVE_HISTORICO, JSON.stringify(podado));
  return podado;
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
    /* Total atual só avança: reenvio antigo não sobrescreve o novo. */
    const atualBruto = await env.TOTAIS.get(valido.adega);
    let atual = null;
    if (atualBruto) { try { atual = JSON.parse(atualBruto); } catch { atual = null; } }
    if (!atual || Date.parse(valido.atualizadoEm) >= Date.parse(atual.atualizadoEm)) {
      await env.TOTAIS.put(valido.adega, JSON.stringify(valido));
    }
    let historico = await carregarHistorico(env);
    if (!historico.some((e) => mesmaContagem(e, valido))) historico.push(valido);
    historico = podarHistorico(historico);
    await env.TOTAIS.put(CHAVE_HISTORICO, JSON.stringify(historico));
    return resposta({ ok: true, adega: valido.adega, atualizadoEm: valido.atualizadoEm, historico: historico.length });
  }
  if (request.method === 'GET' && url.pathname === '/totais') {
    const totais = {};
    for (const adega of ADEGAS) {
      const bruto = await env.TOTAIS.get(adega);
      if (bruto) {
        try { totais[adega] = JSON.parse(bruto); } catch { /* ignora registro quebrado */ }
      }
    }
    const historico = await carregarHistorico(env);
    return resposta({ ok: true, totais, historico });
  }
  if (request.method === 'GET' && url.pathname === '/historico') {
    return resposta({ ok: true, historico: await carregarHistorico(env) });
  }
  return resposta({ ok: false, erro: 'rota não encontrada' }, 404);
}

export default { fetch: tratar };
export { tratar, validar, podarHistorico, RETENCAO_MS };
