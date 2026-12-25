/* Testes do leitor de tela (node test-leitor.cjs).
 * Fixtures com títulos/SKU/status reais observados em 17/12/2026,
 * sem nomes de compradores nem números de pedido. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leitor = require('./leitor.js');

let passed = 0;
const pendentes = [];
function check(name, fn) {
  try { fn(); passed += 1; console.log(`ok - ${name}`); }
  catch (erro) { console.log(`FALHOU - ${name}: ${erro.message}`); process.exitCode = 1; }
}
function checkAsync(name, fn) {
  pendentes.push(Promise.resolve().then(fn)
    .then(() => { passed += 1; console.log(`ok - ${name}`); })
    .catch((erro) => { console.log(`FALHOU - ${name}: ${erro.message}`); process.exitCode = 1; }));
}

const pedido = (titulo, sku, quantidade, status) => ({
  titulo, sku: sku || '', quantidade: quantidade || 1,
  status: status || 'Etiqueta pronta para impressão. Você tem até amanhã às 15 h para despachar.',
});

/* (a) Chrome / Adega Berne, pedidos para amanhã: 19 garrafas. */
check('Berne amanhã = 19 garrafas com a quebra certa', () => {
  const r = leitor.contarPedidos([
    pedido('Kit Vinhos Rutine Dv Catena Alma Negra Angélica Zapata'),
    pedido('Kit Vinhos Rutine Dv Catena Alma Negra Angélica Zapata'),
    pedido('Kit 4 Vinhos Argentino Angélica, Enemigo, Alma E Dv Malbec', 'kit5'),
    pedido('Kit Vinhos Argentinos Angelica Zapata Dv Catena Alma Negra'),
    pedido('Kit 4 Vinhos Tinto Angelica, Dv Catena, El Enemigo E Alma Negra'),
    pedido('Relógio Garmin Forerunner 165 Smartwatch Gps Amoled 43mm Preto'),
  ]);
  assert.strictEqual(r.totalGarrafas, 19);
  assert.deepStrictEqual(r.porVinho, {
    'DV Cabernet Malbec': 5,
    'Alma Negra': 5,
    'Angélica Cabernet Sauvignon': 3,
    'Angélica Malbec': 2,
    'Rutini Cabernet Malbec': 2,
    'El Enemigo Malbec': 2,
  });
  assert.strictEqual(r.ignorados.length, 1);
  assert.strictEqual(r.naoReconhecidos.length, 0);
});

/* (b) Brave / Lacavi, pedidos para amanhã: 10 garrafas. */
check('Lacavi amanhã = 10 garrafas com a quebra certa', () => {
  const r = leitor.contarPedidos([
    pedido('Vinho Dv Catena Cabernet Malbec Argentino 750ml Cx 6 Und', 'dvcai'),
    pedido('Kit Vinho Argentino Angelica, Dv Catena, El Enemigo E Alma', 'kitt4'),
  ]);
  assert.strictEqual(r.totalGarrafas, 10);
  assert.deepStrictEqual(r.porVinho, {
    'DV Cabernet Malbec': 7,
    'Alma Negra': 1,
    'Angélica Malbec': 1,
    'El Enemigo Malbec': 1,
  });
});

/* (c) Regra simples de 25/12: TODOS os pedidos da página contam,
 * qualquer etapa/status; quantidade multiplica. */
check('todos os pedidos da página contam; quantidade multiplica', () => {
  const r = leitor.contarPedidos([
    pedido('Vinho Argentino Angélica Zapata Malbec 04 Und', 'angelica4', 3, 'Em devolução'),
    pedido('Vinho Dv Catena Cabernet Malbec Argentino 750ml Cx 6 Und', 'dvcai', 2, 'Entregue'),
    pedido('Kit Vinho Argentino Angelica, Dv Catena, El Enemigo E Alma', 'kitt4', 1, 'Pedido cancelado'),
    pedido('Alma Negra', '', 1, 'A enviar'),
  ]);
  assert.strictEqual(r.lidos, 4);
  assert.strictEqual(r.contados, 4);
  assert.strictEqual(r.totalGarrafas, 12 + 12 + 4 + 1);
  assert.deepStrictEqual(r.porVinho, {
    'Angélica Malbec': 13, 'DV Cabernet Malbec': 13, 'Alma Negra': 2, 'El Enemigo Malbec': 1,
  });
});

/* Kits de referência e avulsos. */
check('KIT 02/04/05 e avulsos reconhecidos', () => {
  assert.deepStrictEqual(
    leitor.classificar('Kit DV Malbec-Malbec, DV Cabernet Malbec, Alma Negra, Angélica Cabernet Sauvignon').garrafas,
    { 'DV Malbec-Malbec': 1, 'DV Cabernet Malbec': 1, 'Alma Negra': 1, 'Angélica Cabernet Sauvignon': 1 },
  );
  assert.strictEqual(leitor.classificar('Kit 4 Vinhos Angélica Malbec e Angélica Cabernet Sauvignon').rotulo, 'KIT 04');
  assert.strictEqual(leitor.classificar('Kit Angélica Cabernet Sauvignon 4 garrafas').rotulo, 'KIT 05');
  assert.deepStrictEqual(leitor.classificar('Nicolás Catena Bonarda').garrafas, { 'Nicolás Catena Bonarda': 1 });
  assert.deepStrictEqual(leitor.classificar('Cordeiro').garrafas, { Cordeiro: 1 });
});

