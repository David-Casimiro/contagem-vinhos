/* Leitor de tela — Contagem de Vinhos (Adega Berne / Lacavi)
 * Bookmarklet de leitura local: roda na página de Vendas do Mercado Livre
 * já aberta e logada, lê os cards de pedido do DOM e explode os kits.
 * Sem login, sem API, sem enviar dados para fora, sem clicar em ações do ML.
 * Fonte única: gerar-leitor.cjs embute este arquivo em leitor.html. */
const LeitorVinhos = (() => {
  'use strict';

  const DV = 'DV Cabernet Malbec';
  const ALMA = 'Alma Negra';
  const ANG_CAB = 'Angélica Cabernet Sauvignon';
  const ANG_MAL = 'Angélica Malbec';
  const ENEMIGO = 'El Enemigo Malbec';
  const RUTINI = 'Rutini Cabernet Malbec';

  /* Composições de referência informadas por David. */
  const KITS = {
    'KIT 01': { [DV]: 1, [ALMA]: 1, [ENEMIGO]: 1, [ANG_MAL]: 1 },
    'KIT 02': { 'DV Malbec-Malbec': 1, [DV]: 1, [ALMA]: 1, [ANG_CAB]: 1 },
    'KIT 03': { [RUTINI]: 1, [ANG_CAB]: 1, [ALMA]: 1, [DV]: 1 },
    'KIT 04': { [ANG_MAL]: 3, [ANG_CAB]: 1 },
    'KIT 05': { [ANG_CAB]: 4 },
    'KIT 06': { [ALMA]: 1, [DV]: 1, [ANG_CAB]: 1 },
    'Caixa com 6': { [DV]: 6 },
  };

  /* Vinhos avulsos da lista atual (nome normalizado -> nome de exibição).
     Ordem importa: variantes específicas antes das genéricas. */
  const AVULSOS = [
    ['angelica cabernet sauvignon', ANG_CAB],
    ['angelica zapata cabernet', ANG_CAB],
    ['angelica chardonnay', 'Angélica Chardonnay'],
    ['angelica zapata malbec', ANG_MAL],
    ['angelica malbec', ANG_MAL],
    ['dv malbec malbec', 'DV Malbec-Malbec'],
    ['dv malbec-malbec', 'DV Malbec-Malbec'],
    ['dv catena cabernet malbec', DV],
    ['dv cabernet malbec', DV],
    ['el enemigo malbec', ENEMIGO],
    ['luigi bosca malbec', 'Luigi Bosca Malbec'],
    ['nicolas catena bonarda', 'Nicolás Catena Bonarda'],
    ['rutini cabernet malbec', RUTINI],
    ['alma negra', ALMA],
    ['cordeiro', 'Cordeiro'],
  ];

  /* SKU confirmado em tela real -> composição. Chave primária: quando o SKU
   * está aqui, ele manda, mesmo se o título mudar. SKU fora da tabela cai
   * para o título e gera aviso para conferir (nunca chute silencioso).
   * kit5 NÃO entra: em 17/12 ele apareceu num título de KIT 01. */
  const SKU_COMPOSICAO = {
    angelica4: { rotulo: 'Angélica Malbec (4 und)', garrafas: { [ANG_MAL]: 4 } },
    /* Confirmado em tela real 25/12/2026 (Berne): "4 Garrafas Vinho
     * Argentino Angelica Zapata Malbec", SKU angmal. */
    angmal: { rotulo: 'Angélica Malbec (4 und)', garrafas: { [ANG_MAL]: 4 } },
    dvcai: { rotulo: 'Caixa com 6', garrafas: { [DV]: 6 } },
    kitt4: { rotulo: 'KIT 01', garrafas: KITS['KIT 01'] },
  };

  const normalizar = (texto) => String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  /* Regra simples (David, 25/12/2026): contar TODOS os pedidos da
   * página atual aberta. A página/grupo que ele abriu já é o filtro;
   * sem filtrar por etapa, status, devolução ou cancelado. */

  /* Classifica um anúncio. Retorna { tipo: 'ok'|'ignorado'|'desconhecido',
   * rotulo, garrafas: { vinho: quantidade por unidade do pedido } }.
   * Título que não dá para identificar com certeza nunca é inventado. */
  /* Total de garrafas declarado no título ("kit 4 vinhos", "4 garrafas"),
   * ou null se o título não declara. */
  function totalDeclarado(t) {
    const m = t.match(/\bkit (?:com )?(\d{1,2})\b/) || t.match(/\b(\d{1,2}) (?:garrafas|vinhos)\b/);
    return m ? parseInt(m[1], 10) : null;
  }
  const somaGarrafas = (g) => Object.values(g).reduce((a, b) => a + b, 0);

  function classificar(titulo, sku) {
    const t = normalizar(titulo);
    const s = normalizar(sku);
    const ok = (rotulo, garrafas, aviso) => ({ tipo: 'ok', rotulo, garrafas, aviso: aviso || '' });
    const desconhecido = (motivo) => ({ tipo: 'desconhecido', rotulo: titulo, garrafas: {}, aviso: motivo || '' });

    /* 1) SKU conhecido manda. */
    if (s && SKU_COMPOSICAO[s]) {
      const c = SKU_COMPOSICAO[s];
      return ok(c.rotulo, { ...c.garrafas });
    }
    const avisoSku = s ? `SKU "${sku}" fora da tabela, pelo título — conferir` : '';

    const tem = {
      rutini: /rutini|rutine/.test(t),
      enemigo: /enemigo/.test(t),
      alma: /alma/.test(t),
      dv: /\bdv\b/.test(t),
      angelica: /angelica/.test(t),
    };
    const declarado = totalDeclarado(t);
    /* Kit só entra se o total declarado (quando existe) bate com a
     * composição; divergência vira desconhecido para revisão. */
    const kitOk = (nome) => {
      const comp = KITS[nome];
      if (declarado !== null && declarado !== somaGarrafas(comp)) {
        return desconhecido(`título declara ${declarado} garrafa(s), ${nome} tem ${somaGarrafas(comp)} — conferir`);
      }
      return ok(nome, { ...comp }, avisoSku);
    };
    if (tem.rutini && tem.dv && tem.alma && tem.angelica) return kitOk('KIT 03');
    if (/dv malbec[ -]malbec/.test(t) && tem.alma && tem.angelica) return kitOk('KIT 02');
    if (tem.angelica && tem.enemigo && tem.alma && tem.dv) return kitOk('KIT 01');
    if (tem.angelica && tem.dv && tem.alma) return kitOk('KIT 06');
    if (/kit/.test(t) && tem.angelica && !tem.dv && !tem.alma && !tem.enemigo && !tem.rutini) {
      /* KIT 04/05 só com quantidade confirmada no título (4 no total,
       * ou 3+1 explícito). Sem isso é chute: vai para revisão. */
      const confirma4 = declarado === 4 || /\b3\s*\+\s*1\b/.test(t) || /\b4 (?:und|unidades)\b/.test(t);
      if (/malbec/.test(t) && /cabernet/.test(t)) {
        return confirma4 ? kitOk('KIT 04')
          : desconhecido('kit Angélica Malbec+Cabernet sem quantidade — pode não ser KIT 04 (3+1)');
      }
      if (/cabernet/.test(t)) {
        return confirma4 ? kitOk('KIT 05')
          : desconhecido('kit Angélica Cabernet sem quantidade — pode não ser KIT 05 (4)');
      }
    }

    /* 2) Avulso, com múltiplo genérico: "Cx 6", "caixa com 12",
     * "04 und", "2 unidades", "3 garrafas" multiplicam qualquer vinho. */
    for (const [trecho, nome] of AVULSOS) {
      if (!t.includes(trecho)) continue;
      const cx = t.match(/\b(?:cx|caixa)(?: com)? (\d{1,2})\b/);
      const und = t.match(/\b0?(\d{1,2}) (?:und|unidades|garrafas)\b/);
      const mult = cx ? parseInt(cx[1], 10) : (und ? parseInt(und[1], 10) : 1);
      if (mult > 1) return ok(`${nome} (${mult} und)`, { [nome]: mult }, avisoSku);
      return ok(nome, { [nome]: 1 }, avisoSku);
    }

    const pareceVinho = /vinho|kit|angelica|alma|catena|rutini|rutine|enemigo|luigi|cordeiro|malbec|chardonnay|bonarda/.test(t);
    return { tipo: pareceVinho ? 'desconhecido' : 'ignorado', rotulo: titulo, garrafas: {}, aviso: avisoSku };
  }

  /* pedidos: [{ titulo, sku, quantidade }] -> todos contam, sem filtro. */
  function contarPedidos(pedidos) {
    const resultado = {
      lidos: pedidos.length, contados: 0, totalGarrafas: 0,
      porVinho: {}, ignorados: [], naoReconhecidos: [], idsContados: [], avisos: [],
    };
    for (const pedido of pedidos) {
      const qtd = Math.max(1, parseInt(pedido.quantidade, 10) || 1);
      const item = { titulo: pedido.titulo, quantidade: qtd, id: pedido.id || '' };
      const classe = classificar(pedido.titulo, pedido.sku);
      if (classe.aviso) resultado.avisos.push(`${item.titulo} — ${classe.aviso}`);
      if (classe.tipo === 'ignorado') { resultado.ignorados.push(item); continue; }
      if (classe.tipo === 'desconhecido') { resultado.naoReconhecidos.push({ ...item, motivo: classe.aviso || '' }); continue; }
      resultado.contados += 1;
      if (pedido.id) resultado.idsContados.push(pedido.id);
      for (const [vinho, porUnidade] of Object.entries(classe.garrafas)) {
        const total = porUnidade * qtd;
        resultado.porVinho[vinho] = (resultado.porVinho[vinho] || 0) + total;
        resultado.totalGarrafas += total;
      }
    }
    return resultado;
  }

  const ordenarVinhos = (porVinho) => Object.entries(porVinho)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  /* Dia civil em America/Sao_Paulo (yyyy-mm-dd) e data dd/mm/aaaa. */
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

  function resumoTexto(adega, resultado, agora) {
    const linhas = [`Contagem de vinhos — ${adega}`, `Data: ${dataBR(agora)}`, `Página atual (${resultado.contados} pedido(s) contado(s))`, ''];
    for (const [vinho, qtd] of ordenarVinhos(resultado.porVinho)) linhas.push(`${vinho}: ${qtd}`);
    linhas.push('', `Total: ${resultado.totalGarrafas} garrafa(s) em ${resultado.contados} pedido(s)`);
    if (resultado.naoReconhecidos.length) {
      linhas.push('', 'Não reconhecidos (conferir na mão):');
      for (const item of resultado.naoReconhecidos) linhas.push(`- ${item.quantidade}x ${item.titulo}`);
    }
    return linhas.join('\n');
  }

  /* ---------- Acumulador por adega (ML mostra até 50 pedidos/página) ---------- */

  const chaveAcumulado = (adega) => `contagem-vinhos-leitor-acumulado-${normalizar(adega).replace(/\s+/g, '-')}`;

  function novoAcumulado(adega) {
    return { adega, porVinho: {}, totalGarrafas: 0, pedidos: 0, paginas: 0, ids: [], iniciadoEm: null, atualizadoEm: null };
  }

  function carregarAcumulado(storage, adega) {
    try {
      const bruto = storage && storage.getItem(chaveAcumulado(adega));
      if (!bruto) return novoAcumulado(adega);
      const dados = JSON.parse(bruto);
      if (!dados || typeof dados !== 'object' || typeof dados.porVinho !== 'object') return novoAcumulado(adega);
      return { ...novoAcumulado(adega), ...dados, adega, ids: Array.isArray(dados.ids) ? dados.ids : [] };
    } catch { return novoAcumulado(adega); }
  }

  function salvarAcumulado(storage, acumulado) {
    try { storage.setItem(chaveAcumulado(acumulado.adega), JSON.stringify(acumulado)); return true; }
    catch { return false; }
  }

  function zerarAcumulado(storage, adega) {
    const vazio = novoAcumulado(adega);
    salvarAcumulado(storage, vazio);
    return vazio;
  }

  /* Soma só pedidos ainda não somados (dedupe por id do pedido).
   * Não reconhecido/ignorado nunca entra.
   * Não altera o original. */
  function somarAoAcumulado(acumulado, pedidos, agora) {
    const jaSomados = new Set(acumulado.ids || []);
    const contaveis = pedidos.filter((p) => classificar(p.titulo, p.sku).tipo === 'ok');
    const novosPedidos = contaveis.filter((p) => !p.id || !jaSomados.has(p.id));
    const jaEstavam = contaveis.length - novosPedidos.length;
    const resultadoNovos = contarPedidos(novosPedidos);
    const atualizado = {
      ...acumulado,
      porVinho: { ...acumulado.porVinho },
      ids: [...(acumulado.ids || [])],
    };
    if (resultadoNovos.contados > 0) {
      for (const [vinho, qtd] of Object.entries(resultadoNovos.porVinho)) {
        atualizado.porVinho[vinho] = (atualizado.porVinho[vinho] || 0) + qtd;
      }
      atualizado.totalGarrafas += resultadoNovos.totalGarrafas;
      atualizado.pedidos += resultadoNovos.contados;
      atualizado.paginas += 1;
      atualizado.ids.push(...resultadoNovos.idsContados);
      atualizado.atualizadoEm = agora || new Date().toISOString();
      if (!atualizado.iniciadoEm) atualizado.iniciadoEm = atualizado.atualizadoEm;
    }
    /* Aviso se o total existente é de outro dia: somar mistura datas. */
    const referencia = acumulado.atualizadoEm || acumulado.iniciadoEm;
    const avisoData = (acumulado.pedidos > 0 && referencia
      && diaSP(referencia) !== diaSP(agora || new Date().toISOString()))
      ? `Total da ${acumulado.adega} é de ${dataBR(referencia)}, hoje é ${dataBR(agora)}. Somar mistura os dias.`
      : '';
    return { acumulado: atualizado, novos: resultadoNovos.contados, jaEstavam, resultadoNovos, avisoData };
  }

  function resumoAcumuladoTexto(acumulado) {
    const linhas = [
      `Contagem de vinhos — ${acumulado.adega}`,
      `Data: ${dataBR(acumulado.atualizadoEm || acumulado.iniciadoEm)}`,
      `Total acumulado (${acumulado.pedidos} pedido(s) em ${acumulado.paginas} página(s))`,
      '',
    ];
    for (const [vinho, qtd] of ordenarVinhos(acumulado.porVinho)) linhas.push(`${vinho}: ${qtd}`);
    linhas.push('', `Total: ${acumulado.totalGarrafas} garrafa(s) em ${acumulado.pedidos} pedido(s)`);
    return linhas.join('\n');
  }

  /* Dados que vão para a aba Totais do site: só adega e quantidades,
   * nenhum dado de comprador, pedido ou conta. */
  function dadosParaSite(adega, acumulado, resultadoPagina) {
    const base = acumulado && acumulado.pedidos > 0
      ? { porVinho: acumulado.porVinho, totalGarrafas: acumulado.totalGarrafas, pedidos: acumulado.pedidos, paginas: acumulado.paginas, acumulado: true }
      : { porVinho: resultadoPagina.porVinho, totalGarrafas: resultadoPagina.totalGarrafas, pedidos: resultadoPagina.contados, paginas: 1, acumulado: false };
    return { adega, ...base, atualizadoEm: new Date().toISOString(), dataContagem: (acumulado && acumulado.pedidos > 0) ? (acumulado.atualizadoEm || acumulado.iniciadoEm) : new Date().toISOString() };
  }

  const URL_TOTAIS = 'https://david-casimiro.github.io/contagem-vinhos/totais.html';
  const urlEnviarParaSite = (dados) => `${URL_TOTAIS}#dados=${encodeURIComponent(JSON.stringify(dados))}`;

  /* Sincronização central (Cloudflare Worker + KV na conta do David):
   * ao contar, o leitor envia só adega, data/hora, nº de pedidos e
   * garrafas por rótulo — nenhum dado de comprador. A chave é simples
   * (vai no favorito) e só evita escrita aberta óbvia. */
  const URL_SYNC = 'https://vinhos.ocalculista.com';
  const CHAVE_SYNC = '62b1c2807320eec9142dcd8fefcf6533';
  async function enviarSync(dados, fetchFn) {
    const buscar = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!buscar) return { ok: false, erro: 'sem fetch' };
    try {
      const resp = await buscar(`${URL_SYNC}/total`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sync-key': CHAVE_SYNC },
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
        body: JSON.stringify(dados),
      });
      if (!resp.ok) return { ok: false, erro: `HTTP ${resp.status}` };
      return { ok: true };
    } catch (erro) {
      return { ok: false, erro: String((erro && erro.message) || erro) };
    }
  }

  /* ---------- Leitura do DOM da página de Vendas ---------- */

  function cartaoDoProduto(link) {
    /* Sobe até o maior ancestral que ainda contém um único produto:
       é o card do pedido, com quantidade e SKU do mesmo pedido. */
    let card = link;
    let atual = link.parentElement;
    for (let nivel = 0; atual && nivel < 14; nivel += 1) {
      const produtos = atual.querySelectorAll('a[href*="produto.mercadolivre.com.br"]');
      if (produtos.length > 1) break;
      if ((atual.innerText || '').length > 6000) break;
      card = atual;
      atual = atual.parentElement;
    }
    return card;
  }

  /* Container do PEDIDO (pode ter vários itens/pack): sobe enquanto o
   * ancestral tiver no máximo um número de pedido distinto. É daqui que
   * vem o número do pedido para dedupe. */
  function textoDoPedido(link) {
    let container = link;
    let atual = link.parentElement;
    for (let nivel = 0; atual && nivel < 18; nivel += 1) {
      const texto = atual.innerText || '';
      if (texto.length > 12000) break;
      const numeros = new Set(texto.match(/#\d{10,}/g) || []);
      if (numeros.size > 1) break;
      /* Acima do card de um produto, só sobe se houver número do pedido:
       * sem isso seria a lista inteira e o pedido do vizinho vazaria. */
      const produtos = atual.querySelectorAll ? atual.querySelectorAll('a[href*="produto.mercadolivre.com.br"]') : [];
      if (produtos.length > 1 && numeros.size === 0) break;
      container = atual;
      atual = atual.parentElement;
    }
    return container.innerText || '';
  }

  /* Detecta a adega pelo nome da conta no cabeçalho da página.
   * Retorna 'Adega Berne', 'Lacavi' ou null (não detectou). */
  function detectarAdega(texto) {
    const t = normalizar(String(texto || '').slice(0, 4000));
    const berne = /\bberne\b|\bberni\b/.test(t);
    const lacavi = /\blacavi\b|\blacave\b/.test(t);
    if (berne && !lacavi) return 'Adega Berne';
    if (lacavi && !berne) return 'Lacavi';
    return null;
  }

  function lerPedidosDaPagina(doc) {
    const links = [...doc.querySelectorAll('a[href*="produto.mercadolivre.com.br"]')]
      .filter((link) => (link.innerText || '').trim().length > 3);
    const pedidos = [];
    /* Dedupe SÓ por elemento do DOM (dois links do mesmo card), nunca
     * por conteúdo: pedidos diferentes do mesmo anúncio têm href e texto
     * idênticos — deduplicar por conteúdo colapsava 7 pedidos iguais em 1
     * (tela real 25/12/2026: 8 vendas entregues como 2). */
    const cardsVistos = new Set();
    const ocorrencias = new Map();
    for (const link of links) {
      const card = cartaoDoProduto(link);
      if (cardsVistos.has(card)) continue;
      cardsVistos.add(card);
      const textoCard = card.innerText || '';
      const textoPedido = textoDoPedido(link);
      const qtd = textoCard.match(/(\d+)\s+unidades?\b/i)
        || textoCard.match(/\bqtd\.?:?\s*(\d+)\b/i)
        || textoCard.match(/\bquantidade:?\s*(\d+)\b/i);
      const sku = textoCard.match(/SKU:\s*([A-Za-z0-9_-]+)/i);
      const numero = textoPedido.match(/#(\d{10,})/) || textoCard.match(/#(\d{10,})/);
      const titulo = (link.innerText || '').trim().replace(/\s+/g, ' ');
      /* Identidade do pedido: número do pedido quando existe. Sem ele,
       * posição absoluta do card na página — pedidos idênticos em lugares
       * diferentes são pedidos diferentes, e o mesmo card relido em outra
       * passada da varredura cai na mesma posição. */
      let identidade;
      if (numero) {
        identidade = `${numero[1]}:${normalizar(titulo)}`;
      } else {
        const base = normalizar(`${titulo}|${sku ? sku[1] : ''}|${qtd ? qtd[1] : 1}`);
        let posicao = null;
        try {
          const rect = card.getBoundingClientRect && card.getBoundingClientRect();
          const rolagem = (doc.defaultView && doc.defaultView.scrollY) || 0;
          if (rect && Number.isFinite(rect.top)) posicao = Math.round((rect.top + rolagem) / 10) * 10;
        } catch { posicao = null; }
        if (posicao !== null) {
          identidade = `fp:${base}@${posicao}`;
        } else {
          const n = (ocorrencias.get(base) || 0) + 1;
          ocorrencias.set(base, n);
          identidade = `fp:${base}#${n}`;
        }
      }
      pedidos.push({
        id: identidade,
        titulo,
        sku: sku ? sku[1] : '',
        quantidade: qtd ? parseInt(qtd[1], 10) : 1,
      });
    }
    const textoPagina = doc.body.innerText || '';
    const adegaDetectada = detectarAdega(`${doc.title || ''}\n${textoPagina.slice(0, 4000)}`);
    return { pedidos, adegaDetectada };
  }

  /* ---------- Varredura da página inteira ----------
   * A lista de Vendas virtualiza/lazy-load: fora da tela o pedido pode
   * nem estar no DOM. Então rola do topo ao fim, coletando a cada passo
   * e deduplicando por id do pedido — independente do tamanho do monitor.
   * env abstrai página/rolagem/espera para testar sem navegador. */
  async function varrerPagina(env) {
    const mapa = new Map();
    let adegaDetectada = null;
    let cancelado = false;
    let passos = 0;
    const inicio = env.agora ? env.agora() : Date.now();
    const pedidosVistos = () => {
      const numeros = new Set([...mapa.keys()].filter((id) => !id.startsWith('fp:')).map((id) => id.split(':')[0]));
      return numeros.size || mapa.size;
    };
    const coletar = () => {
      const leitura = env.ler();
      if (leitura.adegaDetectada) adegaDetectada = leitura.adegaDetectada;
      let novos = 0;
      for (const pedido of leitura.pedidos) {
        if (!mapa.has(pedido.id)) novos += 1;
        mapa.set(pedido.id, pedido);
      }
      if (env.progresso) env.progresso(pedidosVistos());
      return novos;
    };
    /* Espera adaptativa: a lista real demora a renderizar o card novo.
     * Coleta em intervalos curtos até aparecer pedido novo ou estourar
     * o teto — nunca espera fixa curta demais nem trava esperando. */
    const esperarRenderizar = async (tetoMs) => {
      let novos = 0;
      for (let decorrido = 0; decorrido < tetoMs; decorrido += 200) {
        await env.esperar(200);
        novos += coletar();
        if (novos > 0 && decorrido >= 200) break;
        if (env.cancelado && env.cancelado()) break;
      }
      return novos;
    };
    let passadas = 0;
    /* 2 passadas: volta ao topo e varre de novo mais devagar (card que
     * não renderizou na descida costuma aparecer na segunda). */
    while (passadas < 2 && !cancelado) {
      passadas += 1;
      env.rolar(0);
      await esperarRenderizar(600);
      let semNovosNoFim = 0;
      let posicaoAnterior = -1;
      for (let passo = 0; passo < 400; passo += 1) {
        passos += 1;
        if (env.aguardarPausa) await env.aguardarPausa();
        if (env.cancelado && env.cancelado()) { cancelado = true; break; }
        if ((env.agora ? env.agora() : Date.now()) - inicio > 120000) break;
        const novos = coletar();
        const posicao = env.posicao();
        const altura = env.altura();
        const tela = env.tela();
        const noFim = posicao + tela >= altura - 4;
        const naoMoveu = posicao <= posicaoAnterior + 2 && passo > 0;
        posicaoAnterior = posicao;
        if (noFim || naoMoveu) {
          /* Parada robusta: conta rodadas seguidas sem pedido novo,
           * mesmo se a altura oscilar (widget/rodapé) — era isso que
           * travava a leitura em 2 de 8 na tela real de 25/12/2026. */
          if (novos === 0) {
            semNovosNoFim += 1;
            if (semNovosNoFim >= 5) break;
          } else semNovosNoFim = 0;
          await esperarRenderizar(800);
          continue;
        }
        semNovosNoFim = 0;
        /* Passo menor que meia tela: pulo grande passa por cima de
         * card que a virtualização nem chega a renderizar. */
        const passoPx = Math.max(240, Math.floor(tela * (passadas === 1 ? 0.45 : 0.3)));
        env.rolar(Math.min(posicao + passoPx, altura));
        await esperarRenderizar(1000);
      }
      if (cancelado) break;
    }
    if (!cancelado) coletar();
    return {
      pedidos: [...mapa.values()], adegaDetectada, cancelado,
      diagnostico: { passadas, passos, encontrados: pedidosVistos() },
    };
  }

  /* ---------- Painel ---------- */

  const escapar = (texto) => String(texto).replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function listaItens(titulo, itens) {
    if (!itens.length) return '';
    const lis = itens.map((i) => `<li>${i.quantidade}x ${escapar(i.titulo)}</li>`).join('');
    return `<h3>${titulo} (${itens.length})</h3><ul>${lis}</ul>`;
  }

  function executar() {
    document.getElementById('lv-painel')?.remove();
    const painel = document.createElement('div');
    painel.id = 'lv-painel';
    document.body.appendChild(painel);

    const tabela = (porVinho) => {
      const linhas = ordenarVinhos(porVinho)
        .map(([vinho, qtd]) => `<tr><td style="padding:7px 8px;border-bottom:1px solid #33322f">${escapar(vinho)}</td><td style="padding:7px 8px;border-bottom:1px solid #33322f;text-align:right;font-weight:700">${qtd}</td></tr>`)
        .join('');
      return linhas ? `<table style="width:100%;border-collapse:collapse">${linhas}</table>` : '<p>Nenhuma garrafa reconhecida.</p>';
    };
    const botao = 'flex:1;border-radius:12px;min-height:52px;font-size:15px;font-weight:800;cursor:pointer;padding:8px';
    const primario = `${botao};background:#e0a05e;color:#1c130a;border:0`;
    const secundario = `${botao};background:transparent;border:1.5px solid #cf8a4b;color:#e8b07d`;
    const avisoEstilo = 'background:#3a2c1e;border:1px solid #cf8a4b;border-radius:10px;padding:10px 12px';
    const terciario = 'flex:1;border-radius:10px;min-height:48px;font-size:13px;font-weight:700;cursor:pointer;padding:8px;background:transparent;border:1px solid #33322f;color:#a9a49a';

    let adegaManual = null;
    let ultimaLeitura = null;
    const renderizar = (mensagem, leituraPrevia) => {
      if (leituraPrevia) ultimaLeitura = leituraPrevia;
      painel.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(19,19,21,.72);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font-family:system-ui,Roboto,Arial,sans-serif';
      let adega = 'Adega Berne';
      try { adega = localStorage.getItem('contagem-vinhos-leitor-adega') || adega; } catch { /* segue com o padrão */ }
      let corpo;
      let resultado = null;
      let pedidos = [];
      let acumulado = novoAcumulado(adega);
      let adegaDetectada = null;
      try {
        const leitura = ultimaLeitura || lerPedidosDaPagina(document);
        adegaDetectada = leitura.adegaDetectada;
        /* Conta detectada manda na pré-seleção; troca manual do usuário
         * é respeitada (com aviso/confirmacão ao somar). */
        if (adegaManual) adega = adegaManual;
        else if (adegaDetectada) adega = adegaDetectada;
        acumulado = carregarAcumulado(localStorage, adega);
        pedidos = leitura.pedidos;
        resultado = contarPedidos(pedidos);
        const aviso = leitura.cancelado
          ? `<p style="${avisoEstilo}">⚠️ Leitura <b>cancelada</b> — contagem parcial. Clique em <b>Reler</b> para ler a página inteira.</p>`
          : '';
        const avisoAdega = adegaDetectada
          ? `<p style="background:#22301e;border:1px solid #7ba05b;border-radius:10px;padding:10px 12px">Conta detectada: <b>${escapar(adegaDetectada)}</b> ✓</p>`
          : `<p style="${avisoEstilo}"><b>Confira a adega</b> antes de somar (Chrome = Berne, Brave = Lacavi).</p>`;
        const refAcum = acumulado.atualizadoEm || acumulado.iniciadoEm;
        const avisoData = (acumulado.pedidos > 0 && refAcum && diaSP(refAcum) !== diaSP())
          ? `<p style="${avisoEstilo}">⚠️ Total acumulado de <b>${dataBR(refAcum)}</b>, não de hoje (${dataBR()}). Zere antes de somar contagem nova.</p>`
          : '';
        const avisosHtml = resultado.avisos.length
          ? `<h3>Avisos — conferir (${resultado.avisos.length})</h3><ul>${resultado.avisos.map((a) => `<li>${escapar(a)}</li>`).join('')}</ul>`
          : '';
        corpo = `${avisoAdega}${avisoData}${aviso}
          <p style="font-size:17px;margin:16px 0 4px"><b>${resultado.lidos} pedido(s)</b> na página · <b>${resultado.totalGarrafas} garrafa(s)</b> no total</p>
          <h3 style="margin:12px 0 4px">Por rótulo</h3>
          ${tabela(resultado.porVinho)}
          ${listaItens('Não reconhecidos — conferir na mão', resultado.naoReconhecidos)}
          ${listaItens('Ignorados (não é vinho)', resultado.ignorados)}
          ${avisosHtml}
          <h3 style="margin:20px 0 4px">2 · Total acumulado — ${escapar(adega)}</h3>
          <p style="margin:4px 0 10px;color:#a9a49a">${acumulado.pedidos} pedido(s) somado(s) em ${acumulado.paginas} página(s)${refAcum ? ` · atualizado em ${dataBR(refAcum)}` : ''}</p>
          ${acumulado.pedidos ? tabela(acumulado.porVinho) : '<p style="color:#a9a49a">Nada somado ainda. Use “Somar esta página ao total”.</p>'}
          <p style="font-size:20px;font-weight:800;margin:14px 0 4px">Total acumulado: ${acumulado.totalGarrafas} garrafa(s)</p>`;
      } catch (erro) {
        corpo = `<p style="background:#3a1e1e;border:1px solid #f87171;border-radius:10px;padding:10px 12px">Não consegui ler: ${escapar(erro.message || erro)}. Confira se está na lista de Vendas.</p>`;
      }
      painel.innerHTML = `<div style="background:#1c1c1f;color:#ece9e2;border:1px solid #33322f;border-radius:14px;max-width:560px;width:100%;padding:18px;box-shadow:0 18px 50px rgba(0,0,0,.5)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
          <h2 style="margin:0;font-size:19px;letter-spacing:.03em">VINHOS <span style="font-size:12px;color:#a9a49a">leitor simples 25/12 g · sync</span></h2>
          <button id="leitor-fechar" style="background:transparent;border:1.5px solid #cf8a4b;color:#e8b07d;border-radius:10px;min-height:48px;padding:0 12px;font-weight:700;cursor:pointer">Fechar</button>
        </div>
        <label style="display:block;margin:14px 0 6px;color:#a9a49a;font-size:13px;text-transform:uppercase;letter-spacing:.12em">Adega</label>
        <select id="leitor-adega" style="width:100%;min-height:48px;border-radius:10px;border:1.5px solid #33322f;background:#232326;color:#ece9e2;font-size:16px;padding:0 12px">
          <option ${adega === 'Adega Berne' ? 'selected' : ''}>Adega Berne</option>
          <option ${adega === 'Lacavi' ? 'selected' : ''}>Lacavi</option>
        </select>
        ${corpo}
        <button id="leitor-somar" style="${primario};width:100%;margin-top:18px">Somar esta página ao total</button>
        <button id="leitor-enviar" style="${secundario};width:100%;margin-top:8px">3 · Enviar para o site</button>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          <button id="leitor-copiar" style="${terciario}">Copiar resumo</button>
          <button id="leitor-reler" style="${terciario}">Reler</button>
          <button id="leitor-zerar" style="${terciario}">Zerar total</button>
        </div>
        <p id="leitor-aviso" style="min-height:20px;color:#e8b07d;margin:10px 0 0">${mensagem ? escapar(mensagem) : ''}</p>
      </div>`;
      const avisoEl = () => painel.querySelector('#leitor-aviso');
      /* Envia sozinho ao contar (e ao trocar a adega): o ponto central
       * junta Berne + Lacavi e a aba Totais carrega sem colar nada. */
      if (resultado && resultado.totalGarrafas > 0) {
        const dadosSync = dadosParaSite(adega, acumulado, resultado);
        const assinatura = JSON.stringify(dadosSync.porVinho) + dadosSync.adega + dadosSync.pedidos;
        const ds = painel.dataset || (painel.dataset = {});
        if (ds.syncAssinatura !== assinatura) {
          ds.syncAssinatura = assinatura;
          enviarSync(dadosSync).then((r) => {
            const el = avisoEl();
            if (!el) return;
            el.textContent = r.ok
              ? `✓ Sincronizado: ${adega} enviada ao ponto central. Abra Totais em qualquer navegador.`
              : `⚠️ Não sincronizou (${r.erro}). Use “Enviar para o site” ou “Copiar resumo”.`;
          });
        }
      }
      painel.querySelector('#leitor-fechar').onclick = () => painel.remove();
      painel.querySelector('#leitor-reler').onclick = () => executar();
      painel.querySelector('#leitor-adega').onchange = (evento) => {
        adegaManual = evento.target.value;
        try { localStorage.setItem('contagem-vinhos-leitor-adega', evento.target.value); } catch { /* sem persistência, segue */ }
        renderizar(adegaDetectada && adegaDetectada !== adegaManual
          ? `Atenção: conta detectada ${adegaDetectada}, selecionada ${adegaManual}.`
          : '');
      };
      painel.querySelector('#leitor-somar').onclick = () => {
        if (!resultado) { avisoEl().textContent = 'Nada para somar.'; return; }
        if (adegaDetectada && adegaDetectada !== adega
          && typeof confirm === 'function'
          && !confirm(`Conta detectada: ${adegaDetectada}; selecionada: ${adega}. Somar em ${adega}?`)) return;
        const soma = somarAoAcumulado(acumulado, pedidos);
        if (soma.avisoData && soma.novos > 0 && typeof confirm === 'function'
          && !confirm(`${soma.avisoData} Somar mesmo assim?`)) return;
        if (soma.novos === 0) {
          renderizar(soma.jaEstavam > 0
            ? 'Página já estava no total — nada somado.'
            : 'Nenhum pedido novo nesta página.');
          return;
        }
        if (!salvarAcumulado(localStorage, soma.acumulado)) {
          renderizar('Não consegui salvar o total.');
          return;
        }
        renderizar(`Somado: ${soma.novos} pedido(s) novo(s) entraram${soma.jaEstavam ? `, ${soma.jaEstavam} já estava(m) no total` : ''}.`);
      };
      painel.querySelector('#leitor-zerar').onclick = () => {
        if (typeof confirm === 'function' && !confirm(`Zerar o total acumulado da ${adega}?`)) return;
        zerarAcumulado(localStorage, adega);
        renderizar('Total zerado.');
      };
      painel.querySelector('#leitor-enviar').onclick = () => {
        if (!resultado) { avisoEl().textContent = 'Nada para enviar.'; return; }
        const dados = dadosParaSite(adega, acumulado, resultado);
        window.open(urlEnviarParaSite(dados), '_blank');
        avisoEl().textContent = dados.acumulado
          ? 'Enviado aos Totais.'
          : 'Enviado aos Totais.';
      };
      painel.querySelector('#leitor-copiar').onclick = async () => {
        if (!resultado) { avisoEl().textContent = 'Nada para copiar.'; return; }
        const texto = acumulado.pedidos > 0
          ? resumoAcumuladoTexto(acumulado)
          : resumoTexto(adega, resultado);
        try {
          await navigator.clipboard.writeText(texto);
          avisoEl().textContent = 'Copiado.';
        } catch {
          const area = document.createElement('textarea');
          area.value = texto;
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          area.remove();
          avisoEl().textContent = 'Copiado.';
        }
      };
    };

    /* Varredura: cartão de progresso no canto (página visível rolando
     * atrás), pausar/cancelar, e volta à posição original no fim. */
    const estado = { pausado: false, cancelado: false };
    const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const linkProduto = document.querySelector('a[href*="produto.mercadolivre.com.br"]');
    let rolador = null;
    for (let el = linkProduto && linkProduto.parentElement; el && el !== document.body; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 200
        && typeof getComputedStyle === 'function'
        && /auto|scroll/.test(getComputedStyle(el).overflowY)) { rolador = el; break; }
    }
    const posicaoOriginal = Math.max(window.scrollY || 0, rolador ? rolador.scrollTop : 0);
    painel.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:min(360px,calc(100vw - 32px));font-family:system-ui,Roboto,Arial,sans-serif';
    painel.innerHTML = `<div style="background:#1c1c1f;color:#ece9e2;border:1px solid #cf8a4b;border-radius:14px;padding:16px;box-shadow:0 18px 50px rgba(0,0,0,.5)">
      <p style="margin:0 0 4px;font-weight:800">Lendo a página inteira…</p>
      <p id="leitor-progresso" style="margin:0 0 12px;color:#a9a49a">0 pedidos encontrados</p>
      <div style="display:flex;gap:8px">
        <button id="leitor-pausar" style="${secundario}">Pausar</button>
        <button id="leitor-cancelar" style="${terciario}">Cancelar</button>
      </div>
    </div>`;
    const progressoEl = painel.querySelector('#leitor-progresso');
    const pausarEl = painel.querySelector('#leitor-pausar');
    pausarEl.onclick = () => {
      estado.pausado = !estado.pausado;
      pausarEl.textContent = estado.pausado ? 'Continuar' : 'Pausar';
    };
    painel.querySelector('#leitor-cancelar').onclick = () => { estado.cancelado = true; };
    const env = {
      ler: () => lerPedidosDaPagina(document),
      /* Rola janela E container interno: na lista real do ML não dá
       * para saber qual dos dois dispara o carregamento, e escolher
       * só um já deixou a leitura presa nos primeiros cards. */
      posicao: () => Math.max(window.scrollY || 0, rolador ? rolador.scrollTop : 0),
      altura: () => Math.max(
        document.documentElement.scrollHeight, document.body.scrollHeight || 0,
        rolador ? rolador.scrollHeight : 0),
      tela: () => window.innerHeight,
      rolar: (y) => {
        window.scrollTo(0, y);
        if (rolador) rolador.scrollTop = y;
        try {
          window.dispatchEvent(new Event('scroll'));
          document.dispatchEvent(new Event('scroll'));
          if (rolador) rolador.dispatchEvent(new Event('scroll', { bubbles: true }));
        } catch { /* evento é só um empurrão para o lazy-load */ }
      },
      esperar: dormir,
      cancelado: () => estado.cancelado,
      aguardarPausa: async () => { while (estado.pausado && !estado.cancelado) await dormir(200); },
      progresso: (vistos) => {
        progressoEl.textContent = `${vistos} pedido(s) encontrado(s)`;
      },
    };
    return varrerPagina(env)
      .then((leitura) => {
        env.rolar(posicaoOriginal);
        renderizar('', leitura);
      })
      .catch((erro) => {
        env.rolar(posicaoOriginal);
        renderizar(`Não consegui ler a página inteira: ${erro.message || erro}`);
      });
  }
  return { classificar, contarPedidos, resumoTexto, resumoAcumuladoTexto, detectarAdega, diaSP, dataBR, lerPedidosDaPagina, varrerPagina, executar, KITS, SKU_COMPOSICAO,
    novoAcumulado, carregarAcumulado, salvarAcumulado, zerarAcumulado, somarAoAcumulado, dadosParaSite, urlEnviarParaSite, enviarSync, URL_SYNC };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LeitorVinhos;
} else if (typeof document !== 'undefined') {
  LeitorVinhos.executar();
}
