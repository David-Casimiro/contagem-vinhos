/* Contagem de Vinhos — smoke test estático (node test-smoke.cjs).
 * Não prova o uso real no celular; prova estrutura, padrão visual Casium,
 * chaves de dados salvos intactas e os 11 vinhos/valores de 17/12/2026. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = __dirname;
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('index.html');
const readme = read('README.md');
const manifest = JSON.parse(read('manifest.webmanifest'));
const icon = read('icon.svg');
const iconMaskable = read('icon-maskable.svg');

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) { passed++; console.log(`ok - ${name}`); }
  else { failed++; console.log(`FALHOU - ${name}`); }
}

/* JS do app compila (sintaxe) sem executar */
const script = html.match(/<script>\n([\s\S]*)\n<\/script>/)[1];
let compiles = true;
try { new Function(script); } catch { compiles = false; }
check('JS do app compila', compiles);

/* Dados salvos intactos: mesmas chaves de localStorage de sempre */
check('chaves localStorage intactas',
  script.includes('LS_QTY="contagem-vinhos-v1-qty"') &&
  script.includes('LS_CUSTOM="contagem-vinhos-v1-custom"'));

/* Lista atual (17/12/2026): exatamente 11 vinhos, com os valores dados */
const tudo = html + readme + JSON.stringify(manifest);
const esperado = [
  ['Alma Negra', 450], ['Angélica Cabernet Sauvignon', 290],
  ['Angélica Chardonnay', 290], ['Angélica Malbec', 310],
  ['Cordeiro', 130], ['DV Cabernet Malbec', 260],
  ['DV Malbec-Malbec', 320], ['El Enemigo Malbec', 360],
  ['Luigi Bosca Malbec', 260], ['Nicolás Catena Bonarda', 570],
  ['Rutini Cabernet Malbec', 320],
];
const lista = script.match(/const WINES = \[([\s\S]*?)\]\.map/)[1];
const entradas = [...lista.matchAll(/\["[^"]+","([^"]+)","(?:tinto|branco)",(\d+)\]/g)]
  .map((m) => [m[1], Number(m[2])]);
check('11 vinhos com nomes e valores exatos',
  JSON.stringify(entradas) === JSON.stringify(esperado));
check('valor exibido, subtotal, total e exportação com valores',
  html.includes('id="total-value"') && script.includes('brl(n*priceOf(w))') &&
  script.includes('"Valor (R$)"') && script.includes('Subtotal:getQty(w.id)*priceOf(w)'));

/* Padrão Casium + espaços: tokens, temas, sem azul/verde antigo */
check('tokens Casium claro/escuro',
  html.includes('--accent:#a05e2c') && html.includes('--accent:#cf8a4b') &&
  html.includes('--bg:#f2f1ee') && html.includes('--bg:#131315') &&
  html.includes('prefers-color-scheme:dark'));
check('sem cores do tema antigo', !/#1e3a2f|#b9975b|#f7f1e5/.test(tudo));
check('cartões raio 14 + sombra + chips 48px + foco visível',
  html.includes('--radius:14px') && html.includes('box-shadow:var(--shadow)') &&
  html.includes('.chip{flex:0 0 auto;min-height:48px') &&
  html.includes(':focus-visible{outline:3px solid var(--focus)'));
check('safe areas', html.includes('env(safe-area-inset-bottom'));

/* Logo nova em favicon, header e manifest */
check('logo no favicon e no header',
  html.includes('<link rel="icon" type="image/svg+xml" href="icon.svg">') &&
  html.includes('<img class="brandMark" src="icon.svg"'));
check('manifest grafite com ícones any + maskable',
  manifest.theme_color === '#17171a' && manifest.background_color === '#17171a' &&
  manifest.icons.some((i) => i.src === 'icon.svg' && i.purpose === 'any') &&
  manifest.icons.some((i) => i.src === 'icon-maskable.svg' && i.purpose === 'maskable'));
check('logo grafite + cobre nos dois SVGs',
  icon.includes('#c47b3a') && icon.includes('#131315') &&
  iconMaskable.includes('#c47b3a') && iconMaskable.includes('#131315'));

/* IDs usados no JS existem no HTML */
const idsUsed = [...script.matchAll(/\$\("#([a-z-]+)"\)/g)].map((m) => m[1]);
check('todos os IDs do JS existem no HTML',
  [...new Set(idsUsed)].every((id) => html.includes(`id="${id}"`)));

console.log(`\n${passed} ok, ${failed} falha(s)`);
process.exit(failed ? 1 : 0);
