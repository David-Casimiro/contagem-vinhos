# Contagem de Vinhos Argentinos

<p align="center"><img src="icon.svg" alt="Logo da Contagem de Vinhos: garrafa angular em cobre sobre grafite, com marcas de contagem no corpo" width="160"></p>

Contagem de garrafas de vinho pelo celular, com exportação para planilha. Sem cadastro, sem servidor: abre e conta.

**Site:** https://david-casimiro.github.io/contagem-vinhos/

## O problema

Contar garrafa por garrafa de uma lista longa de vinhos, no meio da operação, sem perder a conta ao fechar a página — e depois passar isso para uma planilha sem digitar tudo de novo.

## A solução

Site estático mobile-first com os 11 vinhos atuais da adega e seus valores já carregados (atualizado em 17/12/2026):

- Toque em **+** para cada garrafa contada (ou digite a quantidade).
- **Busca e filtros** (Tintos / Brancos) para achar o vinho rápido. Cada vinho mostra o valor unitário e, ao contar, o subtotal.
- Rodapé com o total de garrafas, quantos vinhos foram contados e o **valor total**.
- **Exportar Excel** baixa a planilha com vinho, quantidade, valor e subtotal (com linha de TOTAL); **CSV** exporta o mesmo conteúdo. Se a biblioteca de Excel estiver indisponível offline, cai para CSV e avisa.
- Dá para **adicionar um vinho que não está no menu** pelo formulário no fim da lista.
- A contagem fica **salva no aparelho** (localStorage), mesmo fechando a página; **Zerar** apaga tudo (com confirmação).
- **Visual:** padrão da Casium (grafite + cobre, sem azul) com o padrão de componentes dos espaços — cartões de raio 14, chips, etiquetas mono, tema claro/escuro seguindo o sistema, safe areas e alvos de toque de 48px. Logo própria (garrafa angular com marcas de contagem e o nó da Casium) em `icon.svg` (+ `icon-maskable.svg`); ícone, favicon, header e manifest usam a mesma logo.

## Como usar

1. Abra o site no celular ou no computador.
2. Conte com **+** ou digite as quantidades.
3. Toque em **Exportar Excel** (ou **CSV**) no rodapé.

## Stack

HTML · CSS · JavaScript (arquivo único, sem framework) · localStorage · GitHub Pages

Arquivos: `index.html` (o app inteiro), `manifest.webmanifest`, `icon.svg` e `icon-maskable.svg`.

## O que aprendi

- Ferramenta de operação tem que sobreviver ao uso real: salvar a cada toque, confirmar antes de zerar e nunca falhar em silêncio (armazenamento cheio e Excel offline viram aviso na tela, com a contagem preservada).
- Exportar no formato que a pessoa já usa (Excel/CSV) vale mais que qualquer tela bonita de relatório.

## Limitações honestas

- A lista é a atual da adega (11 vinhos); mudar vinhos ou valores pede editar a lista no código.
- Os dados ficam só no aparelho (localStorage): trocar de celular não leva a contagem junto.
