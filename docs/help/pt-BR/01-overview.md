<!-- id: overview -->
# O que o Autonomous Command Center faz

O Autonomous Command Center (ACC) é um NOC autônomo dentro do Dynatrace. **Os agentes conduzem os incidentes; as
pessoas acompanham, aprovam o que só uma pessoa deve aprovar e entram na sala de guerra humana quando é preciso.**

- **Os agentes são workflows do Dynatrace.** Cada um tem pelo menos uma etapa de Dynatrace Intelligence (`run-agent`,
  `prompt-generative-ai`). Você os vê, e pode alterá-los, no app Workflows com o prefixo de título `ACC ·`.
- **O SRE Agent é o do próprio Dynatrace.** O ACC o chama (`dt-system-incident-agent`) em todo incidente grave e guarda
  o veredito na sala de guerra dos agentes. O ACC nunca o reimplementa.
- **Uma única saída para efeitos colaterais: o Action Gateway.** Toda ação que um agente quer executar é escrita
  primeiro no diário e depois registrada (L0/L1), enviada para aprovação (L2) ou executada e informada (L3), conforme a
  política de autonomia em **Settings**.
- **O ACC não é um ITSM.** Incidentes, problemas e mudanças são registrados no seu ServiceNow ou Jira; o ACC guarda as
  referências e mostra se estão sincronizados.

Três lentes dividem uma só tela: **NOC** (disponibilidade e desempenho), **SOC** (sinais de segurança) e **BOC**
(impacto no negócio: pedidos, checkout, receita).

> **Esta é a versão 0.x.** O Action Gateway usa um **executor simulado**: política, aprovações, diário e auditoria são
> reais; o efeito final no sistema de destino não é. Os números de ITSM são provisórios até existir uma conexão.
