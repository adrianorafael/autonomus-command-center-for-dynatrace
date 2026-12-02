<!-- id: setup -->
# Configuração

1. **Faça o deploy do app** (`npx dt-app deploy`) e conceda os escopos dele.
2. **Instale os workflows dos agentes** com um platform token de administrador (`automation:workflows:read`,
   `automation:workflows:write`):
   `DT_ENVIRONMENT=https://YOUR-ENVIRONMENT.apps.dynatrace.com DT_PLATFORM_TOKEN=… node scripts/install-agents.mjs`.
   Apps não podem ter o escopo de escrita de workflows, por isso é um script, não um botão.
3. **Autorize o ator dos workflows** no app Workflows (Settings → Authorization) para as ações do app, Dynatrace
   Intelligence, SLOs e leituras do Grail. O Dynatrace Intelligence precisa da IA generativa habilitada e de AI Units no seu contrato.
4. **Abra Settings** no ACC e revise a política de autonomia, os critérios de incidente grave e o tempo limite das aprovações.
5. Opcional: **carregue o cenário de demonstração** (**Settings**) para explorar todas as telas; remova-o ao terminar.

O Incident Commander ignora duplicados do Davis e, em tenants de demonstração que rodam o simulador do Command Center,
problemas cujo nome começa com `[SIM]`. Altere o filtro do gatilho no workflow se quiser um escopo diferente.
