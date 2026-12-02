# OPForecast — planejamento de produção

Aplicação web de PCP que responde a uma pergunta: **com as máquinas e a equipe de hoje, a fábrica entrega cada ordem no dia prometido?**

Ela lê um instantâneo do ERP/CRM (carteira de pedidos, roteiros, máquinas, equipe, calendário e histórico de apontamentos), calcula a capacidade real e simula o plano.

> Os dados que acompanham o projeto são **fictícios** (`data/erp-db.js`). Não envie dados reais da empresa para um repositório público.

## O que ela mostra

| Aba | Para que serve |
| --- | --- |
| Visão geral | Veredito (quantas ordens saem no prazo), indicadores contra a meta, capacidade por centro e semana, eventos que mexem na capacidade |
| Carga e prazos | Carga diária por centro contra a capacidade e cronograma de todas as ordens |
| Ordens | Lista filtrável; cada ordem abre uma gaveta com etapas, gargalo, distribuição da data de término e o que resolve |
| Cenários | Sábados, hora extra, operadores a mais, ganho de eficiência e redução de refugo, com comparação imediata e busca do reforço mínimo |
| Demanda | Prometer data para um pedido novo, oportunidades do CRM e pedidos de venda |
| Histórico e qualidade | OEE por centro e máquina, refugo, paradas, ritmo real × padrão do ERP e pontualidade passada |
| Dados | Fonte, contagem das tabelas, API opcional e importação de planilhas |

## Como o cálculo funciona

1. **Capacidade** por centro e dia: máquinas ativas (menos manutenção) limitadas pelos operadores presentes (menos férias e atestados; polivalentes cobrem faltas) × horas do turno × disponibilidade real do histórico.
2. **Carga** por ordem: peças restantes ÷ (1 − refugo real) ÷ ritmo líquido real, mais o setup. O tempo-padrão do ERP só é usado quando há menos de 3 apontamentos.
3. **Sequenciamento** de capacidade finita pela regra escolhida (entrega mais próxima, cliente mais importante ou menor folga).
4. **Risco**: 200 simulações variando a produtividade semanal de cada centro conforme o histórico. A chance de cada ordem é a fração que termina até a entrega.

Detalhes em [docs/METODO-DE-CALCULO.md](docs/METODO-DE-CALCULO.md). As tabelas esperadas estão em [docs/MODELO-DE-DADOS.md](docs/MODELO-DE-DADOS.md).

## Rodar localmente

```bash
npm start        # http://localhost:8080
npm test         # testes do motor de cálculo
npm run dados    # regenera data/erp-db.js (dados fictícios)
```

Não precisa de build: são arquivos estáticos. Abrir `index.html` direto no navegador também funciona.

## Conectar a um ERP de verdade

Na aba **Dados**, informe a URL de uma API que devolva o mesmo JSON do banco de demonstração. A API precisa liberar CORS para o site. Sem URL, o app usa `data/erp-db.js`.

## Publicar no GitHub Pages

1. Em **Settings → Pages**, selecione **GitHub Actions** como fonte.
2. Faça push na branch `main`. O workflow `.github/workflows/deploy-pages.yml` roda os testes e publica o site.

## Estrutura

```text
index.html               Aplicação
css/app.css              Visual (quadro de PCP, andon verde/âmbar/vermelho)
js/util.js               Datas, formatação, estatística
js/db.js                 Acesso ao ERP/CRM (demo ou API)
js/history.js            Análise do histórico: ritmo, refugo, OEE, variabilidade
js/engine.js             Capacidade, sequenciamento, Monte Carlo, sugestões
js/charts.js             Gráficos em SVG
js/views.js              Telas
js/app.js                Estado e eventos
js/import.js             Importação opcional de planilhas
data/erp-db.js           Banco fictício (gerado)
tools/gerar-dados.mjs    Gerador do banco fictício
tests/                   Testes do motor
docs/                    Modelo de dados e método de cálculo
```
