# Modelo de dados

O app lê um único objeto JSON (`globalThis.ERP_DB` ou o corpo da resposta da API). As tabelas grandes usam o formato colunar `{ "cols": [...], "rows": [[...], ...] }`.

| Tabela | Origem típica | Campos |
| --- | --- | --- |
| `meta` | — | `empresa`, `fonte`, `dataBase` (AAAA-MM-DD, o "hoje" do plano), `geradoEm`, `aviso` |
| `parametros` | configuração | `horasSabado`, `multHoraExtra`, `maxParalelo`, `esperaDias`, `janelaHistoricoDias`, `horizonteDias`, `monteCarlo` |
| `metas` | gestão | `otd`, `oee`, `refugoMax`, `utilizacaoMax` |
| `turnos` | RH | `id`, `nome`, `horasDia` (por dia da semana, 0 = domingo) |
| `centros` | ERP (centro de trabalho) | `id`, `nome`, `turnos[]`, `opsPorMaquina` |
| `maquinas` | ERP (ativos) | `id`, `centro`, `nome`, `status` |
| `funcionarios` | RH | `id`, `nome`, `funcao`, `centro`, `turno`, `habilidades[]` (centros), `salarioHora` |
| `ausencias` | RH | `funcionario`, `inicio`, `fim`, `tipo` |
| `manutencoes` | PCM | `maquina`, `inicio`, `fim`, `tipo` |
| `feriados` | calendário | `data`, `nome` |
| `clientes` | CRM | `id`, `nome`, `segmento`, `classe` (A, B ou C) |
| `produtos` | ERP | `codigo`, `descricao`, `preco` |
| `roteiros` | ERP (roteiro de fabricação) | `produto`, `seq`, `centro`, `processo`, `ritmo` (peças/h padrão), `setup` (h), `refugo` (padrão) |
| `pedidos` | ERP (vendas) | `pedido`, `cliente`, `produto`, `qtd`, `entrega`, `valor` |
| `ops` | ERP (produção) | `numero`, `pedido`, `produto`, `cliente`, `qtd`, `entrega`, `prioridade`, `status`, `progresso` (`{ seq: peças boas }`) |
| `oportunidades` | CRM | `id`, `cliente`, `produto`, `qtd`, `entrega`, `probabilidade`, `estagio`, `valor` |
| `apontamentos` | MES / apontamento | `data`, `maquina`, `centro`, `turno`, `operador`, `op`, `produto`, `seq`, `qtd` (inclui refugo), `refugo`, `hTotal`, `hParada`, `perf` |
| `paradas` | MES | `data`, `maquina`, `centro`, `motivo`, `tipo` (`setup`, `planejada`, `nao_planejada`), `horas` |
| `entregas` | ERP (expedição) | `op`, `cliente`, `produto`, `qtd`, `prometida`, `real`, `causa` |

## Regras

- Datas em ISO (`AAAA-MM-DD`).
- Cada produto deve ter um roteiro com no máximo uma etapa por centro.
- `apontamentos.hTotal` é o tempo disponível do turno na máquina; `hParada` é a parcela parada (inclui setup).
- Gere um banco de exemplo com `npm run dados` e use-o como molde.
