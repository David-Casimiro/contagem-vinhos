# Contagem de Vinhos Argentinos 🍷

Site para fazer a contagem de garrafas de vinho do menu e exportar para Excel.

**Site:** https://david-casimiro.github.io/contagem-vinhos/

## Como usar

1. Abra o site no celular ou no computador.
2. Toque em **+** para cada garrafa contada (ou digite a quantidade).
3. Use a busca e os filtros (Tintos / Brancos / Rosés / Blend) para achar o vinho rápido.
4. O rodapé mostra o total de garrafas, quantos vinhos foram contados e o valor total.
5. Toque em **Exportar Excel** para baixar `contagem-vinhos-AAAA-MM-DD.xlsx` com: Vinho, Preço unitário, Quantidade e Subtotal, mais a linha de TOTAL.
6. **CSV** exporta o mesmo conteúdo em CSV (abre no Excel também).
7. **Zerar** apaga toda a contagem.

A contagem fica salva no aparelho (localStorage), mesmo se fechar a página.

## O que está no menu

43 vinhos do menu da foto, com os preços exatos. O vinho “Lá Flor Malbec” aparece duas vezes no menu com o mesmo preço (R$ 230) — foi listado uma só vez. “Mosquita Morta (cx c/ 3)” conta por caixa.

Também dá para adicionar um vinho que não está no menu, pelo formulário no fim da lista.

## Publicação

Site estático (só `index.html` + `manifest.webmanifest`). Publicado com GitHub Pages a partir da branch `main`.
