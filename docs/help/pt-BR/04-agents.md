<!-- id: agents -->
<!-- diagrams: ic.svg|Incident Commander Agent · BPMN; slo.svg|SLO Agent · BPMN; gov-inc.svg|Governance Agent (incidente e problema) · BPMN; gov-chg.svg|Governance Agent (mudança) · BPMN; pm.svg|Post-mortem Agent · BPMN; cov.svg|Coverage Agent · BPMN; inv.svg|Investigação multiagente · BPMN; rem.svg|Remediação pelo Action Gateway · BPMN; e2e.svg|Incidente grave de ponta a ponta; legend.svg|Legenda -->
# Os agentes

| Agente (workflow) | Gatilho | Dynatrace Intelligence | Teto |
| --- | --- | --- | --- |
| **ACC · Incident Commander Agent** | Problema do Davis aberto (duplicados excluídos) | `run-agent` SRE Agent para incidentes graves, `prompt-generative-ai` para escolher a remediação e escrever a atualização para as partes interessadas | L3 |
| SRE Agent (Dynatrace) | Chamado pelo Incident Commander | `run-agent` com `dt-system-incident-agent` | L1 |
| **ACC · SLO Agent** | A cada 30 minutos | `prompt-generative-ai` explica os SLOs em risco | L2 (congelamento precisa do responsável) |
| **ACC · Governance Agent** | A cada 5 minutos | `prompt-generative-ai` escreve as notas de trabalho no ITSM | L3 |
| **ACC · Post-mortem Agent** | A cada hora, para incidentes resolvidos | `prompt-generative-ai` redige a narrativa | L1 |
| **ACC · Coverage Agent** | Diariamente | `prompt-generative-ai` prioriza as lacunas | L1 |

O Remediation Agent é uma etapa do Incident Commander: o Dynatrace Intelligence traduz o veredito do SRE Agent em
uma ação do catálogo, e o Action Gateway aplica a política.

**Como um incidente flui.** Um problema do Davis dispara o Incident Commander, que abre o incidente no ACC e decide
severidade e lente. Para um incidente grave (P1/P2, ou ≥ 500 usuários afetados) ele espera a análise de causa raiz do
Davis e chama o SRE Agent. O veredito e as recomendações chegam à sala de guerra dos agentes; a remediação passa pelo
gateway (em produção, normalmente um pedido de aprovação); o Governance Agent registra o incidente no ITSM; quando o
problema é resolvido, o Post-mortem Agent redige a revisão e lista as ações corretivas no rascunho (transformá-las em tarefas de problema no ITSM está planejado).

Os diagramas abaixo vêm do blueprint de design. Raias: Dynatrace Intelligence, o agente do ACC, a pessoa, ITSM,
DevOps e ferramentas de colaboração. As tarefas em âmbar são pontos de aprovação.

## Desenho de processo (BPMN 2.0)

Os diagramas abaixo são o **desenho-alvo** de cada agente e ficam em inglês, como a interface do app. Os sistemas que
eles citam (ServiceNow, Teams, DevCycle, Bluebox, pipelines de CI/CD, Settings API) são pontos de integração. Na 0.x a
política, as aprovações, o diário e a auditoria são reais, o executor é simulado, e os números de ITSM e os horários
da linha do tempo de ponta a ponta são ilustrativos. As raias marcadas *Dynatrace Intelligence* são etapas executadas
pela IA do próprio Dynatrace; as tarefas amarelas **APPROVAL · L2** são onde uma pessoa decide.
