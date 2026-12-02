<!-- id: setup -->
# Configuración

1. **Despliega la app** (`npx dt-app deploy`) y otorga sus alcances.
2. **Instala los workflows de los agentes** con un platform token de administrador (`automation:workflows:read`,
   `automation:workflows:write`):
   `DT_ENVIRONMENT=https://YOUR-ENVIRONMENT.apps.dynatrace.com DT_PLATFORM_TOKEN=… node scripts/install-agents.mjs`.
   Las apps no pueden tener el alcance de escritura de workflows, por eso es un script y no un botón.
3. **Autoriza al actor de los workflows** en la app Workflows (Settings → Authorization) para las acciones de la app,
   Dynatrace Intelligence, SLOs y lecturas de Grail. Dynatrace Intelligence necesita la IA generativa habilitada y AI Units en tu contrato.
4. **Abre Settings** en el ACC y revisa la política de autonomía, los criterios de incidente mayor y el tiempo límite de las aprobaciones.
5. Opcional: **carga el escenario de demostración** (**Settings**) para explorar todas las pantallas; quítalo al terminar.

El Incident Commander ignora los duplicados de Davis y, en tenants de demostración que ejecutan el simulador del
Command Center, los problemas cuyo nombre empieza con `[SIM]`. Cambia el filtro del disparador en el workflow si
quieres otro alcance.
