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
  const CHAVE_HISTORICO = 'contagem-vinhos-historico-v1';
  const RETENCAO_MS = 30 * 24 * 60 * 60 * 1000;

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
    const dataContagem = dados.dataContagem && !Number.isNaN(Date.parse(dados.dataContagem))
      ? new Date(dados.dataContagem).toISOString() : quando;
    return { adega, porVinho, totalGarrafas: total, pedidos, atualizadoEm: quando, dataContagem };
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
    let dataContagem = null;
    for (const linha of linhas) {
      const mData = linha.match(/^Data:\s*(\d{2})\/(\d{2})\/(\d{4})/);
      if (mData) dataContagem = new Date(`${mData[3]}-${mData[2]}-${mData[1]}T12:00:00-03:00`).toISOString();
      const mPedido = linha.match(/\((\d+)\s+pedido/);
      if (mPedido && /acumulado|página atual/i.test(linha)) pedidos = parseInt(mPedido[1], 10);
      const m = linha.match(/^-?\s*(.+?):\s*(\d+)$/);
      if (!m) continue;
      const vinho = VINHOS.find((v) => normalizar(v) === normalizar(m[1]));
      if (vinho) porVinho[vinho] = (porVinho[vinho] || 0) + parseInt(m[2], 10);
    }
    return validarTotal({ adega, porVinho, pedidos, atualizadoEm: new Date().toISOString(), dataContagem });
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

  function diaSP(isoOuData) {
    const d = isoOuData ? new Date(isoOuData) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }
  function dataBR(isoOuData) {
    const dia = diaSP(isoOuData);
    if (!dia) return '';
    const [a, m, d] = dia.split('-');
    return `${d}/${m}/${a}`;
  }

  /* Avisos de data: total de outro dia ou adegas de datas diferentes. */
  function avisosDatas(totais, agora) {
    const avisos = [];
    const hoje = diaSP(agora);
    const dias = {};
    for (const adega of ADEGAS) {
      const t = totais[adega];
      if (!t) continue;
      const dia = diaSP(t.dataContagem || t.atualizadoEm);
      dias[adega] = dia;
      if (dia && dia !== hoje) {
        avisos.push(`O total da ${adega} é de ${dataBR(t.dataContagem || t.atualizadoEm)}, não de hoje (${dataBR(agora)}).`);
      }
    }
    const presentes = Object.values(dias).filter(Boolean);
    if (presentes.length === 2 && presentes[0] !== presentes[1]) {
      avisos.push('As duas adegas são de datas diferentes — o total combinado mistura os dias.');
    }
    return avisos;
  }

  /* Relatório no formato enviado à Bruna (prints de 25/12/2026, grafias
   * dele): Lacave, Berni e Total De Vendas automáticos da contagem,
   * vinhos em ordem alfabética, "<vinho>  NG". O bloco de compra é
   * MANUAL (estoque): só entra o que David escolher, nunca calculado. */
  function blocoBruna(titulo, porVinho, data) {
    const linhas = [titulo, `Data: ${data}`];
    for (const vinho of [...VINHOS].sort((a, b) => a.localeCompare(b, 'pt-BR'))) {
      const qtd = porVinho && porVinho[vinho];
      if (qtd > 0) linhas.push(`${vinho}  ${qtd}G`);
    }
    return linhas.join('\n');
  }
  function gerarRelatorioBruna(totais, opcoes) {
    const o = opcoes || {};
    const data = o.data || dataBR(o.agora);
    const combinado = combinar(totais);
    const blocos = [
      blocoBruna('Lacave', totais.Lacavi ? totais.Lacavi.porVinho : {}, data),
      blocoBruna('Berni', totais['Adega Berne'] ? totais['Adega Berne'].porVinho : {}, data),
      blocoBruna('Total De Vendas', combinado.porVinho, data),
    ];
    return blocos.join('\n\n');
  }
  /* Compra: porVinho escolhido manualmente por David (estoque). */
  function gerarRelatorioCompra(porVinhoManual, opcoes) {
    const o = opcoes || {};
    const data = o.data || dataBR(o.agora);
    return blocoBruna('Garrafas Para Compra', porVinhoManual || {}, data);
  }


  /* Histórico de contagens sincronizadas: só os últimos 30 dias.
   * A poda roda ao carregar/mesclar — o que passar de 30 dias sai. */
  function podarHistorico(historico, agora) {
    const limite = (agora ? Date.parse(agora) : Date.now()) - RETENCAO_MS;
    const vistos = new Set();
    return (Array.isArray(historico) ? historico : [])
      .map((e) => (e ? validarTotal({ ...e, adega: e.adega }) : null))
      .filter((e) => e && Date.parse(e.atualizadoEm) >= limite)
      .filter((e) => {
        const id = `${e.adega}|${e.atualizadoEm}|${e.totalGarrafas}|${e.pedidos}`;
        if (vistos.has(id)) return false;
        vistos.add(id); return true;
      })
      .sort((a, b) => Date.parse(b.atualizadoEm) - Date.parse(a.atualizadoEm));
  }
  function carregarHistorico(storage, agora) {
    try {
      const bruto = JSON.parse(storage.getItem(CHAVE_HISTORICO) || '[]');
      const podado = podarHistorico(bruto, agora);
      if (Array.isArray(bruto) && podado.length !== bruto.length) salvarHistorico(storage, podado);
      return podado;
    } catch { return []; }
  }
  function salvarHistorico(storage, historico) {
    try { storage.setItem(CHAVE_HISTORICO, JSON.stringify(historico)); return true; } catch { return false; }
  }
  function mesclarHistorico(storage, remotos, agora) {
    const juntos = podarHistorico([...(remotos || []), ...carregarHistorico(storage, agora)], agora);
    salvarHistorico(storage, juntos);
    return juntos;
  }
  /* Agrupa por dia (America/Sao_Paulo), mais recente primeiro. */
  function agruparHistorico(historico) {
    const dias = [];
    for (const e of podarHistorico(historico)) {
      const dia = diaSP(e.atualizadoEm);
      let grupo = dias.find((g) => g.dia === dia);
      if (!grupo) { grupo = { dia, data: dataBR(e.atualizadoEm), entradas: [] }; dias.push(grupo); }
      grupo.entradas.push(e);
    }
    return dias;
  }

  /* Ponto central (Cloudflare Worker + KV): busca Berne + Lacavi
   * sincronizados pelo leitor em qualquer navegador. Só adega,
   * data/hora, pedidos e garrafas por rótulo — sem dado de comprador. */
  const URL_SYNC = 'https://vinhos.ocalculista.com';
  const CHAVE_SYNC = '62b1c2807320eec9142dcd8fefcf6533';
  async function buscarSync(fetchFn) {
    const buscar = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!buscar) return { ok: false, erro: 'sem fetch', totais: {}, historico: [] };
    try {
      const resp = await buscar(`${URL_SYNC}/totais`, { headers: { 'x-sync-key': CHAVE_SYNC }, signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
      if (!resp.ok) return { ok: false, erro: `HTTP ${resp.status}`, totais: {}, historico: [] };
      const corpo = await resp.json();
      const totais = {};
      for (const adega of ADEGAS) {
        const bruto = corpo && corpo.totais && corpo.totais[adega];
        if (bruto) {
          const valido = validarTotal({ ...bruto, adega });
          if (valido) totais[adega] = valido;
        }
      }
      return { ok: true, totais, historico: podarHistorico(corpo && corpo.historico) };
    } catch (erro) {
      return { ok: false, erro: String((erro && erro.message) || erro), totais: {}, historico: [] };
    }
  }
  /* Junta o central com o local: por adega, fica o mais recente. */
  function mesclarSync(storage, remotos) {
    const locais = carregar(storage);
    for (const adega of ADEGAS) {
      const remoto = remotos && remotos[adega];
      if (!remoto) continue;
      const local = locais[adega];
      if (!local || Date.parse(remoto.atualizadoEm) >= Date.parse(local.atualizadoEm)) {
        locais[adega] = remoto;
      }
    }
    salvar(storage, locais);
    return locais;
  }

  return { ADEGAS, VINHOS, validarTotal, lerHash, parseResumo, carregar, salvar, registrar, limpar, combinar,
    buscarSync, mesclarSync, URL_SYNC, podarHistorico, carregarHistorico, mesclarHistorico, agruparHistorico, RETENCAO_MS,
    diaSP, dataBR, avisosDatas, gerarRelatorioBruna, gerarRelatorioCompra };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TotaisVinhos;
}
