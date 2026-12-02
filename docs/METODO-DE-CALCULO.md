# Método de cálculo

## 1. Histórico → parâmetros reais

Para as últimas `janelaHistoricoDias` (84 por padrão) de apontamentos:

- **Ritmo líquido** (peças por hora trabalhada) por produto × centro: `Σ peças ÷ Σ (horas totais − horas paradas)`.
- **Refugo** por produto × centro: `Σ refugo ÷ Σ peças`.
- **Disponibilidade para capacidade**: `1 − paradas não-setup ÷ horas totais`. O setup fica de fora porque cada operação o soma à própria carga.
- **OEE** exibido: `disponibilidade × performance × qualidade`, com a disponibilidade incluindo todas as paradas.
- **Variabilidade**: coeficiente de variação semanal da produtividade (`Σ horas trabalhadas × performance ÷ Σ horas totais`) de cada centro nas últimas 12 semanas, limitado entre 4% e 20%.

## 2. Capacidade por centro e dia

1. Horas do turno no dia da semana (zero em feriados; sábado só se o cenário ligar; hora extra soma ao turno).
2. Máquinas ativas = máquinas do centro, menos as em manutenção planejada.
3. Operadores presentes por turno = funcionários do centro, menos férias e atestados, mais "operadores a mais" do cenário.
4. Se faltar gente, polivalentes excedentes de outros centros (campo `habilidades`) cobrem a falta.
5. Máquinas operando = `mín(máquinas ativas, ⌊operadores ÷ operadores por máquina⌋)`.
6. Horas produtivas = máquinas operando × horas do turno × disponibilidade × (1 + ganho de eficiência).

## 3. Carga por ordem

Para cada etapa do roteiro: `horas = setup + peças restantes ÷ (1 − refugo) ÷ ritmo líquido`. O setup não conta se a etapa já começou. As peças restantes descontam o `progresso` informado pelo ERP.

## 4. Sequenciamento

As ordens são ordenadas pela regra (prazo, prioridade do cliente ou folga). Cada etapa consome a capacidade do centro a partir do dia em que a etapa anterior terminou (mais `esperaDias`), com no máximo `maxParalelo` máquinas por ordem por dia. É um sequenciamento determinístico de capacidade finita.

## 5. Risco

O plano é repetido `monteCarlo` vezes (200). Em cada repetição, a capacidade de cada centro em cada semana é multiplicada por `1 + cv × N(0,1)` (limitado a 0,55–1,30). A chance de uma ordem é a fração das repetições em que ela termina até a data de entrega:

- No prazo: 85% ou mais.
- Em risco: de 50% a 85%.
- Atrasa: menos de 50%.

A repetição usa sementes fixas, então os números não mudam a cada abertura.

## 6. Sugestão de reforço

Busca gulosa: a cada passo testa, em cada centro, sábado, +1 h/dia ou +1 operador, e fica com o que mais reduz atrasos e horas faltantes por raiz do custo. Para quando nenhuma ordem atrasa, nada melhora ou depois de 12 passos. Ordens com entrega já vencida não entram na meta.

## 7. Custo de hora extra

`máquinas operando × operadores por máquina × horas extras × salário médio do centro × multiplicador (1,5)`, somado só até o dia em que a última ordem termina.

## Limitações

- O sequenciamento trata o centro como um conjunto de máquinas equivalentes, sem sequência por máquina nem setup dependente da ordem anterior.
- Não modela falta de material nem estoque intermediário.
- Os dados de demonstração são sintéticos; calibre disponibilidade, ritmo e refugo com o seu histórico antes de decidir com base nos números.
