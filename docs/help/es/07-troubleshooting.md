<!-- id: troubleshooting -->
# Solución de problemas

| Síntoma | Causa y solución |
| --- | --- |
| La pantalla **Agents** dice "workflow not installed" | Ejecuta `scripts/install-agents.mjs`. Los títulos deben empezar con `ACC · `. |
| Un workflow falla en una tarea del ACC con un error de permisos | Autoriza al actor del workflow para las acciones de la app y App State en la configuración de autorización de Workflows. |
| La tarea del SRE Agent falla con "Operator execute failed" o "Forbidden" | Al actor le faltan permisos de IA (`ai:operator:execute`, alcances de Davis CoPilot) o la IA generativa está deshabilitada. |
| El SRE Agent nunca se ejecuta | Solo los incidentes mayores lo llaman (P1/P2 o ≥ 500 usuarios). Baja el umbral en **Settings** o revisa la categoría del problema. |
| No aparecen aprobaciones | La acción está en L3 o L1 en la política, o el ACC está en pausa. Revisa **Settings**. |
| La pantalla **SLOs** está vacía | No existe ningún SLO, o el SLO Agent aún no se ejecutó. Usa **Run now** en la pantalla **Agents**. |
| Registros llamados `SIM-INC-…` | ITSM simulado: todavía no hay ninguna conexión configurada (v0.x). |
