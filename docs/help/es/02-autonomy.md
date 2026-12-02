<!-- id: autonomy -->
# Niveles de autonomía y el Action Gateway

| Nivel | Nombre | Qué hace el agente |
| --- | --- | --- |
| **L0** | Observe | Observa y registra. |
| **L1** | Recommend | Propone una acción; nada se ejecuta. |
| **L2** | Execute with approval | Pide al aprobador; ejecuta solo después de **Approve**. Las solicitudes vencen, y nada se ejecuta al vencer. |
| **L3** | Execute and inform | Ejecuta la acción y la informa en el diario. |

El nivel se define **por acción y por entorno** en **Settings → Autonomy policy**. Los valores por defecto de
producción mantienen los cambios de sistema (apagar un feature flag, rollback, reinicio, escalado, congelamiento de
despliegues, cambio en el ITSM) en **L2**.

El gateway también aplica cuatro reglas de seguridad:

1. **Pausa global** (**Settings**): toda acción se convierte en recomendación (L1).
2. **Confianza mínima** (80% por defecto): una acción L3 propuesta con confianza menor, ausente o mal formada necesita aprobación.
3. **Entorno según el incidente**: quien llama no puede elegir un entorno más permisivo; aprobar vuelve a comprobar la pausa y la política, y solo una de dos aprobaciones simultáneas se ejecuta.
4. **Catálogo cerrado**: una acción fuera del catálogo solo se registra como recomendación.

Los colores significan lo mismo en todas partes: **ámbar** indica que decide una persona (L2), **violeta** marca la
salida de agentes de Dynatrace Intelligence, **verde** indica ejecutado o cubierto.
