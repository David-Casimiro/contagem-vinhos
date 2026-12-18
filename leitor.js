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
    ['angelica chardonnay', 'Angélica Chardonnay'],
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

  const normalizar = (texto) => String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  const ehDevolucao = (texto) => /devoluc|em devolucao|retornara|retornar para|devolver|devolvendo|cancelamos a venda|venda cancelada/.test(normalizar(texto));

  /* Classifica um anúncio. Retorna { tipo: 'ok'|'ignorado'|'desconhecido',
   * rotulo, garrafas: { vinho: quantidade por unidade do pedido } }.
   * Título que não dá para identificar com certeza nunca é inventado. */
  function classificar(titulo, sku) {
    const t = normalizar(titulo);
    const s = normalizar(sku);
    const ok = (rotulo, garrafas) => ({ tipo: 'ok', rotulo, garrafas });

    if (s === 'angelica4' || /angelica( zapata)? malbec 0?4 und/.test(t)) {
      return ok('Angélica Malbec (4 und)', { [ANG_MAL]: 4 });
    }
    if (/\bdv\b/.test(t) && /(cx|caixa) (com )?6/.test(t)) {
      return ok('Caixa com 6', KITS['Caixa com 6']);
    }

    const tem = {
      rutini: /rutini|rutine/.test(t),
      enemigo: /enemigo/.test(t),
      alma: /alma/.test(t),
      dv: /\bdv\b/.test(t),
      angelica: /angelica/.test(t),
    };
    if (tem.rutini && tem.dv && tem.alma && tem.angelica) return ok('KIT 03', KITS['KIT 03']);
    if (/dv malbec[ -]malbec/.test(t) && tem.alma && tem.angelica) return ok('KIT 02', KITS['KIT 02']);
    if (tem.angelica && tem.enemigo && tem.alma && tem.dv) return ok('KIT 01', KITS['KIT 01']);
    if (tem.angelica && tem.dv && tem.alma) return ok('KIT 06', KITS['KIT 06']);
    if (/kit/.test(t) && tem.angelica && !tem.dv && !tem.alma && !tem.enemigo && !tem.rutini) {
      if (/malbec/.test(t) && /cabernet/.test(t)) return ok('KIT 04', KITS['KIT 04']);
      if (/cabernet/.test(t)) return ok('KIT 05', KITS['KIT 05']);
    }

    for (const [trecho, nome] of AVULSOS) {
      if (t.includes(trecho)) return ok(nome, { [nome]: 1 });
    }

    const pareceVinho = /vinho|kit|angelica|alma|catena|rutini|rutine|enemigo|luigi|cordeiro|malbec|chardonnay|bonarda/.test(t);
    return { tipo: pareceVinho ? 'desconhecido' : 'ignorado', rotulo: titulo, garrafas: {} };
  }

  /* pedidos: [{ titulo, sku, quantidade, status }] -> contagem completa. */
  function contarPedidos(pedidos) {
    const resultado = {
      lidos: pedidos.length, contados: 0, totalGarrafas: 0,
      porVinho: {}, devolucoes: [], ignorados: [], naoReconhecidos: [],
    };
    for (const pedido of pedidos) {
      const qtd = Math.max(1, parseInt(pedido.quantidade, 10) || 1);
      const item = { titulo: pedido.titulo, quantidade: qtd };
      if (ehDevolucao(pedido.status)) { resultado.devolucoes.push(item); continue; }
      const classe = classificar(pedido.titulo, pedido.sku);
      if (classe.tipo === 'ignorado') { resultado.ignorados.push(item); continue; }
      if (classe.tipo === 'desconhecido') { resultado.naoReconhecidos.push(item); continue; }
      resultado.contados += 1;
      for (const [vinho, porUnidade] of Object.entries(classe.garrafas)) {
        const total = porUnidade * qtd;
        resultado.porVinho[vinho] = (resultado.porVinho[vinho] || 0) + total;
        resultado.totalGarrafas += total;
      }
    }
    return resultado;
  }

  function resumoTexto(adega, resultado) {
    const linhas = [`Contagem de vinhos — ${adega}`, ''];
    const ordenado = Object.entries(resultado.porVinho).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    for (const [vinho, qtd] of ordenado) linhas.push(`${vinho}: ${qtd}`);
    linhas.push('', `Total: ${resultado.totalGarrafas} garrafa(s) em ${resultado.contados} pedido(s)`);
    if (resultado.devolucoes.length) linhas.push(`Devoluções fora da conta: ${resultado.devolucoes.length}`);
    if (resultado.naoReconhecidos.length) {
      linhas.push('', 'Não reconhecidos (conferir na mão):');
      for (const item of resultado.naoReconhecidos) linhas.push(`- ${item.quantidade}x ${item.titulo}`);
    }
    return linhas.join('\n');
  }

  /* ---------- Leitura do DOM da página de Vendas ---------- */

  function textoDoCard(link) {
    /* Sobe até o maior ancestral que ainda contém um único produto:
       é o card do pedido, com quantidade, SKU e status do mesmo pedido. */
    let card = link;
    let atual = link.parentElement;
    for (let nivel = 0; atual && nivel < 14; nivel += 1) {
      const produtos = atual.querySelectorAll('a[href*="produto.mercadolivre.com.br"]');
      if (produtos.length > 1) break;
      if ((atual.innerText || '').length > 6000) break;
      card = atual;
      atual = atual.parentElement;
    }
    return card.innerText || '';
  }

  function lerPedidosDaPagina(doc) {
    const links = [...doc.querySelectorAll('a[href*="produto.mercadolivre.com.br"]')]
      .filter((link) => (link.innerText || '').trim().length > 3);
    const pedidos = [];
    const cardsVistos = new Set();
    for (const link of links) {
      const textoCard = textoDoCard(link);
      const chave = `${link.href}|${textoCard.slice(0, 120)}`;
      if (cardsVistos.has(chave)) continue;
      cardsVistos.add(chave);
      const qtd = textoCard.match(/(\d+)\s+unidades?\b/i);
      const sku = textoCard.match(/SKU:\s*([A-Za-z0-9_-]+)/i);
      pedidos.push({
        titulo: (link.innerText || '').trim().replace(/\s+/g, ' '),
        sku: sku ? sku[1] : '',
        quantidade: qtd ? parseInt(qtd[1], 10) : 1,
        status: textoCard,
      });
    }
    const esperado = (doc.body.innerText || '').match(/(\d+)\s+vendas\b/i);
    return { pedidos, esperado: esperado ? parseInt(esperado[1], 10) : null };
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
    document.getElementById('leitor-vinhos-painel')?.remove();
    const painel = document.createElement('div');
    painel.id = 'leitor-vinhos-painel';
    painel.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(19,19,21,.72);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
    document.body.appendChild(painel);

    const renderizar = () => {
      let adega = 'Adega Berne';
      try { adega = localStorage.getItem('contagem-vinhos-leitor-adega') || adega; } catch { /* segue com o padrão */ }
      let corpo;
      let resultado = null;
      try {
        const { pedidos, esperado } = lerPedidosDaPagina(document);
        resultado = contarPedidos(pedidos);
        const aviso = esperado && resultado.lidos < esperado
          ? `<p style="background:#3a2c1e;border:1px solid #cf8a4b;border-radius:10px;padding:10px 12px">A página mostra <b>${esperado} vendas</b>, mas só <b>${resultado.lidos} pedido(s)</b> estavam carregados. Role a lista até o fim para carregar todos e clique em <b>Reler</b>.</p>`
          : '';
        const linhas = Object.entries(resultado.porVinho)
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([vinho, qtd]) => `<tr><td style="padding:7px 8px;border-bottom:1px solid #33322f">${escapar(vinho)}</td><td style="padding:7px 8px;border-bottom:1px solid #33322f;text-align:right;font-weight:700">${qtd}</td></tr>`)
          .join('');
        corpo = `${aviso}
          <p style="margin:4px 0 10px;color:#a9a49a">${resultado.lidos} pedido(s) lido(s) · ${resultado.contados} contado(s)</p>
          ${linhas ? `<table style="width:100%;border-collapse:collapse">${linhas}</table>` : '<p>Nenhuma garrafa reconhecida nesta tela.</p>'}
          <p style="font-size:20px;font-weight:800;margin:14px 0 4px">Total: ${resultado.totalGarrafas} garrafa(s)</p>
          ${listaItens('Devoluções (fora da conta)', resultado.devolucoes)}
          ${listaItens('Não reconhecidos — conferir na mão', resultado.naoReconhecidos)}
          ${listaItens('Ignorados (não é vinho)', resultado.ignorados)}`;
      } catch (erro) {
        corpo = `<p style="background:#3a1e1e;border:1px solid #f87171;border-radius:10px;padding:10px 12px">Não consegui ler esta página: ${escapar(erro.message || erro)}. Confira se você está na lista de Vendas e tente de novo.</p>`;
      }
      painel.innerHTML = `<div style="background:#1c1c1f;color:#ece9e2;border:1px solid #33322f;border-radius:14px;max-width:560px;width:100%;padding:18px;box-shadow:0 18px 50px rgba(0,0,0,.5)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
          <h2 style="margin:0;font-size:19px;letter-spacing:.06em">CONTAGEM DE VINHOS</h2>
          <button id="leitor-fechar" style="background:transparent;border:1.5px solid #cf8a4b;color:#e8b07d;border-radius:10px;min-height:44px;padding:0 14px;font-weight:700;cursor:pointer">Fechar</button>
        </div>
        <label style="display:block;margin:14px 0 6px;color:#a9a49a;font-size:13px;text-transform:uppercase;letter-spacing:.12em">Adega</label>
        <select id="leitor-adega" style="width:100%;min-height:48px;border-radius:10px;border:1.5px solid #33322f;background:#232326;color:#ece9e2;font-size:16px;padding:0 12px">
          <option ${adega === 'Adega Berne' ? 'selected' : ''}>Adega Berne</option>
          <option ${adega === 'Lacavi' ? 'selected' : ''}>Lacavi</option>
        </select>
        ${corpo}
        <div style="display:flex;gap:8px;margin-top:16px">
          <button id="leitor-copiar" style="flex:1;background:#e0a05e;color:#1c130a;border:0;border-radius:12px;min-height:52px;font-size:16px;font-weight:800;cursor:pointer">Copiar resumo</button>
          <button id="leitor-reler" style="flex:1;background:transparent;border:1.5px solid #cf8a4b;color:#e8b07d;border-radius:12px;min-height:52px;font-size:16px;font-weight:700;cursor:pointer">Reler</button>
        </div>
        <p id="leitor-aviso" style="min-height:20px;color:#e8b07d;margin:10px 0 0"></p>
      </div>`;
      painel.querySelector('#leitor-fechar').onclick = () => painel.remove();
      painel.querySelector('#leitor-reler').onclick = renderizar;
      painel.querySelector('#leitor-adega').onchange = (evento) => {
        try { localStorage.setItem('contagem-vinhos-leitor-adega', evento.target.value); } catch { /* sem persistência, segue */ }
      };
      painel.querySelector('#leitor-copiar').onclick = async () => {
        const aviso = painel.querySelector('#leitor-aviso');
        if (!resultado) { aviso.textContent = 'Nada para copiar: a leitura falhou.'; return; }
        const texto = resumoTexto(painel.querySelector('#leitor-adega').value, resultado);
        try {
          await navigator.clipboard.writeText(texto);
          aviso.textContent = 'Resumo copiado.';
        } catch {
          const area = document.createElement('textarea');
          area.value = texto;
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          area.remove();
          aviso.textContent = 'Resumo copiado.';
        }
      };
    };
    renderizar();
  }

  return { classificar, contarPedidos, resumoTexto, ehDevolucao, lerPedidosDaPagina, executar, KITS };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LeitorVinhos;
} else if (typeof document !== 'undefined') {
  LeitorVinhos.executar();
}
