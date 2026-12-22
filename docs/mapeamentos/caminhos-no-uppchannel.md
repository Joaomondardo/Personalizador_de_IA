# Caminhos no Uppchannel para a tela Integração (E7.3)

22/12/2026. O João pediu a pesquisa. O Uppchannel usa a plataforma Helena (`api.wts.chat`), então a fonte é a documentação pública dela. **Falta conferir na tela da conta do Uppchannel**, porque a marca pode ter mudado algum nome de menu.

| O que o cliente precisa | Caminho | Situação |
|---|---|---|
| Chave de acesso (token) | **Ajustes > Integrações > Integração via API** | Confirmado em duas páginas oficiais: https://helena.readme.io/reference/getting-started-with-your-api e https://www.helenacrm.com/ |
| Endereço de ligação (webhook) | No **Chatbot** que atende o canal, no passo **Webhook** | O passo existe (https://helena.readme.io/reference/webhook-chatbot) e é o formato que o painel recebe (`mapeamento-uppchannel.ts`, evento confirmado em 13/12/2026). Falta o caminho exato do menu e o modo de envio do passo |

- **Quem pode:** a documentação de chatbot pede permissão de administrador. Para a chave de acesso, não achei a permissão escrita.
- **Não confundir** com "Tokens de Parceiro" (Personalizar > Integração): é outra credencial, com permissão sobre várias contas. O cliente não deve usá-la aqui.
- **A conferir:** um projeto de terceiros diz que a chave sem uso por mais de 15 dias é apagada. Não achei isso na documentação oficial, então não deve ir para a tela.
