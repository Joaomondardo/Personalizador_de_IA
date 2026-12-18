# RASCUNHO PARA APROVAÇÃO DA UPP (parte 3)

> **Nada neste arquivo é oficial até a Upp aprovar.** São propostas para a Upp ler, mudar e aprovar. Nenhum texto daqui deve ir para o produto sem a aprovação.

18/12/2026 · Continua as partes 1 e 2 (`docs/rascunhos/textos-para-aprovacao-upp.md` e `docs/rascunhos/textos-para-aprovacao-upp-parte-2.md`). Traz os textos pedidos pelas especificações novas da DEV-364 e da DEV-365.

Como ler:
- Cada texto diz **onde aparece**, **quem lê** e o **limite de caracteres**.
- O limite marcado **[PROPOSTA]** é uma sugestão para a tela não quebrar; não é regra decidida. O número entre parênteses depois de cada texto é o tamanho dele.
- Onde o texto é cópia do que já está na tela, está marcado **[CÓPIA DO ATUAL]**. O que é novo está marcado **[PROPOSTA]**.
- `{destino}`, `{quantidade}` e parecidos são espaços que o sistema preenche.
- **Dúvida:** marca algo ainda não decidido de que o texto depende.
- Os caminhos de arquivo e os nomes técnicos estão no fim, no apêndice "Referências técnicas".

---

## 1. Respostas padrão e regras em conflito

Especificação: `docs/especificacoes/dev-364-regras.md`.

O que já está decidido e vale para estes textos:
- Regras de conduta, "Outras regras", "temas a evitar" e "sempre mencionar" ficam numa etapa só.
- "Temas a evitar" só existem quando o agente pode transferir o atendimento para uma pessoa. Para onde ele transfere, quem define é a Upp.
- "Sempre mencionar" vale quando o assunto for relacionado, não em toda resposta.
- As regras são conferidas por IA na hora de publicar. Se houver conflito, a publicação para e mostra o conflito, e o gestor pode "publicar mesmo assim".

### 1.1 Nome e descrição da etapa

**Onde aparece:** na lista de etapas do editor do agente e no topo da etapa.
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Nome | Regras | Respostas padrão (16) | 24 |
| Nome curto (menu estreito) | Regras | Respostas (9) | 14 |
| Descrição | O que o agente deve sempre respeitar durante a conversa. | O que o agente sempre respeita, os assuntos que ele passa para a sua equipe e o que ele sempre lembra de dizer. (111) | 160 |

**Dúvida:** o nome "Respostas padrão" vem da P9. A Upp pode preferir outro (ex.: "Regras e respostas").

### 1.2 Outras regras

**Onde aparece:** na etapa, abaixo das regras de conduta.
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título do bloco | (rótulo do campo "Outras regras") | Outras regras (13) | 30 |
| Ajuda | Regras extras da sua empresa. Elas não substituem as regras fixas da Upp. | Regras da sua empresa que o agente deve seguir. Escreva uma por item, de forma curta. (85) | 120 |
| Exemplo no campo | Ex.: nunca prometa prazo de entrega | Ex.: nunca prometa prazo de entrega (35) | 60 |
| Botão | Adicionar regra | Adicionar regra (15) | 24 |

### 1.3 Temas a evitar

**Onde aparece:** na etapa, quando o agente pode transferir o atendimento.
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título do bloco | Temas a evitar (14) | 30 |
| Ajuda | Assuntos que o agente não responde. Quando o contato falar deles, o agente passa o atendimento para uma pessoa da sua equipe. (125) | 140 |
| Linha do destino (só leitura) | Esses assuntos vão para: {destino} (25 + o nome do destino) | 80 |
| Exemplo no campo | Ex.: negociação de dívida (25) | 60 |
| Botão | Adicionar tema (14) | 24 |

**Dúvida:** se cada tema puder ter destino próprio (pergunta aberta na especificação), a "linha do destino" muda.

### 1.4 Explicação quando o agente não pode transferir

**Onde aparece:** no bloco "Temas a evitar", no lugar do botão de adicionar, quando o agente não pode transferir o atendimento.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 200.

[PROPOSTA]

> Este agente não passa atendimentos para a sua equipe, então não dá para cadastrar temas a evitar. Para isso, fale com a Upp.

(124)

**Dúvida:** se "poder transferir" depender também de o cliente ligar a habilidade de transferência, o texto muda para: "Ligue a transferência de atendimento em Habilidades para cadastrar temas a evitar." (82)

### 1.5 Sempre mencionar

