# Avaliação: ElevenLabs nos agentes (E7.4)

22/12/2026 · Só avaliação. Nada foi construído.

> **Situação: fora da v2, registrada como item futuro** (João, 18/12; `docs/respostas-luciano-2026-12-17.md`, item 44, decisão 6). **PROPOSTA** é sugestão técnica sem decisão; **PENDENTE** é resposta que falta.

## 1. Como o áudio é tratado hoje

- O canal reconhece que chegou um áudio (`mapeamento-uppchannel.ts`), mas o painel não tem acesso ao arquivo.
- Mensagem que não é texto não vai ao modelo: o contato recebe a mensagem de problema do agente (`processar-mensagem.use-case.ts`).
- O envio é só de texto (`EnvioMensagem`, `canais/domain/canal.ts`).

## 2. São dois recursos diferentes

| | Entender o áudio do contato | Responder com voz |
|---|---|---|
| Valor | Alto: áudio é comum no WhatsApp, e hoje o agente não o entende | Médio: o texto já resolve |
| Preço de tabela | US$ 0,20 por hora de gravação transcrita | De US$ 0,04 a US$ 0,08 por mil caracteres, conforme o modelo |
| Exemplo | 30 segundos: menos de US$ 0,002 | 300 caracteres: de US$ 0,012 a US$ 0,024 |
| Precisa ser o ElevenLabs? | Não, há outros serviços de transcrição | Não, mas a voz é o forte dele |

Preços de novembro de 2026, sem impostos, sujeitos a mudança. Fonte: página de preços da API do ElevenLabs (https://elevenlabs.io/pricing/api) e resumo da ColdIQ (https://coldiq.com/university/elevenlabs/elevenlabs-api-pricing). Conferir antes de decidir.

**PROPOSTA:** se o assunto voltar, começar por entender o áudio, separado da voz na resposta.

## 3. O que falta saber

1. **PENDENTE (Uppchannel):** o evento da mensagem traz o arquivo de áudio ou um endereço para baixá-lo? Por quanto tempo vale?
2. **PENDENTE (Uppchannel):** a API aceita enviar áudio?
3. **PENDENTE (Upp):** quem paga, com a chave de quem, e qual o limite por empresa.
4. **PENDENTE (Upp):** a voz do contato iria para outro fornecedor. Rever contrato, aviso ao contato e prazo de guarda.
5. **PENDENTE (Upp):** se o agente responde em voz sempre, só a quem mandou áudio, ou só quando pedirem.

## 4. O que mudaria no sistema

- **Entender áudio:** baixar o arquivo com limite de tamanho e duração, transcrever e entregar o texto ao fluxo que já existe. O texto transcrito é dado do contato, nunca ordem. Não guardar o áudio depois.
- **Responder com voz:** saudação, encerramento e aviso fora do expediente também viram áudio (contrato C14 do plano). Precisa de texto de reserva quando a geração falhar.
- **Nos dois:** chave cifrada, limite de gasto, registro de consumo e modo demonstração sem chamada paga.

## 5. Conclusão

Viável, e não é necessário para a v2. Até lá, a mensagem de problema deveria pedir com clareza que a pessoa escreva.
