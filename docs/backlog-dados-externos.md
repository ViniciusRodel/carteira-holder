# Backlog — funcionalidades que dependem de dados de terceiros sem acesso aberto

Separado do plano em andamento (`.claude/commands/evolucao-analitica.md`): estas funcionalidades
foram levantadas na avaliação de economista, mas **não há fonte aberta verificada** que o app
(navegador no GitHub Pages ou Tauri) consiga consultar. Só volte a elas quando a condição
de desbloqueio for atendida.

Verificação feita em 2026-12-02, com `curl` enviando `Origin: https://viniciusrodel.github.io`.

| # | Funcionalidade | Dado que falta | Por que está bloqueada | Desbloqueia quando |
|---|---|---|---|---|
| 1 | Volatilidade, Sharpe, correlação, drawdown, beta | Série histórica de preços por ativo | A brapi v2 não devolveu `historicalDataPrice`; tickers fora do teste (PETR4, MGLU3, VALE3, ITUB4) exigem token e o histórico longo parece ser de plano pago | Confirmar um plano/endpoint da brapi com histórico de ≥ 3 anos, ou outra API aberta com CORS |
| 2 | Marcação a mercado do Tesouro Direto | Preço/taxa diária dos títulos | O CSV do Tesouro Transparente responde com CORS só para `tesouro.fazenda.gov.br`: o navegador bloqueia | Proxy próprio (ex.: Supabase Edge Function) ou um comando no backend Rust do Tauri (só no desktop) |
| 3 | Importação automática de operações da B3 | Movimentações e posição na custódia | A API da Área do Investidor é restrita a instituições | Aceitar o arquivo exportado pelo usuário. O formato é .xlsx, sem documentação estável, e pede biblioteca de leitura (decisão de dependência) |
| 4 | Apuração mensal de IR, DARF, isenção de R$ 20 mil em ações | Histórico **completo** de operações (inclusive fora do app), day trade, custos e eventos corporativos | O histórico do app só tem o que foi registrado nele; sem o item 3 a apuração sai errada | Item 3 resolvido. A Fase 7 do plano (Bens e Direitos a custo) já cobre a parte possível |
| 5 | Setor e segmento automático (ações; FII de tijolo/papel/híbrido) | Classificação setorial | Sem fonte aberta verificada; módulos de perfil da brapi exigem token/plano | Confirmar endpoint aberto. Alternativa sem terceiros: campo digitado pelo usuário (decidir se vale o trabalho de preencher ~55 ativos) |
| 6 | Preço-teto Bazin automático (Fase 6 do plano) | Dividendos de ≥ 3 anos por ativo | **Condicional:** o endpoint de dividendos da brapi falhou em teste anterior (ver CLAUDE.md). Em 2026-12-02 as fases 1–5 e 7 foram feitas; esta ficou aqui porque não foi possível testar com o token do usuário | Testar com o token do usuário. Se responder com histórico suficiente, volta para o plano |
| 7 | Eventos corporativos (desdobramento, grupamento, bonificação) ajustando quantidade e preço médio | Calendário de eventos | Sem fonte aberta verificada | Fonte aberta encontrada. Até lá, o usuário ajusta a quantidade à mão |
| 8 | Fundamentos (P/L, P/VP, ROE, dívida) para avaliar ativos | Balanços e indicadores | Fontes conhecidas são pagas ou exigem token/plano | Plano pago aprovado pelo usuário |

## Regras
- Antes de tirar um item daqui, repita a verificação: resposta 200 + `Access-Control-Allow-Origin`
  aceitando a origem do app + dados no formato esperado, **sem** token pago.
- Proxy próprio resolve o CORS, mas acrescenta infraestrutura e custo. É uma decisão do usuário, não um detalhe técnico.