/* Desconhecido não é inventado. */
check('vinho desconhecido vai para não reconhecidos', () => {
  const r = leitor.contarPedidos([pedido('Kit Vinhos Surpresa da Casa', '', 2)]);
  assert.strictEqual(r.totalGarrafas, 0);
  assert.strictEqual(r.naoReconhecidos.length, 1);
  assert.strictEqual(r.naoReconhecidos[0].quantidade, 2);
});

/* Resumo copiável com nome da adega. */
check('resumo traz adega, lista e total', () => {
  const r = leitor.contarPedidos([
    pedido('Vinho Dv Catena Cabernet Malbec Argentino 750ml Cx 6 Und', 'dvcai'),
  ]);
  const texto = leitor.resumoTexto('Lacavi', r);
  assert.ok(texto.includes('Lacavi'));
  assert.ok(texto.includes('DV Cabernet Malbec: 6'));
  assert.ok(texto.includes('Total: 6 garrafa(s)'));
});

/* Bookmarklet em leitor.html deriva da fonte leitor.js (sem comentários). */
check('leitor.html embute o leitor.js enxuto e válido', () => {
  const html = fs.readFileSync(path.join(__dirname, 'leitor.html'), 'utf8');
  const href = html.match(/href="(javascript:[^"]+)"/)[1];
  const codigo = decodeURIComponent(href.slice('javascript:'.length));
  assert.ok(codigo.startsWith('void(()=>{'), 'bookmarklet precisa ir num IIFE, sem const global');
  assert.ok(codigo.includes('LeitorVinhos'));
  assert.ok(codigo.includes('KIT 03'));
  assert.ok(!codigo.includes('Fonte única'));
  /* Chrome/Brave desktop aceitam URL de favorito muito além disso;
   * o teto aqui é só não deixar crescer sem controle. */
  assert.ok(href.length < 40000, `bookmarklet longo demais: ${href.length}`);
  new Function(codigo); /* sintaxe válida */
  assert.ok(html.includes('Contar vinhos'));
});

/* Leitura do DOM: card certo por pedido, sem misturar status do vizinho. */
check('DOM fake: quantidade/SKU vêm do card do próprio pedido', () => {
  const montar = (titulo, textoCard) => {
    const link = { href: 'https://produto.mercadolivre.com.br/MLB-ficticio', innerText: titulo, parentElement: null };
    const card = { innerText: textoCard, parentElement: null, querySelectorAll: () => [link] };
    link.parentElement = card;
    return { link, card };
  };
  const a = montar('Vinho Dv Catena Cabernet Malbec Argentino 750ml Cx 6 Und',
    '1 unidade SKU: dvcai Etiqueta pronta para impressão');
  const b = montar('Kit Vinho Argentino Angelica, Dv Catena, El Enemigo E Alma',
    '2 unidades SKU: kitt4 Em devolução');
  const lista = { innerText: 'tudo', parentElement: null, querySelectorAll: () => [a.link, b.link] };
  a.card.parentElement = lista;
  b.card.parentElement = lista;
  const doc = {
    body: { innerText: 'Próximos dias\n2 vendas' },
    querySelectorAll: () => [a.link, b.link],
  };
  const { pedidos } = leitor.lerPedidosDaPagina(doc);
  assert.strictEqual(pedidos.length, 2);
  assert.strictEqual(pedidos[0].quantidade, 1);
  assert.strictEqual(pedidos[0].sku, 'dvcai');
  assert.strictEqual(pedidos[1].quantidade, 2);
  const r = leitor.contarPedidos(pedidos);
  assert.strictEqual(r.totalGarrafas, 6 + 8); /* devolução também conta: página aberta é o filtro */
});

/* Execução repetida: clicar no favorito duas vezes na mesma página não pode
 * lançar erro de redeclaração de const (bug da primeira versão). Roda o
 * bookmarklet gerado, decodificado, duas vezes no mesmo contexto vm com um
 * fake mínimo de página contendo um pedido (caixa com 6 = 6 garrafas). */
