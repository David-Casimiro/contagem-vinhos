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

## Leitor de tela (pedidos do Mercado Livre)

Como a exportação de Excel do Mercado Livre é muito demorada, o **leitor de tela** conta as garrafas direto na página de Vendas já aberta e logada: um favorito/bookmarklet “Contar vinhos” lê os cards de pedido (título, SKU, quantidade), explode os kits cadastrados, conta TODOS os pedidos da página atual aberta (a página/grupo aberto já é o filtro; sem filtrar por etapa ou status) e ignora produtos que não são vinho, e mostra a quantidade de cada garrafa por adega (Chrome = Adega Berne, Brave = Lacavi), com botão para copiar o resumo. Leitura 100% local no navegador: sem login novo, sem API, sem enviar dados para fora e sem alterar pedidos. Título não reconhecido aparece à parte para conferir na mão.

- **Instalar/usar:** https://david-casimiro.github.io/contagem-vinhos/leitor.html — arrastar o botão para a barra de favoritos uma vez em cada navegador; depois clicar no favorito na página de Vendas quantas vezes quiser. Quem instalou uma versão anterior precisa apagar o favorito antigo e arrastar o novo (a primeira só funcionava no primeiro clique, por redeclaração de `const` no escopo global; o bookmarklet agora vai encapsulado num IIFE).
- **Acumulador (mais de 50 pedidos):** o Mercado Livre mostra até 50 pedidos por página. No painel, “Somar esta página ao total” acumula por adega no navegador (Berne no Chrome, Lacavi no Brave), com deduplicação pelo número do pedido — somar a mesma página de novo não duplica. Fluxo: somar a página, ir à próxima, clicar no favorito, somar de novo. “Zerar total acumulado” (com confirmação) começa uma contagem nova. Não reconhecidos nunca entram no acumulado.
- **Aba Totais:** https://david-casimiro.github.io/contagem-vinhos/totais.html — o botão “Enviar para o site” do painel abre a aba levando só adega, quantidades por garrafa, nº de pedidos e data/hora (nenhum dado de comprador/pedido/conta); a página salva e mostra Berne, Lacavi e o total das duas. Como o site é estático e cada navegador guarda o seu total, o Chrome recebe direto a Berne e o Brave, a Lacavi; para juntar as duas num navegador só, cola-se na aba Totais o resumo copiado da outra adega. Sincronização automática: ao contar, o leitor envia adega, data/hora, nº de pedidos e garrafas por rótulo para o ponto central (Cloudflare Worker + KV na conta do David, `sync-worker/`, rota `vinhos.ocalculista.com`, plano gratuito); a aba Totais busca Berne + Lacavi sozinha e junta com o local mais recente. Colar resumo continua como reserva offline. Publicar o Worker uma vez: `cd sync-worker && npx wrangler login && npx wrangler kv namespace create TOTAIS` (colar o id no `wrangler.toml`) `&& npx wrangler deploy`.
- **Fonte única:** `leitor.js`; `node gerar-leitor.cjs` gera `leitor.html` com o bookmarklet embutido (mesma lógica, sem duplicação). A aba Totais usa `totais.html` + `totais.js`.
- **Testes:** `node test-leitor.cjs` (fixtures dos títulos reais: Berne amanhã = 19 garrafas, Lacavi amanhã = 10, todos os pedidos da página contam, quantidade multiplicando, bookmarklet executado duas vezes seguidas na mesma página sem erro, acumulador somando páginas sem duplicar e zerando, aba Totais combinando hash + resumo colado = 29).

## Como usar

1. Abra o site no celular ou no computador.
2. Conte com **+** ou digite as quantidades.
3. Toque em **Exportar Excel** (ou **CSV**) no rodapé.

## Stack

HTML · CSS · JavaScript (arquivo único, sem framework) · localStorage · GitHub Pages

Arquivos: `index.html` (o app inteiro), `leitor.html` + `leitor.js` + `gerar-leitor.cjs` (leitor de tela), `totais.html` + `totais.js` (aba Totais por adega), `manifest.webmanifest`, `icon.svg` e `icon-maskable.svg`.

## O que aprendi

- Ferramenta de operação tem que sobreviver ao uso real: salvar a cada toque, confirmar antes de zerar e nunca falhar em silêncio (armazenamento cheio e Excel offline viram aviso na tela, com a contagem preservada).
- Exportar no formato que a pessoa já usa (Excel/CSV) vale mais que qualquer tela bonita de relatório.

## Limitações honestas

- A lista é a atual da adega (11 vinhos); mudar vinhos ou valores pede editar a lista no código.
- Os dados ficam só no aparelho (localStorage): trocar de celular não leva a contagem junto.

## Correções de 25/12/2026 + relatório da Bruna

- Múltiplo genérico (`Cx N`, `caixa com N`, `N und/unidades/garrafas`) para qualquer vinho.
- KIT 04/05 só com quantidade confirmada no título; ambíguo vai para revisão, sem chute.
- SKU conhecido é chave primária (`angelica4`, `dvcai`, `kitt4`); SKU fora da tabela usa o título e avisa.
- **Regra de contagem (simplificada por David em 25/12/2026, leitor simples 25/12):** verificar todos os pedidos da página atual aberta, contar quantas garrafas de vinho tem e dividir por rótulo. Sem filtrar por etapa, status, devolução ou cancelado — a página/grupo que ele abriu já é o filtro dele.
- Data no acumulador, no resumo e nos Totais, com aviso de total de outro dia ou datas misturadas.
- Adega detectada pelo nome da conta na página; divergência avisa e pede confirmação ao somar.
- Aba Totais gera o relatório no formato da Bruna (Lacave/Berni/Total De Vendas automáticos, data automática, pronto para copiar no WhatsApp) e o bloco **Garrafas Para Compra editável manualmente** pelo estoque — nunca calculado das vendas.
- Ao atualizar, apague o favorito antigo e arraste o botão novo de `leitor.html` uma vez em cada navegador.
