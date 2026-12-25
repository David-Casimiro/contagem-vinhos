/* Gera leitor.html a partir de leitor.js (fonte única do bookmarklet).
 * Uso: node gerar-leitor.cjs
 * O href javascript: é o leitor.js inteiro codificado — sem lógica duplicada.
 * O código vai dentro de um IIFE (void(()=>{ ... })();): sem isso, o
 * `const LeitorVinhos` cairia no escopo global da página e o segundo clique
 * no favorito lançaria erro de redeclaração, sem acontecer nada. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = __dirname;
const fonte = fs.readFileSync(path.join(root, 'leitor.js'), 'utf8');
/* Enxuga só comentários e indentação para caber num favorito;
   a lógica continua sendo exatamente a do leitor.js. */
/* Minificação conservadora: tira comentários e espaços fora de strings,
 * templates e regex. A lógica continua exatamente a do leitor.js. */
function minificar(codigo) {
  const semComentarios = codigo.replace(/\/\*[\s\S]*?\*\//g, '');
  let saida = '';
  let i = 0;
  const ehPalavra = (c) => /[A-Za-z0-9_$]/.test(c || '');
  while (i < semComentarios.length) {
    const c = semComentarios[i];
    if (c === "'" || c === '"' || c === '`') {
      /* String/template: copia inteiro, respeitando escape e ${ }. */
      let j = i + 1; let profundidade = 0;
      while (j < semComentarios.length) {
        const d = semComentarios[j];
        if (d === '\\') { j += 2; continue; }
        if (c === '`' && d === '$' && semComentarios[j + 1] === '{') { profundidade += 1; j += 2; continue; }
        if (c === '`' && d === '}' && profundidade > 0) { profundidade -= 1; j += 1; continue; }
        if (d === c && profundidade === 0) { j += 1; break; }
        j += 1;
      }
      saida += semComentarios.slice(i, j); i = j; continue;
    }
    if (c === '/' && /[(=,:[!&|?;{]/.test(saida.trimEnd().slice(-1) || '(')) {
      /* Regex: copia até o fechamento, respeitando classe [ ]. */
      let j = i + 1; let classe = false;
      while (j < semComentarios.length) {
        const d = semComentarios[j];
        if (d === '\\') { j += 2; continue; }
        if (d === '[') classe = true;
        if (d === ']') classe = false;
        if (d === '/' && !classe) { j += 1; break; }
        j += 1;
      }
      while (j < semComentarios.length && /[a-z]/i.test(semComentarios[j])) j += 1;
      saida += semComentarios.slice(i, j); i = j; continue;
    }
    if (/\s/.test(c)) {
      let j = i;
      while (j < semComentarios.length && /\s/.test(semComentarios[j])) j += 1;
      const antes = saida.slice(-1); const depois = semComentarios[j] || '';
      if (ehPalavra(antes) && ehPalavra(depois)) saida += ' ';
      i = j; continue;
    }
    saida += c; i += 1;
  }
  return saida.replace(/;}/g, '}');
}
const enxuta = minificar(fonte);
const bookmarklet = 'javascript:' + encodeURIComponent(`void(()=>{\n${enxuta}\n})();`);

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#131315">
<meta name="description" content="Leitor de tela: conta as garrafas direto na página de Vendas do Mercado Livre, sem exportar Excel.">
<title>Leitor de tela — Contagem de Vinhos</title>
<link rel="icon" type="image/svg+xml" href="icon.svg">
<style>
  :root{color-scheme:light dark;--bg:#f2f1ee;--surface:#fff;--text:#1d1d20;--dim:#55534e;--border:#d8d5cd;--accent:#a05e2c;--accent-bright:#c07f3e;--on-accent:#1c130a;--radius:14px;--shadow:0 1px 2px rgb(23 23 26/.06),0 8px 24px rgb(23 23 26/.06)}
  @media(prefers-color-scheme:dark){:root{--bg:#131315;--surface:#1c1c1f;--text:#ece9e2;--dim:#a9a49a;--border:#33322f;--accent:#cf8a4b;--accent-bright:#e0a05e;--shadow:0 1px 2px rgb(0 0 0/.35),0 8px 24px rgb(0 0 0/.3)}}
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--text);line-height:1.55}
  .wrap{max-width:720px;margin:0 auto;padding:24px 16px 48px}
  h1{font-size:1.35rem;letter-spacing:.08em;margin:8px 0 4px}
  .sub{color:var(--dim);margin:0 0 20px}
  .card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);padding:18px;margin-top:14px}
  .arrastar{display:inline-flex;align-items:center;min-height:56px;padding:0 26px;border-radius:12px;background:var(--accent-bright);color:var(--on-accent);font-size:18px;font-weight:800;text-decoration:none;cursor:grab}
  ol{margin:8px 0;padding-left:22px}
  li{margin:8px 0}
  code{background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:1px 6px}
  a{color:var(--accent);font-weight:700}
  .aviso{color:var(--dim);font-size:14px}
  nav{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 18px}
  nav a{min-height:48px;display:inline-flex;align-items:center;padding:0 18px;border:1.5px solid var(--border);border-radius:999px;color:var(--text);text-decoration:none;font-weight:700;background:var(--surface)}
  nav a[aria-current="page"]{background:var(--accent-bright);color:var(--on-accent);border-color:transparent}
</style>
</head>
<body>
<main class="wrap">
  <h1>LEITOR DE TELA</h1>
  <p class="sub">Conta as garrafas direto na página de Vendas do Mercado Livre — sem baixar Excel, sem login novo. A leitura é local, no seu navegador: nada é enviado para fora e nenhum pedido é alterado.</p>
  <nav>
    <a href="./">Contagem</a>
    <a href="leitor.html" aria-current="page">Leitor</a>
    <a href="totais.html">Totais</a>
  </nav>

  <section class="card">
    <h2>Instalar (uma vez, em cada navegador)</h2>
    <ol>
      <li>Mostre a barra de favoritos: <code>Ctrl</code> + <code>Shift</code> + <code>B</code> (Chrome e Brave).</li>
      <li>Arraste este botão para a barra de favoritos:</li>
    </ol>
    <p><a class="arrastar" href="${bookmarklet}">Contar vinhos</a></p>
    <p class="aviso">Chrome é a <b>Adega Berne</b> e Brave é a <b>Lacavi</b> — instale nos dois. Se arrastar não funcionar, clique com o botão direito no botão, copie o endereço do link e crie um favorito manual colando esse endereço.</p>
    <p class="aviso"><b>Já tinha instalado?</b> Apague o favorito antigo e arraste este botão novo uma vez em cada navegador (a versão antiga só funcionava no primeiro clique). Depois disso, pode clicar no favorito quantas vezes quiser, sem arrastar de novo.</p>
  </section>

  <section class="card">
    <h2>Usar</h2>
    <ol>
      <li>Abra a lista de <b>Vendas</b> do Mercado Livre já filtrada para o dia (ex.: pedidos para amanhã) e role até o fim para carregar todos os pedidos.</li>
      <li>Clique no favorito <b>Contar vinhos</b> e confira a adega no painel (Berne ou Lacavi — ele lembra da última vez).</li>
      <li>Toque em <b>Somar esta página ao total</b>. O Mercado Livre mostra até 50 pedidos por página: se houver mais, vá à próxima página, clique no favorito de novo e some de novo — o total acumula, e somar a mesma página duas vezes não duplica.</li>
      <li>Terminou? Toque em <b>Enviar para o site</b> para ver o total na aba <a href="totais.html">Totais</a>, ou em <b>Copiar resumo</b> para colar onde quiser.</li>
      <li>Para começar uma contagem nova, toque em <b>Zerar total acumulado</b> no painel.</li>
    </ol>
    <p class="aviso">Devoluções ficam fora da conta e aparecem listadas à parte. Título que o leitor não reconhecer também aparece à parte, para conferir na mão — ele nunca inventa composição. Se a página mostrar mais vendas do que pedidos lidos, o painel avisa para rolar até o fim e reler.</p>
  </section>

  <p style="margin-top:20px"><a href="./">← Voltar à Contagem de Vinhos</a></p>
</main>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'leitor.html'), html);
console.log(`leitor.html gerado (${html.length} bytes, bookmarklet ${bookmarklet.length} caracteres)`);