checkAsync('bookmarklet roda duas vezes seguidas na mesma página', async () => {
  const vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, 'leitor.html'), 'utf8');
  const href = html.match(/href="(javascript:[^"]+)"/)[1];
  const codigo = decodeURIComponent(href.slice('javascript:'.length));

  const link = {
    href: 'https://produto.mercadolivre.com.br/MLB-ficticio',
    innerText: 'Vinho Dv Catena Cabernet Malbec Argentino 750ml Cx 6 Und',
    parentElement: null,
  };
  const card = {
    innerText: '1 unidade SKU: dvcai Etiqueta pronta para impressão',
    parentElement: null,
    querySelectorAll: () => [link],
  };
  link.parentElement = card;

  const paineis = [];
  let painelAtual = null;
  const doc = {
    title: 'Vendas',
    documentElement: { scrollHeight: 800 },
    body: {
      innerText: 'Próximos dias\n1 vendas',
      scrollHeight: 800,
      appendChild(el) { painelAtual = el; paineis.push(el); },
    },
    querySelector: () => link,
    querySelectorAll: () => [link],
    getElementById: (id) => (painelAtual && painelAtual.id === id && !painelAtual.removido ? painelAtual : null),
    createElement: () => {
      const stubs = {};
      return {
        id: '', style: {}, innerHTML: '', removido: false,
        remove() { this.removido = true; },
        querySelector(sel) { return stubs[sel] || (stubs[sel] = { onclick: null, onchange: null, value: 'Adega Berne', textContent: '' }); },
      };
    },
  };
  const janela = { scrollY: 0, innerHeight: 800, scrollTo(x, y) { this.scrollY = y; } };
  const contexto = vm.createContext({
    document: doc,
    window: janela,
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: {},
    console,
    setTimeout,
  });
  const esperarResultado = async (painel) => {
    for (let i = 0; i < 400 && !painel.innerHTML.includes('garrafa(s) no total'); i += 1) {
      await new Promise((r) => setTimeout(r, 50));
    }
  };

  vm.runInContext(codigo, contexto); /* 1º clique: varre a página */
  assert.ok(paineis[0].innerHTML.includes('Lendo a página inteira'));
  await esperarResultado(paineis[0]);
  vm.runInContext(codigo, contexto); /* 2º clique: sem redeclaração */
  await esperarResultado(paineis[1]);
  assert.strictEqual(paineis.length, 2);
  assert.ok(paineis[0].removido, 'painel anterior é removido ao reler');
  assert.ok(paineis[0].innerHTML.includes('Por rótulo') && paineis[0].innerHTML.includes('DV Cabernet Malbec'));
  assert.ok(paineis[1].innerHTML.includes('leitor simples 25/12'));
  assert.ok(paineis[1].innerHTML.includes('Somar esta página ao total'));
  assert.ok(paineis[1].innerHTML.includes('Enviar para o site'));
});

/* Acumulador: somar páginas sem duplicar, separar adegas, zerar. */
check('acumulador soma páginas, deduplica e zera', () => {
  const comId = (id, titulo, sku, status) => ({ ...pedido(titulo, sku, 1, status), id });
  const pagina1 = [
    comId('b1', 'Kit Vinhos Rutine Dv Catena Alma Negra Angélica Zapata'),
    comId('b2', 'Kit Vinhos Rutine Dv Catena Alma Negra Angélica Zapata'),
    comId('b3', 'Kit 4 Vinhos Argentino Angélica, Enemigo, Alma E Dv Malbec', 'kit5'),
    comId('b4', 'Kit Vinhos Argentinos Angelica Zapata Dv Catena Alma Negra'),
    comId('b5', 'Kit 4 Vinhos Tinto Angelica, Dv Catena, El Enemigo E Alma Negra'),
    comId('b6', 'Relógio Garmin Forerunner 165 Smartwatch'),
    comId('b7', 'Kit Vinho Argentino Angelica, Dv Catena, El Enemigo E Alma', 'kitt4', 'Em devolução'),
  ];
  const pagina2 = [
    comId('b8', 'Vinho Dv Catena Cabernet Malbec Argentino 750ml Cx 6 Und', 'dvcai'),
    comId('b9', 'Kit Vinho Argentino Angelica, Dv Catena, El Enemigo E Alma', 'kitt4'),
  ];
  const memoria = new Map();
  const storage = {
    getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
    setItem: (k, v) => memoria.set(k, v),
    removeItem: (k) => memoria.delete(k),
  };

  let acum = leitor.carregarAcumulado(storage, 'Adega Berne');
  let soma = leitor.somarAoAcumulado(acum, pagina1);
  assert.strictEqual(soma.novos, 6);
  assert.strictEqual(soma.acumulado.totalGarrafas, 23);
  assert.strictEqual(soma.acumulado.paginas, 1);
  leitor.salvarAcumulado(storage, soma.acumulado);

  acum = leitor.carregarAcumulado(storage, 'Adega Berne');
  soma = leitor.somarAoAcumulado(acum, pagina2);
  assert.strictEqual(soma.novos, 2);
  assert.strictEqual(soma.acumulado.totalGarrafas, 33);
  assert.strictEqual(soma.acumulado.pedidos, 8);
  assert.strictEqual(soma.acumulado.paginas, 2);
  leitor.salvarAcumulado(storage, soma.acumulado);

  /* Somar a página 1 de novo não duplica. */
  acum = leitor.carregarAcumulado(storage, 'Adega Berne');
  soma = leitor.somarAoAcumulado(acum, pagina1);
  assert.strictEqual(soma.novos, 0);
  assert.strictEqual(soma.jaEstavam, 6);
  assert.strictEqual(soma.acumulado.totalGarrafas, 33);

  /* Lacavi não mistura com Berne. */
  const lacavi = leitor.carregarAcumulado(storage, 'Lacavi');
  assert.strictEqual(lacavi.totalGarrafas, 0);
  const somaLacavi = leitor.somarAoAcumulado(lacavi, pagina2);
  assert.strictEqual(somaLacavi.acumulado.totalGarrafas, 10);
  leitor.salvarAcumulado(storage, somaLacavi.acumulado);
  assert.strictEqual(leitor.carregarAcumulado(storage, 'Adega Berne').totalGarrafas, 33);

  /* Zerar limpa só a adega. */
  leitor.zerarAcumulado(storage, 'Adega Berne');
  assert.strictEqual(leitor.carregarAcumulado(storage, 'Adega Berne').totalGarrafas, 0);
  assert.strictEqual(leitor.carregarAcumulado(storage, 'Lacavi').totalGarrafas, 10);

  /* Resumo acumulado é colável na aba Totais. */
  const texto = leitor.resumoAcumuladoTexto(leitor.carregarAcumulado(storage, 'Lacavi'));
  assert.ok(texto.includes('Total acumulado (2 pedido(s) em 1 página(s))'));
  assert.ok(texto.includes('Total: 10 garrafa(s) em 2 pedido(s)'));
});

