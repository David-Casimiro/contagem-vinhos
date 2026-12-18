/* Testes do leitor de tela (node test-leitor.cjs).
 * Fixtures com títulos/SKU/status reais observados em 17/12/2026,
 * sem nomes de compradores nem números de pedido. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leitor = require('./leitor.js');

let passed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log(`ok - ${name}`); }
  catch (erro) { console.log(`FALHOU - ${name}: ${erro.message}`); process.exitCode = 1; }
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

/* (c) Devolução fora da conta e quantidade multiplicando. */
check('devolução excluída; quantidade multiplica', () => {
  const r = leitor.contarPedidos([
    pedido('Vinho Argentino Angélica Zapata Malbec 04 Und', 'angelica4', 3,
      'Devolução a caminho. Chegará entre 17 e 18 de dezembro. Retornará para você porque a entrega foi recusada.'),
    pedido('Vinho Dv Catena Cabernet Malbec Argentino 750ml Cx 6 Und', 'dvcai', 2),
    pedido('Kit Vinho Argentino Angelica, Dv Catena, El Enemigo E Alma', 'kitt4', 1,
      'Em devolução. Estamos devolvendo o produto ao centro de distribuição.'),
  ]);
  assert.strictEqual(r.totalGarrafas, 12);
  assert.deepStrictEqual(r.porVinho, { 'DV Cabernet Malbec': 12 });
  assert.strictEqual(r.devolucoes.length, 2);
});

/* Kits de referência e avulsos. */
check('KIT 02/04/05 e avulsos reconhecidos', () => {
  assert.deepStrictEqual(
    leitor.classificar('Kit DV Malbec-Malbec, DV Cabernet Malbec, Alma Negra, Angélica Cabernet Sauvignon').garrafas,
    { 'DV Malbec-Malbec': 1, 'DV Cabernet Malbec': 1, 'Alma Negra': 1, 'Angélica Cabernet Sauvignon': 1 },
  );
  assert.strictEqual(leitor.classificar('Kit Angélica Malbec e Angélica Cabernet Sauvignon').rotulo, 'KIT 04');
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
  assert.ok(href.length < 18000, `bookmarklet longo demais: ${href.length}`);
  new Function(codigo); /* sintaxe válida */
  assert.ok(html.includes('Contar vinhos'));
});

/* Leitura do DOM: card certo por pedido, sem misturar status do vizinho. */
check('DOM fake: quantidade/SKU/status vêm do card do próprio pedido', () => {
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
  const { pedidos, esperado } = leitor.lerPedidosDaPagina(doc);
  assert.strictEqual(esperado, 2);
  assert.strictEqual(pedidos.length, 2);
  assert.strictEqual(pedidos[0].quantidade, 1);
  assert.strictEqual(pedidos[0].sku, 'dvcai');
  assert.strictEqual(pedidos[1].quantidade, 2);
  const r = leitor.contarPedidos(pedidos);
  assert.strictEqual(r.totalGarrafas, 6);
  assert.strictEqual(r.devolucoes.length, 1);
});

/* Execução repetida: clicar no favorito duas vezes na mesma página não pode
 * lançar erro de redeclaração de const (bug da primeira versão). Roda o
 * bookmarklet gerado, decodificado, duas vezes no mesmo contexto vm com um
 * fake mínimo de página contendo um pedido (caixa com 6 = 6 garrafas). */
check('bookmarklet roda duas vezes seguidas na mesma página', () => {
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
    body: {
      innerText: 'Próximos dias\n1 vendas',
      appendChild(el) { painelAtual = el; paineis.push(el); },
    },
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
  const contexto = vm.createContext({
    document: doc,
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: {},
    console,
  });

  vm.runInContext(codigo, contexto); /* 1º clique */
  vm.runInContext(codigo, contexto); /* 2º clique: sem redeclaração */
  assert.strictEqual(paineis.length, 2);
  assert.ok(paineis[0].removido, 'painel anterior é removido ao reler');
  assert.ok(paineis[0].innerHTML.includes('Total: 6 garrafa(s)'));
  assert.ok(paineis[1].innerHTML.includes('Total: 6 garrafa(s)'));
});

console.log(`\n${passed} ok${process.exitCode ? ', com falha(s)' : ''}`);
