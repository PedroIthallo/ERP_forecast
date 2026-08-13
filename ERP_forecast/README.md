# OPForecast — PCP & BI

Aplicação web para análise de apontamentos de produção, prevenção de gargalos e previsão de risco por Ordem de Produção (OP).

## Publicar no GitHub Pages

1. Crie um repositório vazio no GitHub.
2. Envie o conteúdo desta pasta para o repositório.
3. No GitHub, abra **Settings → Pages** e selecione **GitHub Actions** como fonte de publicação.
4. Após o primeiro `push` na branch `main`, o GitHub fornecerá a URL pública do OPForecast.

O workflow em `.github/workflows/deploy-pages.yml` publica automaticamente o site no GitHub Pages. No pacote ZIP para GitHub, os arquivos `index.html` e `erp-pcp-bi.html` ficam na raiz do repositório.

## Uso

Abra o sistema, importe a planilha de produção e cadastre as OPs na aba **Previsão de OPs**. Os arquivos enviados são processados localmente no navegador e não são enviados a nenhum servidor pelo OPForecast.

## Estrutura

```text
outputs/                 Aplicação publicada no GitHub Pages
data/                    Espaço local para planilhas de teste (ignorado pelo Git)
docs/                    Notas de uso e evolução
.github/workflows/       Automação de publicação
```

> Não envie planilhas reais da empresa ao repositório. Elas podem conter dados operacionais confidenciais.