/* Aba Totais: hash do leitor + resumo colado da outra adega = 29. */
check('totais: hash e resumo colado combinam Berne + Lacavi = 29', () => {
  const totais = require('./totais.js');
  const memoria = new Map();
  const storage = {
    getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
    setItem: (k, v) => memoria.set(k, v),
    removeItem: (k) => memoria.delete(k),
  };
  const berne = {
    adega: 'Adega Berne', pedidos: 5, paginas: 1, totalGarrafas: 19,
    porVinho: {
      'DV Cabernet Malbec': 5, 'Alma Negra': 5, 'Angélica Cabernet Sauvignon': 3,
      'Angélica Malbec': 2, 'Rutini Cabernet Malbec': 2, 'El Enemigo Malbec': 2,
    },
    ids: ['b1'], atualizadoEm: new Date().toISOString(),
  };
  const url = leitor.urlEnviarParaSite(leitor.dadosParaSite('Adega Berne', berne, null));
  assert.ok(url.startsWith('https://david-casimiro.github.io/contagem-vinhos/totais.html#dados='));
  assert.ok(!decodeURIComponent(url).includes('b1'), 'ids de pedido não vão para o site');
  const recebido = totais.lerHash(url.slice(url.indexOf('#')));
  assert.strictEqual(recebido.adega, 'Adega Berne');
  assert.strictEqual(recebido.totalGarrafas, 19);
  totais.registrar(storage, recebido);

  const resumoLacavi = [
    'Contagem de vinhos — Lacavi',
    'Total acumulado (2 pedido(s) em 1 página(s))',
    '',
    'DV Cabernet Malbec: 7',
    'Alma Negra: 1',
    'Angélica Malbec: 1',
    'El Enemigo Malbec: 1',
    '',
    'Total: 10 garrafa(s) em 2 pedido(s)',
  ].join('\n');
  const colado = totais.parseResumo(resumoLacavi);
  assert.strictEqual(colado.adega, 'Lacavi');
  assert.strictEqual(colado.totalGarrafas, 10);
  assert.strictEqual(colado.pedidos, 2);
  totais.registrar(storage, colado);

  const combinado = totais.combinar(totais.carregar(storage));
  assert.strictEqual(combinado.totalGarrafas, 29);
  assert.deepStrictEqual(combinado.porVinho, {
    'DV Cabernet Malbec': 12, 'Alma Negra': 6, 'Angélica Cabernet Sauvignon': 3,
    'Angélica Malbec': 3, 'Rutini Cabernet Malbec': 2, 'El Enemigo Malbec': 3,
  });

  /* Inválidos não quebram nem inventam; limpar zera. */
  assert.strictEqual(totais.lerHash('#dados=lixo'), null);
  assert.strictEqual(totais.parseResumo('texto qualquer sem adega'), null);
  assert.strictEqual(totais.parseResumo('Contagem de vinhos — Lacavi\nVinho Inventado: 99'), null);
  totais.limpar(storage);
  assert.deepStrictEqual(totais.carregar(storage), {});
});


/* --- Correções da revisão de 25/12/2026 --- */

