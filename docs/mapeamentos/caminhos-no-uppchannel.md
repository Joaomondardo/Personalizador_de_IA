# Caminhos no Uppchannel para a tela Integração (E7.3)

22/12/2026. Conferido na conta de demonstração do Uppchannel, só olhando os menus, e na documentação pública da plataforma Helena, que o Uppchannel usa.

| O que o cliente precisa | Caminho | Situação |
|---|---|---|
| Chave de acesso (token) | **Ajustes > Integrações > Integração via API > Configurar > Novo** | Conferido na tela |
| Endereço de ligação (webhook) | **Apps > Chatbot**, no chatbot que atende o canal, passo **Webhook** | Menu conferido na tela. O nome do passo vem da documentação (https://helena.readme.io/reference/webhook-chatbot): o editor não foi aberto, para não mexer num chatbot em uso |

- **Atenção:** em Ajustes > Integrações também existe o cartão **Webhooks**. Ele envia eventos em outro formato e **não** é o lugar do endereço do agente: o painel recebe o formato do passo do chatbot (`mapeamento-uppchannel.ts`, evento confirmado em 13/12/2026).
- **Quem pode:** a documentação de chatbot pede permissão de administrador. Para a chave de acesso, não achei a permissão escrita.
- **Não confundir** com "Tokens de Parceiro" (Personalizar > Integração): é outra credencial, com permissão sobre várias contas. O cliente não deve usá-la aqui.
- **Chave sem uso:** a tela do Uppchannel marca "Chave sem uso há mais de 5 dias". Um projeto de terceiros diz que ela é apagada após 15 dias; não achei isso em fonte oficial, então não vai para a tela.