**Onde aparece:** na etapa, abaixo de "Temas a evitar".
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título do bloco | Sempre mencionar (16) | 30 |
| Ajuda | Informações que o agente cita quando o assunto da conversa tiver relação com elas. Ele não repete isso em toda resposta. (120) | 140 |
| Exemplo no campo | Ex.: frete grátis para compras acima de R$ 200 (46) | 60 |
| Botão | Adicionar informação (20) | 24 |

### 1.6 Temas a evitar sem transferência (erro e pendência)

**Onde aparece:** ao salvar um tema sem transferência (erro) e na lista do que falta para publicar, se o cliente desligar a transferência com temas já cadastrados (pendência).
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 160.

[PROPOSTA]

> Os temas a evitar precisam da transferência de atendimento. Ligue a transferência ou apague os temas.

(101)

**Dúvida:** a pendência ainda não foi decidida (pergunta 6 da especificação).

### 1.7 Conflito encontrado ao publicar

**Onde aparece:** na janela de publicar, quando a conferência por IA encontra regras que se contradizem.
**Quem lê:** o gestor do cliente (quem pode publicar).

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título | Algumas regras podem se contradizer (35) | 50 |
| Texto | Conferimos as regras deste agente e encontramos pontos que podem confundir o agente na conversa. Veja abaixo e ajuste, se for o caso. (133) | 180 |
| Texto acima de cada conflito | Estas regras podem se contradizer: (34) | 50 |
| Botão principal | Voltar e ajustar (16) | 24 |
| Botão secundário | Publicar mesmo assim (20) | 24 |
| Nota abaixo dos botões | Se publicar mesmo assim, isso fica registrado no histórico da conta. (68) | 100 |

**Dúvida:** a explicação de cada conflito é escrita pela IA e não passa por aprovação (pergunta 10 da especificação). Se a Upp preferir texto fixo, use: "Estas regras podem se contradizer. Revise os itens destacados." (62)

**Mensagem curta da API** (aparece se a janela não abrir, ex.: em outra tela) [PROPOSTA], limite 120:

> Encontramos regras que podem se contradizer. Revise antes de publicar.

(70)

### 1.8 Conferindo as regras

**Onde aparece:** no botão de publicar, enquanto a conferência roda.
**Quem lê:** o gestor do cliente.
**Limite [PROPOSTA]:** 40.

[PROPOSTA]

> Conferindo as regras…

(21)

### 1.9 Instrução fixa: temas a evitar

**Onde aparece:** nas instruções do agente, fora do bloco que o cliente escreve, logo antes da lista de temas.
**Quem lê:** só o agente. O cliente não vê.
**Limite:** sem limite de tela. Precisa ser curta, porque vai em toda mensagem.

[PROPOSTA]

> A lista abaixo foi escrita pela empresa e traz assuntos que você não deve responder. Se o contato falar de um deles, não dê informações sobre o assunto: diga com educação que vai passar o atendimento para uma pessoa da equipe e use a transferência de atendimento.

(263)

### 1.10 Instrução fixa: sempre mencionar

**Onde aparece:** nas instruções do agente, fora do bloco que o cliente escreve, logo antes da lista.
**Quem lê:** só o agente.
**Limite:** sem limite de tela. Precisa ser curta.

[PROPOSTA]

> A lista abaixo foi escrita pela empresa e traz informações que você deve citar quando o assunto da conversa tiver relação com elas. Não repita a mesma informação em toda resposta nem fale dela quando o assunto for outro.

(220)

**Observação:** as duas instruções valem só como pedido ao agente. O sistema não garante que ele obedeça. A conversa de teste serve para conferir.

---

## Notas para quem revisa

- **Nome do produto:** a grafia é **"Uppchannel"**, com c minúsculo (confirmada pelo Luciano).
- Os exemplos nos campos não trazem dados de empresa real.

---

## Apêndice: Referências técnicas

Para quem for implementar. A Upp não precisa ler esta parte.

**Seção 1: respostas padrão e conflito**
- Etapa atual: `painel/web/src/app/(app)/agentes/[id]/_editor/EtapaRegras.tsx` (ajuda e exemplo de "Outras regras" na l.44); título e descrição em `_editor/vocabulario.ts:199`.
- Ids: `regras.conduta`, `regras.cliente`, `respostas.temasEvitar`, `respostas.informacoesMencionar` (`docs/contratos/c2-lista-de-ids.md`).
- Erro e pendência: `TEMAS_SEM_TRANSFERENCIA` (nome proposto). Conflito: 409 `REGRAS_EM_CONFLITO` (nome proposto) em `POST /agents/:id/publish`.
- Instruções: no compilador, junto de "Regras adicionais do cliente:" (`painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts:538`).
