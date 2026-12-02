<!-- id: agents -->
<!-- diagrams: ic.svg|Incident Commander Agent · BPMN; slo.svg|SLO Agent · BPMN; gov-inc.svg|Governance Agent (incidente y problema) · BPMN; gov-chg.svg|Governance Agent (cambio) · BPMN; pm.svg|Post-mortem Agent · BPMN; cov.svg|Coverage Agent · BPMN; inv.svg|Investigación multiagente · BPMN; rem.svg|Remediación a través del Action Gateway · BPMN; e2e.svg|Incidente mayor de punta a punta; legend.svg|Leyenda -->
# Los agentes

| Agente (workflow) | Disparador | Dynatrace Intelligence | Techo |
| --- | --- | --- | --- |
| **ACC · Incident Commander Agent** | Problema de Davis abierto (duplicados excluidos) | `run-agent` SRE Agent para incidentes mayores, `prompt-generative-ai` para elegir la remediación y escribir la actualización para los interesados | L3 |
| SRE Agent (Dynatrace) | Llamado por el Incident Commander | `run-agent` con `dt-system-incident-agent` | L1 |
| **ACC · SLO Agent** | Cada 30 minutos | `prompt-generative-ai` explica los SLO en riesgo | L2 (el congelamiento necesita al responsable) |
| **ACC · Governance Agent** | Cada 5 minutos | `prompt-generative-ai` escribe las notas de trabajo en el ITSM | L3 |
| **ACC · Post-mortem Agent** | Cada hora, para incidentes resueltos | `prompt-generative-ai` redacta la narrativa | L1 |
| **ACC · Coverage Agent** | Diariamente | `prompt-generative-ai` prioriza las brechas | L1 |

El Remediation Agent es un paso del Incident Commander: Dynatrace Intelligence traduce el veredicto del SRE Agent en
una acción del catálogo, y el Action Gateway aplica la política.

**Cómo fluye un incidente.** Un problema de Davis dispara el Incident Commander, que abre el incidente en el ACC y
decide la severidad y la lente. Para un incidente mayor (P1/P2, o ≥ 500 usuarios afectados) espera el análisis de
causa raíz de Davis y llama al SRE Agent. El veredicto y las recomendaciones llegan a la sala de guerra de los agentes;
la remediación pasa por el gateway (en producción, normalmente una solicitud de aprobación); el Governance Agent
registra el incidente en el ITSM; cuando el problema se resuelve, el Post-mortem Agent redacta la revisión y enumera las acciones correctivas en el borrador (convertirlas en tareas de problema del ITSM está planificado).

Los diagramas de abajo vienen del blueprint de diseño. Carriles: Dynatrace Intelligence, el agente del ACC, la
persona, ITSM, DevOps y herramientas de colaboración. Las tareas en ámbar son puntos de aprobación.

## Diseño de procesos (BPMN 2.0)

Los diagramas de abajo son el **diseño objetivo** de cada agente y están en inglés, como la interfaz de la app. Los
sistemas que mencionan (ServiceNow, Teams, DevCycle, Bluebox, pipelines de CI/CD, Settings API) son puntos de
integración. En la 0.x la política, las aprobaciones, el diario y la auditoría son reales, el ejecutor es simulado, y
los números de ITSM y los horarios de la línea de tiempo de punta a punta son ilustrativos. Los carriles marcados
*Dynatrace Intelligence* son pasos ejecutados por la IA propia de Dynatrace; las tareas amarillas **APPROVAL · L2**
son donde decide una persona.