/* Risco 1: caixa/múltiplo genérico para qualquer vinho. */
check('múltiplo genérico: Cx/caixa/N und em qualquer vinho', () => {
  assert.deepStrictEqual(leitor.classificar('Alma Negra Cx 6 Und').garrafas, { 'Alma Negra': 6 });
  assert.deepStrictEqual(leitor.classificar('El Enemigo Malbec caixa com 12').garrafas, { 'El Enemigo Malbec': 12 });
  assert.deepStrictEqual(leitor.classificar('Angélica Chardonnay 2 und').garrafas, { 'Angélica Chardonnay': 2 });
  assert.deepStrictEqual(leitor.classificar('Rutini Cabernet Malbec 3 garrafas').garrafas, { 'Rutini Cabernet Malbec': 3 });
  assert.deepStrictEqual(leitor.classificar('Vinho Dv Catena Cabernet Malbec 750ml Cx 6 Und').garrafas, { 'DV Cabernet Malbec': 6 });
});

/* Risco 2: KIT 04/05 sem quantidade confirmada vai para revisão. */
check('KIT 04/05 ambíguo não é chutado', () => {
  assert.strictEqual(leitor.classificar('Kit Angélica Malbec e Angélica Cabernet Sauvignon').tipo, 'desconhecido');
  assert.strictEqual(leitor.classificar('Kit Angélica Cabernet Sauvignon').tipo, 'desconhecido');
  assert.strictEqual(leitor.classificar('Kit 6 Vinhos Angélica, Enemigo, Alma e DV').tipo, 'desconhecido');
  const r = leitor.contarPedidos([pedido('Kit Angélica Malbec e Cabernet')]);
  assert.strictEqual(r.totalGarrafas, 0);
  assert.strictEqual(r.naoReconhecidos.length, 1);
  assert.ok(r.naoReconhecidos[0].motivo.includes('KIT 04'));
});

/* Risco 3: SKU conhecido manda; desconhecido avisa e usa título. */
check('SKU primário com fallback avisado', () => {
  assert.strictEqual(leitor.classificar('Título editado qualquer', 'dvcai').rotulo, 'Caixa com 6');
  assert.strictEqual(leitor.classificar('Outro título', 'kitt4').rotulo, 'KIT 01');
  const r = leitor.contarPedidos([pedido('Alma Negra', 'sku-novo-123')]);
  assert.strictEqual(r.totalGarrafas, 1);
  assert.strictEqual(r.avisos.length, 1);
  assert.ok(r.avisos[0].includes('sku-novo-123'));
});

/* Regra simples de 25/12/2026: página com pedidos mistos conta
 * todos, independente de etapa/status. */
check('pedidos mistos: todos contam, sem filtro de etapa', () => {
  const status = ['A enviar', 'Enviado', 'Entregue', 'Pedido cancelado',
    'Em devolução', 'Reembolso em processamento', 'Troca aprovada', ''];
  const r = leitor.contarPedidos(status.map((st) => pedido('Alma Negra', '', 1, st)));
  assert.strictEqual(r.lidos, status.length);
  assert.strictEqual(r.contados, status.length);
  assert.strictEqual(r.totalGarrafas, status.length);
  const texto = leitor.resumoTexto('Lacavi', r);
  assert.ok(texto.includes(`Alma Negra: ${status.length}`));
});

/* Risco 5: pack com vários itens mantém status do pedido; qtd formatos. */
check('DOM pack: todos os itens do pedido contam', () => {
  const linkA = { href: 'https://produto.mercadolivre.com.br/MLB-a', innerText: 'Alma Negra', parentElement: null };
  const linkB = { href: 'https://produto.mercadolivre.com.br/MLB-b', innerText: 'Cordeiro', parentElement: null };
  const cardA = { innerText: 'Alma Negra\nQtd: 2', parentElement: null, querySelectorAll: () => [linkA] };
  const cardB = { innerText: 'Cordeiro\n1 unidade', parentElement: null, querySelectorAll: () => [linkB] };
  linkA.parentElement = cardA; linkB.parentElement = cardB;
  const pedidoPack = {
    innerText: '#2000012345678901\nAlma Negra\nQtd: 2\nCordeiro\n1 unidade\nEm devolução. Estamos devolvendo o produto.',
    parentElement: null, querySelectorAll: () => [linkA, linkB],
  };
  cardA.parentElement = pedidoPack; cardB.parentElement = pedidoPack;
  const doc = { title: 'Vendas', body: { innerText: 'Lacavi\n1 vendas' }, querySelectorAll: () => [linkA, linkB] };
  const { pedidos, adegaDetectada } = leitor.lerPedidosDaPagina(doc);
  assert.strictEqual(pedidos.length, 2);
  assert.strictEqual(pedidos[0].quantidade, 2);
  assert.strictEqual(adegaDetectada, 'Lacavi');
  const r = leitor.contarPedidos(pedidos);
  assert.strictEqual(r.totalGarrafas, 3);
});

