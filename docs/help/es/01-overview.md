<!-- id: overview -->
# Qué hace el Autonomous Command Center

El Autonomous Command Center (ACC) es un NOC autónomo dentro de Dynatrace. **Los agentes conducen los incidentes; las
personas observan, aprueban lo que solo una persona debe aprobar y se unen a la sala de guerra humana cuando hace falta.**

- **Los agentes son workflows de Dynatrace.** Cada uno tiene al menos un paso de Dynatrace Intelligence (`run-agent`,
  `prompt-generative-ai`). Los ves, y puedes modificarlos, en la app Workflows con el prefijo de título `ACC ·`.
- **El SRE Agent es el propio de Dynatrace.** El ACC lo llama (`dt-system-incident-agent`) en cada incidente mayor y
  guarda su veredicto en la sala de guerra de los agentes. El ACC nunca lo reimplementa.
- **Una sola salida para los efectos: el Action Gateway.** Toda acción que un agente quiere ejecutar se escribe primero
  en el diario y luego se registra (L0/L1), se envía a aprobación (L2) o se ejecuta e informa (L3), según la política
  de autonomía en **Settings**.
- **El ACC no es un ITSM.** Los incidentes, problemas y cambios se registran en tu ServiceNow o Jira; el ACC guarda las
  referencias y muestra si están sincronizados.

Tres lentes comparten una sola pantalla: **NOC** (disponibilidad y rendimiento), **SOC** (señales de seguridad) y
**BOC** (impacto en el negocio: pedidos, checkout, ingresos).

> **Esta es la versión 0.x.** El Action Gateway usa un **ejecutor simulado**: la política, las aprobaciones, el diario y
> la auditoría son reales; el efecto final en el sistema de destino no lo es. Los números de ITSM son provisionales
> hasta que exista una conexión.
