<!-- id: cost -->
# Custo e consumo

O ACC foi desenhado para que nada caro aconteça quando ninguém está olhando e nada aconteça duas vezes.

| Fator | Quando | Tamanho no tenant de trial |
| --- | --- | --- |
| Consulta das lentes do Mission Control (1 DQL, 24 h de problemas) | a cada 5 min, só enquanto a tela está aberta e visível | ~20,4 MB lidos por atualização |
| Tela de SLOs | quando um SLO é selecionado | 12 avaliações na API de SLO |
| Tela de Coverage | quando aberta | 1 consulta ao Smartscape (0 bytes no tenant de trial) |
| Leituras do App State | a cada 15 s enquanto o app está visível | sem DPS |
| Coverage Agent (2 DQL) | diariamente | ~3,9 MB |
| Status de problemas do Governance Agent (1 DQL) | a cada 5 min enquanto há incidentes reais abertos | ~3 MB |
| SLO Agent | a cada 30 min | avaliações na API de SLO |
| SRE Agent (`run-agent`) | uma vez por incidente **grave** | AI Units |
| `prompt-generative-ai` | 2 por incidente grave, 1 por execução de SLO/coverage/post-mortem, 1 por execução de governança que criou registros | AI Units |

Meça no seu ambiente: os Notebooks mostram os bytes lidos por consulta, e **Account Management → Cost & usage**
mostra o consumo de consultas no Grail e de IA. Reduza o custo fechando o Mission Control quando não estiver em uso,
estreitando o gatilho do Incident Commander ou espaçando os agendamentos.
