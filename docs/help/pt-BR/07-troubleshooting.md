<!-- id: troubleshooting -->
# Solução de problemas

| Sintoma | Causa e correção |
| --- | --- |
| A tela **Agents** diz "workflow not installed" | Rode `scripts/install-agents.mjs`. Os títulos devem começar com `ACC · `. |
| Um workflow falha em uma tarefa do ACC com erro de permissão | Autorize o ator do workflow para as ações do app e o App State nas configurações de autorização do Workflows. |
| A tarefa do SRE Agent falha com "Operator execute failed" ou "Forbidden" | O ator não tem permissões de IA (`ai:operator:execute`, escopos do Davis CoPilot) ou a IA generativa está desabilitada. |
| O SRE Agent nunca roda | Só incidentes graves o chamam (P1/P2 ou ≥ 500 usuários). Baixe o limite em **Settings** ou verifique a categoria do problema. |
| As aprovações não aparecem | A ação está em L3 ou L1 na política, ou o ACC está pausado. Verifique **Settings**. |
| A tela **SLOs** está vazia | Não existe nenhum SLO, ou o SLO Agent ainda não rodou. Use **Run now** na tela **Agents**. |
| Registros chamados `SIM-INC-…` | ITSM simulado: nenhuma conexão configurada ainda (v0.x). |
