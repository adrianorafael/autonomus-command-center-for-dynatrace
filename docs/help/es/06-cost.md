<!-- id: cost -->
# Costo y consumo

El ACC está diseñado para que no ocurra nada costoso cuando nadie mira y nada ocurra dos veces.

| Factor | Cuándo | Tamaño en el tenant de prueba |
| --- | --- | --- |
| Consulta de lentes de Mission Control (1 DQL, 24 h de problemas) | cada 5 min, solo mientras la pantalla está abierta y visible | ~20,4 MB leídos por actualización |
| Pantalla de SLOs | cuando se selecciona un SLO | 12 evaluaciones en la API de SLO |
| Pantalla de Coverage | al abrirla | 1 consulta a Smartscape (0 bytes en el tenant de prueba) |
| Lecturas de App State | cada 15 s mientras la app está visible | sin DPS |
| Coverage Agent (2 DQL) | diariamente | ~3,9 MB |
| Estado de problemas del Governance Agent (1 DQL) | cada 5 min mientras hay incidentes reales abiertos | ~3 MB |
| SLO Agent | cada 30 min | evaluaciones en la API de SLO |
| SRE Agent (`run-agent`) | una vez por incidente **mayor** | AI Units |
| `prompt-generative-ai` | 2 por incidente mayor, 1 por ejecución de SLO/coverage/post-mortem, 1 por ejecución de gobernanza que creó registros | AI Units |

Mide en tu entorno: los Notebooks muestran los bytes leídos por consulta, y **Account Management → Cost & usage**
muestra el consumo de consultas en Grail y de IA. Reduce el costo cerrando Mission Control cuando no lo uses,
acotando el disparador del Incident Commander o espaciando las programaciones.