/* Risco 6: data no acumulador/resumo/Totais e aviso de mistura. */
check('carimbo de data e aviso de dias misturados', () => {
  const totais = require('./totais.js');
  let acum = leitor.novoAcumulado('Lacavi');
  let soma = leitor.somarAoAcumulado(acum, [{ ...pedido('Alma Negra'), id: 'x1' }], '2026-12-22T15:00:00-03:00');
  assert.strictEqual(soma.avisoData, '');
  assert.ok(leitor.resumoAcumuladoTexto(soma.acumulado).includes('Data: 22/12/2026'));
  soma = leitor.somarAoAcumulado(soma.acumulado, [{ ...pedido('Cordeiro'), id: 'x2' }], '2026-12-25T15:00:00-03:00');
  assert.ok(soma.avisoData.includes('22/12/2026'));
  const colado = totais.parseResumo('Contagem de vinhos — Lacavi\nData: 22/12/2026\nAlma Negra: 5');
  assert.strictEqual(totais.dataBR(colado.dataContagem), '22/12/2026');
  const avisos = totais.avisosDatas({
    Lacavi: colado,
    'Adega Berne': { ...colado, adega: 'Adega Berne', dataContagem: '2026-12-25T15:00:00-03:00', atualizadoEm: '2026-12-25T15:00:00-03:00' },
  }, '2026-12-25T16:00:00-03:00');
  assert.strictEqual(avisos.length, 2);
});

/* Risco 7: detecção da adega pela conta. */
check('detectar adega pelo nome da conta', () => {
  assert.strictEqual(leitor.detectarAdega('Olá, Adega Berne\nVendas'), 'Adega Berne');
  assert.strictEqual(leitor.detectarAdega('Lacavi — Mercado Livre'), 'Lacavi');
  assert.strictEqual(leitor.detectarAdega('Vendas do dia'), null);
  assert.strictEqual(leitor.detectarAdega('Berne e Lacavi'), null);
});

/* Relatório da Bruna: formato exato dos prints de 22/12; compra manual. */
check('relatório Bruna idêntico ao formato dos prints', () => {
  const totais = require('./totais.js');
  const tot = {
    'Adega Berne': { porVinho: { 'Alma Negra': 5, 'Angélica Malbec': 31, 'DV Cabernet Malbec': 11, 'El Enemigo Malbec': 2, 'Rutini Cabernet Malbec': 3 } },
    Lacavi: { porVinho: { 'Angélica Chardonnay': 4, 'Angélica Malbec': 12, 'DV Cabernet Malbec': 18 } },
  };
  assert.strictEqual(totais.gerarRelatorioBruna(tot, { data: '22/12/2026' }), [
    'Lacave', 'Data: 22/12/2026', 'Angélica Chardonnay  4G', 'Angélica Malbec  12G', 'DV Cabernet Malbec  18G', '',
    'Berni', 'Data: 22/12/2026', 'Alma Negra  5G', 'Angélica Malbec  31G', 'DV Cabernet Malbec  11G',
    'El Enemigo Malbec  2G', 'Rutini Cabernet Malbec  3G', '',
    'Total De Vendas', 'Data: 22/12/2026', 'Alma Negra  5G', 'Angélica Chardonnay  4G',
    'Angélica Malbec  43G', 'DV Cabernet Malbec  29G', 'El Enemigo Malbec  2G', 'Rutini Cabernet Malbec  3G',
  ].join('\n'));
  assert.strictEqual(
    totais.gerarRelatorioCompra({ 'Alma Negra': 5, 'Angélica Chardonnay': 4, 'El Enemigo Malbec': 2 }, { data: '22/12/2026' }),
    ['Garrafas Para Compra', 'Data: 22/12/2026', 'Alma Negra  5G', 'Angélica Chardonnay  4G', 'El Enemigo Malbec  2G'].join('\n'),
  );
  /* Compra vazia não inventa nada a partir das vendas. */
  assert.strictEqual(totais.gerarRelatorioCompra({}, { data: '22/12/2026' }),
    'Garrafas Para Compra\nData: 22/12/2026');
});

/* --- Varredura da página inteira (lista virtualizada/lazy-load) --- */

/* Página fake: só os pedidos dentro da "tela" estão no DOM; rolar troca
 * quem está visível (virtualização) ou carrega mais (lazy-load). */
function paginaFake({ total, alturaItem = 200, tela = 800, lazy = false }) {
  let posicao = 0;
  let carregados = lazy ? Math.ceil(tela / alturaItem) : total;
  const progressos = [];
  let pausas = 0;
  let cancelado = false;
  const env = {
    ler: () => {
      const pedidos = [];
      for (let i = 0; i < carregados; i += 1) {
        const topo = i * alturaItem;
        if (topo + alturaItem > posicao && topo < posicao + tela) {
          pedidos.push({
            id: `${2000000000000000 + i}:alma negra`, titulo: 'Alma Negra',
            sku: '', quantidade: 1, status: 'Etiqueta pronta para impressão',
          });
        }
      }
      return { pedidos, adegaDetectada: 'Lacavi' };
    },
    posicao: () => posicao,
    altura: () => carregados * alturaItem,
    tela: () => tela,
    rolar: (y) => {
      posicao = Math.max(0, Math.min(y, Math.max(0, carregados * alturaItem - tela)));
      if (lazy && posicao + tela >= carregados * alturaItem - 4 && carregados < total) {
        carregados = Math.min(total, carregados + Math.ceil(tela / alturaItem));
      }
    },
    esperar: () => Promise.resolve(),
    progresso: (vistos) => progressos.push([vistos]),
    aguardarPausa: async () => { pausas += 1; },
    cancelado: () => cancelado,
  };
  return { env, progressos, pausas: () => pausas, cancelar: () => { cancelado = true; } };
}

