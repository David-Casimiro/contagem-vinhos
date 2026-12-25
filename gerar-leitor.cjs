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
  :focus-visible{outline:3px solid var(--accent-bright);outline-offset:2px}
  .passos{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px;padding:0;list-style:none}
  .passos li{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;color:var(--dim);margin:0}
  .passos b{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--accent-bright);color:var(--on-accent)}
</style>
</head>
<body>
<main class="wrap">
  <h1>LEITOR DE TELA</h1>
  <p class="sub">Conta as garrafas na página de Vendas do Mercado Livre. Leitura local: nada sai do navegador e nenhum pedido é alterado.</p>
  <ol class="passos" aria-label="Como usar"><li><b>1</b> Instalar</li><li><b>2</b> Contar</li><li><b>3</b> Enviar aos Totais</li></ol>
  <nav>
    <a href="./">Contagem</a>
    <a href="leitor.html" aria-current="page">Leitor</a>
    <a href="totais.html">Totais</a>
  </nav>

  <section class="card">
    <h2>1 · Instalar (uma vez por navegador)</h2>
    <ol>
      <li>Mostre a barra de favoritos: <code>Ctrl</code> + <code>Shift</code> + <code>B</code> (Chrome e Brave).</li>
      <li>Arraste este botão para a barra de favoritos:</li>
    </ol>
    <p><a class="arrastar" href="${bookmarklet}">Contar vinhos</a></p>
    <p class="aviso">Chrome = <b>Adega Berne</b> · Brave = <b>Lacavi</b>. Instale nos dois.</p>
    <p class="aviso"><b>Já tinha?</b> Apague o favorito antigo e arraste este novo uma vez em cada navegador.</p>
  </section>

  <section class="card">
    <h2>2 · Contar</h2>
    <ol>
      <li>Abra <b>Vendas</b> no Mercado Livre, filtrado para o dia.</li>
      <li>Clique no favorito <b>Contar vinhos</b>: ele rola a página inteira sozinho, contando tudo — não precisa rolar na mão. Dá para pausar ou cancelar no cartão de progresso.</li>
      <li>Confira a adega no resultado.</li>
      <li>Toque em <b>Somar esta página ao total</b>. Mais de 50 pedidos? Próxima página e some de novo — não duplica.</li>
      <li><b>3 ·</b> Toque em <b>Enviar aos Totais</b> e copie o relatório lá.</li>
    </ol>
    <p class="aviso">Conta <b>todos os pedidos da página aberta</b> — abra o grupo/filtro que quer contar, sem regra de etapa. O que ele não reconhecer aparece à parte para conferir — nunca inventa composição. Contagem nova? <b>Zerar total</b> no painel.</p>
  </section>

  <p style="margin-top:20px"><a href="./">← Voltar à Contagem de Vinhos</a></p>
</main>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'leitor.html'), html);
console.log(`leitor.html gerado (${html.length} bytes, bookmarklet ${bookmarklet.length} caracteres)`);
