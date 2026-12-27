/* Testes da sincronização central: leitor envia, Totais busca/junta,
 * Worker valida chave/adega/rótulos. Sem rede: fetch e KV simulados. */
'use strict';
const assert = require('node:assert');
const Leitor = require('./leitor.js');
const Totais = require('./totais.js');

let passaram = 0;
async function teste(nome, fn) {
  await fn();
  passaram += 1;
  console.log(`ok ${passaram} - ${nome}`);
}
function storageFalso() {
  const mapa = new Map();
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
    removeItem: (k) => mapa.delete(k),
  };
}

(async () => {
  await teste('leitor envia só adega/pedidos/garrafas com a chave', async () => {
    let chamada = null;
    const fetchFalso = async (url, opcoes) => { chamada = { url, opcoes }; return { ok: true, status: 200 }; };
    const dados = { adega: 'Lacavi', porVinho: { 'Angélica Malbec': 12 }, totalGarrafas: 12, pedidos: 3, atualizadoEm: new Date().toISOString() };
    const r = await Leitor.enviarSync(dados, fetchFalso);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(chamada.url, 'https://vinhos.ocalculista.com/total');
    assert.ok(chamada.opcoes.headers['x-sync-key']);
    assert.deepStrictEqual(JSON.parse(chamada.opcoes.body), dados);
  });

  await teste('leitor offline: erro visível, sem quebrar', async () => {
    const r = await Leitor.enviarSync({ adega: 'Lacavi' }, async () => { throw new Error('offline'); });
    assert.strictEqual(r.ok, false);
    assert.match(r.erro, /offline/);
  });

  await teste('Totais busca as duas adegas e junta com o local mais recente', async () => {
    const agora = new Date().toISOString();
    const fetchFalso = async () => ({
      ok: true, status: 200,
      json: async () => ({ ok: true, totais: {
        'Adega Berne': { porVinho: { 'Alma Negra': 5 }, pedidos: 2, atualizadoEm: agora },
        Lacavi: { porVinho: { 'Angélica Malbec': 12 }, pedidos: 3, atualizadoEm: agora },
        'Adega Falsa': { porVinho: { 'Alma Negra': 99 }, pedidos: 9, atualizadoEm: agora },
      } }),
    });
    const r = await Totais.buscarSync(fetchFalso);
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(Object.keys(r.totais).sort(), ['Adega Berne', 'Lacavi']);
    const storage = storageFalso();
    const juntos = Totais.mesclarSync(storage, r.totais);
    assert.strictEqual(Totais.combinar(juntos).totalGarrafas, 17);
    assert.match(Totais.gerarRelatorioBruna(juntos), /Lacave[\s\S]*Angélica Malbec {2}12G/);
    assert.match(Totais.gerarRelatorioBruna(juntos), /Berni[\s\S]*Alma Negra {2}5G/);
  });

  await teste('Totais offline: aviso e local preservado', async () => {
    const r = await Totais.buscarSync(async () => { throw new Error('sem rede'); });
    assert.strictEqual(r.ok, false);
    assert.deepStrictEqual(r.totais, {});
  });

  /* Worker (ES module) com KV simulado. */
  const worker = await import('./sync-worker/worker.js');
  const kv = new Map();
  const env = { TOTAIS: {
    put: async (k, v) => kv.set(k, v),
    get: async (k) => (kv.has(k) ? kv.get(k) : null),
  } };
  const chave = { 'x-sync-key': '62b1c2807320eec9142dcd8fefcf6533', 'content-type': 'application/json' };

  await teste('Worker: sem chave, 401', async () => {
    const resp = await worker.tratar(new Request('https://vinhos.ocalculista.com/totais'), env);
    assert.strictEqual(resp.status, 401);
  });

  await teste('Worker: grava Berne e Lacavi e devolve as duas', async () => {
    for (const [adega, vinho, qtd] of [['Adega Berne', 'Alma Negra', 5], ['Lacavi', 'Angélica Malbec', 12]]) {
      const resp = await worker.tratar(new Request('https://vinhos.ocalculista.com/total', {
        method: 'POST', headers: chave,
        body: JSON.stringify({ adega, porVinho: { [vinho]: qtd }, pedidos: 2, atualizadoEm: new Date().toISOString() }),
      }), env);
      assert.strictEqual(resp.status, 200);
    }
    const resp = await worker.tratar(new Request('https://vinhos.ocalculista.com/totais', { headers: chave }), env);
    const corpo = await resp.json();
    assert.strictEqual(corpo.totais['Adega Berne'].totalGarrafas, 5);
    assert.strictEqual(corpo.totais.Lacavi.totalGarrafas, 12);
  });

  await teste('Worker: rejeita adega/rótulo fora da lista', async () => {
    for (const dados of [
      { adega: 'Outra', porVinho: { 'Alma Negra': 1 } },
      { adega: 'Lacavi', porVinho: { 'Vinho Inventado': 1 } },
      { adega: 'Lacavi', porVinho: { 'Alma Negra': -1 } },
    ]) {
      const resp = await worker.tratar(new Request('https://vinhos.ocalculista.com/total', {
        method: 'POST', headers: chave, body: JSON.stringify(dados),
      }), env);
      assert.strictEqual(resp.status, 400);
    }
  });


  const DIA = 24 * 60 * 60 * 1000;
  const diasAtras = (n) => new Date(Date.now() - n * DIA).toISOString();
  const post = (dados) => worker.tratar(new Request('https://vinhos.ocalculista.com/total', {
    method: 'POST', headers: chave, body: JSON.stringify(dados),
  }), env);
  const getTotais = async () => (await worker.tratar(
    new Request('https://vinhos.ocalculista.com/totais', { headers: chave }), env)).json();

  await teste('Worker: histórico guarda cada contagem e migra o atual', async () => {
    const corpo = await getTotais();
    assert.ok(Array.isArray(corpo.historico));
    assert.strictEqual(corpo.historico.length, 2); // Berne + Lacavi de hoje
    await post({ adega: 'Lacavi', porVinho: { 'Alma Negra': 3 }, pedidos: 1, atualizadoEm: diasAtras(1) });
    const depois = await getTotais();
    assert.strictEqual(depois.historico.length, 3);
    assert.strictEqual(depois.totais.Lacavi.totalGarrafas, 12); // atual não regrediu
  });

  await teste('Worker: poda 30 dias — 31 sai, 29 fica; reenvio não duplica', async () => {
    await post({ adega: 'Adega Berne', porVinho: { 'Alma Negra': 7 }, pedidos: 2, atualizadoEm: diasAtras(31) });
    const entrada29 = { adega: 'Adega Berne', porVinho: { 'Alma Negra': 8 }, pedidos: 2, atualizadoEm: diasAtras(29) };
    await post(entrada29); await post(entrada29);
    const corpo = await getTotais();
    const idades = corpo.historico.map((e) => Math.round((Date.now() - Date.parse(e.atualizadoEm)) / DIA));
    assert.ok(!idades.includes(31), `31 dias deveria sair: ${idades}`);
    assert.strictEqual(idades.filter((i) => i === 29).length, 1);
    assert.strictEqual(worker.podarHistorico([{ adega: 'Lacavi', atualizadoEm: diasAtras(30) }]).length, 1);
  });

  await teste('Totais: Atualizar busca dado novo e histórico poda/agrupa', async () => {
    let rodada = 0;
    const fetchFalso = async () => {
      rodada += 1;
      const qtd = rodada === 1 ? 5 : 9;
      return { ok: true, status: 200, json: async () => ({ ok: true,
        totais: { Lacavi: { porVinho: { 'Alma Negra': qtd }, pedidos: 1, atualizadoEm: new Date().toISOString() } },
        historico: [
          { adega: 'Lacavi', porVinho: { 'Alma Negra': qtd }, pedidos: 1, atualizadoEm: new Date().toISOString() },
          { adega: 'Lacavi', porVinho: { 'Alma Negra': 2 }, pedidos: 1, atualizadoEm: diasAtras(31) },
          { adega: 'Adega Berne', porVinho: { 'Alma Negra': 4 }, pedidos: 2, atualizadoEm: diasAtras(29) },
        ] }) };
    };
    const storage = storageFalso();
    const r1 = await Totais.buscarSync(fetchFalso);
    Totais.mesclarSync(storage, r1.totais);
    let hist = Totais.mesclarHistorico(storage, r1.historico);
    assert.strictEqual(Totais.carregar(storage).Lacavi.totalGarrafas, 5);
    assert.strictEqual(hist.length, 2); // 31 dias podado
    const r2 = await Totais.buscarSync(fetchFalso); // botão Atualizar
    Totais.mesclarSync(storage, r2.totais);
    hist = Totais.mesclarHistorico(storage, r2.historico);
    assert.strictEqual(Totais.carregar(storage).Lacavi.totalGarrafas, 9);
    const grupos = Totais.agruparHistorico(hist);
    assert.ok(grupos.length >= 2);
    assert.strictEqual(grupos[0].entradas[0].adega, 'Lacavi');
  });

  console.log(`\n${passaram} testes de sincronização passaram.`);
})().catch((erro) => { console.error(erro); process.exit(1); });