checkAsync('varredura: lista virtualizada de 50 conta todos, sem duplicar', async () => {
  const fake = paginaFake({ total: 50 });
  const leitura = await leitor.varrerPagina(fake.env);
  assert.strictEqual(leitura.pedidos.length, 50);
  assert.strictEqual(new Set(leitura.pedidos.map((p) => p.id)).size, 50);
  assert.strictEqual(leitura.cancelado, false);
  assert.strictEqual(leitor.contarPedidos(leitura.pedidos).totalGarrafas, 50);
  assert.ok(fake.progressos.length > 3, 'progresso avisa durante a leitura');
  assert.deepStrictEqual(fake.progressos[fake.progressos.length - 1], [50]);
  assert.ok(fake.pausas() > 0, 'pausa é consultada a cada passo');
});

checkAsync('varredura: lazy-load que cresce ao rolar é lido até o fim', async () => {
  const fake = paginaFake({ total: 24, lazy: true });
  const leitura = await leitor.varrerPagina(fake.env);
  assert.strictEqual(leitura.pedidos.length, 24);
});

checkAsync('varredura: para quando não carrega mais', async () => {
  const fake = paginaFake({ total: 20 });
  const leitura = await leitor.varrerPagina(fake.env);
  assert.strictEqual(leitura.pedidos.length, 20);
  assert.strictEqual(leitura.cancelado, false);
});

checkAsync('varredura: cancelar no meio devolve parcial marcado', async () => {
  const fake = paginaFake({ total: 50 });
  const progressoOriginal = fake.env.progresso;
  fake.env.progresso = (vistos) => {
    progressoOriginal(vistos);
    if (vistos >= 12) fake.cancelar();
  };
  const leitura = await leitor.varrerPagina(fake.env);
  assert.strictEqual(leitura.cancelado, true);
  assert.ok(leitura.pedidos.length >= 12 && leitura.pedidos.length < 50);
});

checkAsync('varredura: monitor pequeno e grande contam o mesmo total', async () => {
  const pequena = await leitor.varrerPagina(paginaFake({ total: 37, tela: 400 }).env);
  const grande = await leitor.varrerPagina(paginaFake({ total: 37, tela: 1600 }).env);
  assert.strictEqual(pequena.pedidos.length, 37);
  assert.strictEqual(grande.pedidos.length, 37);
});


checkAsync('varredura: renderização lenta (card só aparece após espera) conta todos', async () => {
  /* Padrão real 25/12: pulo rápido + espera curta = só 2 de 8.
   * Aqui o card só entra no DOM depois de 2 coletas na mesma posição. */
  const total = 8; const alturaItem = 300; const tela = 720;
  let posicao = 0; let coletasNaPosicao = 0; let posicaoVista = -1;
  const env = {
    ler: () => {
      if (posicao !== posicaoVista) { posicaoVista = posicao; coletasNaPosicao = 0; }
      coletasNaPosicao += 1;
      const pedidos = [];
      if (coletasNaPosicao >= 2) {
        for (let i = 0; i < total; i += 1) {
          const topo = i * alturaItem;
          if (topo + alturaItem > posicao && topo < posicao + tela) {
            pedidos.push({ id: `${2000000000000000 + i}:angmal`, titulo: '4 Garrafas Vinho Argentino Angelica Zapata Malbec', sku: 'angmal', quantidade: 1, status: 'Para enviar' });
          }
        }
      }
      return { pedidos, adegaDetectada: 'Adega Berne' };
    },
    posicao: () => posicao, altura: () => total * alturaItem, tela: () => tela,
    rolar: (y) => { posicao = Math.max(0, Math.min(y, total * alturaItem - tela)); },
    esperar: () => Promise.resolve(), progresso: () => {}, aguardarPausa: async () => {}, cancelado: () => false,
  };
  const leitura = await leitor.varrerPagina(env);
  assert.strictEqual(leitura.pedidos.length, 8);
  assert.strictEqual(leitor.contarPedidos(leitura.pedidos).totalGarrafas, 32);
});

checkAsync('varredura: altura oscilando no fim não trava a leitura', async () => {
  const fake = paginaFake({ total: 3 });
  let oscila = 0;
  const alturaOriginal = fake.env.altura;
  fake.env.altura = () => alturaOriginal() + (oscila += 37) % 200;
  const leitura = await leitor.varrerPagina(fake.env);
  assert.strictEqual(leitura.pedidos.length, 3);
  assert.strictEqual(leitura.cancelado, false);
  assert.ok(leitura.diagnostico.passadas >= 1 && leitura.diagnostico.passos < 120, 'termina sem travar');
});

