<!-- id: autonomy -->
# Níveis de autonomia e o Action Gateway

| Nível | Nome | O que o agente faz |
| --- | --- | --- |
| **L0** | Observe | Observa e registra. |
| **L1** | Recommend | Propõe uma ação; nada é executado. |
| **L2** | Execute with approval | Pede ao aprovador; executa só depois de **Approve**. Os pedidos expiram, e nada é executado na expiração. |
| **L3** | Execute and inform | Executa a ação e a informa no diário. |

O nível é definido **por ação e por ambiente** em **Settings → Autonomy policy**. Os padrões de produção mantêm as
mudanças de sistema (desligar feature flag, rollback, reinício, escala, congelamento de deploy, mudança no ITSM) em
**L2**.

O gateway também aplica quatro regras de segurança:

1. **Pausa global** (**Settings**): toda ação vira recomendação (L1).
2. **Confiança mínima** (padrão 80%): uma ação L3 proposta com confiança menor, ausente ou malformada precisa de aprovação.
3. **Ambiente vem do incidente**: quem chama não pode escolher um ambiente mais permissivo; aprovar verifica de novo a pausa e a política, e só uma de duas aprovações simultâneas é executada.
4. **Catálogo fechado**: uma ação fora do catálogo é apenas registrada como recomendação.

As cores têm o mesmo significado em todo lugar: **âmbar** quer dizer que uma pessoa decide (L2), **violeta** marca a
saída de agentes vinda do Dynatrace Intelligence, **verde** quer dizer executado ou coberto.