check('SKU angmal confirmado em tela = 4 Angélica Malbec', () => {
  const r = leitor.contarPedidos([{ titulo: '4 Garrafas Vinho Argentino Angelica Zapata Malbec', sku: 'angmal', quantidade: 1, status: 'Para enviar' }]);
  assert.strictEqual(r.totalGarrafas, 4);
  assert.strictEqual(r.porVinho['Angélica Malbec'], 4);
  assert.strictEqual(r.avisos.length, 0);
});

/* Padrão real 25/12/2026 (Berne, Próximos dias): 8 vendas, sendo 7 do
 * MESMO anúncio (href e texto do card idênticos) + 1 kit. Dedupe por
 * conteúdo entregava 2 pedidos; o certo é 8 pedidos e 32 garrafas. */
check('DOM real: 7 pedidos idênticos + 1 kit = 8 pedidos, 32 garrafas', () => {
  const montarPedido = (numero, titulo, href, textoCard, topo) => {
    const link = { href, innerText: titulo, parentElement: null };
    const card = {
      innerText: textoCard, parentElement: null,
      querySelectorAll: () => [link],
      getBoundingClientRect: () => ({ top: topo }),
    };
    link.parentElement = card;
    const container = {
      innerText: `#${numero}\n${textoCard}`, parentElement: null,
      querySelectorAll: () => [link],
    };
    card.parentElement = container;
    return { link, card, container };
  };
  const hrefAngmal = 'https://produto.mercadolivre.com.br/MLB-5318140877-4-garrafas-_JM';
  const textoAngmal = '4 Garrafas Vinho Argentino Angelica Zapata Malbec\n1 unidade\nSKU: angmal';
  const itens = [];
  for (let i = 0; i < 7; i += 1) {
    itens.push(montarPedido(2000016800000000 + i, '4 Garrafas Vinho Argentino Angelica Zapata Malbec', hrefAngmal, textoAngmal, i * 320));
  }
  itens.push(montarPedido(2000016899999999,
    'Kit 4 Vinhos Tinto Angelica Zapata, Dv Catena, El Enemigo E Alma Negra',
    'https://produto.mercadolivre.com.br/MLB-7697528022-kit-_JM',
    'Kit 4 Vinhos Tinto Angelica Zapata, Dv Catena, El Enemigo E Alma Negra\n1 unidade', 7 * 320));
  const lista = {
    innerText: 'Próximos dias\n8 vendas', parentElement: null,
    querySelectorAll: () => itens.map((i) => i.link),
  };
  for (const item of itens) item.container.parentElement = lista;
  const doc = {
    title: 'Vendas', body: { innerText: 'Próximos dias\n8 vendas' },
    defaultView: { scrollY: 0 },
    querySelectorAll: () => itens.map((i) => i.link),
  };
  const { pedidos } = leitor.lerPedidosDaPagina(doc);
  assert.strictEqual(pedidos.length, 8);
  assert.strictEqual(new Set(pedidos.map((p) => p.id)).size, 8);
  const r = leitor.contarPedidos(pedidos);
  assert.strictEqual(r.lidos, 8);
  assert.strictEqual(r.totalGarrafas, 32);
  assert.deepStrictEqual(r.porVinho, {
    'Angélica Malbec': 29, 'Alma Negra': 1, 'DV Cabernet Malbec': 1, 'El Enemigo Malbec': 1,
  });
});

/* Sem número do pedido no DOM: posição distingue idênticos e reler o
 * mesmo card não duplica. */
check('DOM sem número: posição separa pedidos idênticos', () => {
  const montar = (topo) => {
    const link = { href: 'https://produto.mercadolivre.com.br/MLB-x-_JM', innerText: 'Alma Negra', parentElement: null };
    const card = {
      innerText: 'Alma Negra\n1 unidade', parentElement: null,
      querySelectorAll: () => [link],
      getBoundingClientRect: () => ({ top: topo }),
    };
    link.parentElement = card;
    return { link, card };
  };
  const a = montar(0); const b = montar(320); const c = montar(640);
  const lista = { innerText: 'tudo', parentElement: null, querySelectorAll: () => [a.link, b.link, c.link] };
  a.card.parentElement = lista; b.card.parentElement = lista; c.card.parentElement = lista;
  const doc = {
    title: 'Vendas', body: { innerText: '3 vendas' }, defaultView: { scrollY: 0 },
    querySelectorAll: () => [a.link, b.link, c.link],
  };
  const primeira = leitor.lerPedidosDaPagina(doc).pedidos;
  const segunda = leitor.lerPedidosDaPagina(doc).pedidos;
  assert.strictEqual(primeira.length, 3);
  assert.deepStrictEqual(primeira.map((p) => p.id), segunda.map((p) => p.id));
});

Promise.all(pendentes).then(() => {
  console.log(`\n${passed} ok${process.exitCode ? ', com falha(s)' : ''}`);
});
