# RASCUNHO PARA APROVAÇÃO DA UPP

> **Nada neste arquivo é oficial até a Upp aprovar.** São propostas para a Upp ler, mudar e aprovar. Nenhum texto daqui deve ir para o produto sem a aprovação. Onde o texto é cópia do sistema antigo, está marcado **[CÓPIA DO ANTIGO]**. O que é novo está marcado **[PROPOSTA]**.

17/12/2026 · Base: `docs/respostas-luciano-2026-12-17.md` (branch `docs/joao-respostas-luciano`) e o sistema antigo, lido sem alterar.

Como ler:
- Texto entre aspas e em bloco de citação é o texto proposto.
- `{horário da equipe}` é um espaço que o sistema preenche com o horário cadastrado. O formato desse texto também é uma proposta (item 5).
- Os exemplos de resposta não trazem nenhum dado da empresa (preço, prazo, endereço). Servem só para mostrar o jeito de falar.
- Nenhum dos textos cita o nome do produto.

---

## 1. Os 6 tons

Fonte do antigo: `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts`. Lista de tons na linha 283, rótulos nas linhas 284-291, descrições nas linhas 292-299. A instrução para o agente vem de `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts`, linhas 123-130.

O Luciano disse que valem os 6 tons do antigo e que a Upp aprova os textos.

**Pergunta usada nos exemplos:** "Oi, vocês podem me ajudar com uma dúvida?"

### 1.1 Profissional

| | |
|---|---|
| **Rótulo atual** [CÓPIA DO ANTIGO] | Profissional e Acolhedor |
| **Descrição atual** [CÓPIA DO ANTIGO] | Educado e seguro, com atenção e cuidado com quem está falando. |
| **Descrição curta para o cliente** [PROPOSTA] | Educado e atencioso. Passa segurança. |
| **Exemplo de resposta** [PROPOSTA] | "Olá! Claro, será um prazer ajudar. Qual é a sua dúvida?" |
| **Instrução para o agente** [CÓPIA DO ANTIGO] | Profissional e acolhedor: linguagem educada e segura, que demonstra atenção e cuidado com quem está falando. |

### 1.2 Próximo

| | |
|---|---|
| **Rótulo atual** [CÓPIA DO ANTIGO] | Natural e Próximo |
| **Descrição atual** [CÓPIA DO ANTIGO] | Simpático e natural, como uma conversa do dia a dia. |
| **Descrição curta para o cliente** [PROPOSTA] | Simpático e natural, como uma conversa do dia a dia. (Já é curta: proposta de manter.) |
| **Exemplo de resposta** [PROPOSTA] | "Oi! Claro que sim. Me conta qual é a sua dúvida que eu te ajudo." |
| **Instrução para o agente** [CÓPIA DO ANTIGO] | Natural e próximo: linguagem simpática e natural, como uma conversa do dia a dia, sem perder o respeito. |

### 1.3 Formal

| | |
|---|---|
| **Rótulo atual** [CÓPIA DO ANTIGO] | Formal e Objetivo |
| **Descrição atual** [CÓPIA DO ANTIGO] | Educado, sem gírias e direto ao ponto. |
| **Descrição curta para o cliente** [PROPOSTA] | Educado, sem gírias e direto ao ponto. (Já é curta: proposta de manter.) |
| **Exemplo de resposta** [PROPOSTA] | "Olá. Pois não, em que posso ajudar?" |
| **Instrução para o agente** [CÓPIA DO ANTIGO] | Formal e objetivo: linguagem educada e profissional, sem gírias, indo direto ao ponto. |

### 1.4 Consultivo

| | |
|---|---|
| **Rótulo atual** [CÓPIA DO ANTIGO] | Consultivo e Persuasivo |
| **Descrição atual** [CÓPIA DO ANTIGO] | Pergunta para entender a necessidade, orienta e mostra os benefícios, sem pressionar. |
| **Descrição curta para o cliente** [PROPOSTA] | Faz perguntas, orienta e mostra os benefícios, sem pressionar. |
| **Exemplo de resposta** [PROPOSTA] | "Olá! Posso sim. Para eu te orientar melhor, me conta o que você precisa resolver?" |
| **Instrução para o agente** [CÓPIA DO ANTIGO] | Consultivo e persuasivo: faça perguntas para entender a necessidade, oriente como um especialista e mostre os benefícios do que recomenda, sem pressionar e sem exagerar. |

### 1.5 Técnico

| | |
|---|---|
| **Rótulo atual** [CÓPIA DO ANTIGO] | Técnico e Didático |
| **Descrição atual** [CÓPIA DO ANTIGO] | Preciso, com os termos do assunto, explicando passo a passo. |
| **Descrição curta para o cliente** [PROPOSTA] | Preciso e didático. Explica passo a passo. |
| **Exemplo de resposta** [PROPOSTA] | "Olá. Posso ajudar. Descreva a dúvida com o máximo de detalhes e eu explico passo a passo." |
| **Instrução para o agente** [CÓPIA DO ANTIGO] | Técnico e didático: linguagem precisa, com os termos corretos do assunto, explicando passo a passo de um jeito fácil de entender. |

### 1.6 Descontraído

| | |
|---|---|
| **Rótulo atual** [CÓPIA DO ANTIGO] | Descontraído e Humanizado |
| **Descrição atual** [CÓPIA DO ANTIGO] | Leve, informal e caloroso, como uma pessoa conversando. |
| **Descrição curta para o cliente** [PROPOSTA] | Leve e informal, como uma pessoa conversando. |
| **Exemplo de resposta** [PROPOSTA] | "Oi! Pode mandar a sua dúvida, vamos resolver juntos." |
| **Instrução para o agente** [CÓPIA DO ANTIGO] | Descontraído e humanizado: linguagem leve e informal, calorosa, como uma pessoa conversando, sem perder o respeito. |

**Para a Upp decidir:** se mantém os rótulos do antigo ou prefere rótulos mais curtos (o painel de referência usa só "Próximo", "Formal" e "Técnico"). Se a instrução para o agente deve mudar. Aqui ela está copiada sem mudança.

---

## 2. Orientação de fora do expediente

O Luciano decidiu que esta "mensagem fora do expediente" **não é texto fixo**. É uma **orientação para o agente**: ele usa o texto como base, com as próprias palavras, nunca repete a mesma resposta na mesma conversa e, em outros assuntos, não volta a falar do horário.

**Texto padrão sugerido para o campo "mensagem fora do expediente"** [PROPOSTA]:

> No momento a nossa equipe não está atendendo. O atendimento por pessoas acontece {horário da equipe}. Eu continuo por aqui para ajudar no que for possível.

**Como o cliente vê a explicação do campo** [PROPOSTA]:

> Esta mensagem é uma orientação para o agente. Ele usa o texto como base, com as próprias palavras, quando falar do horário da equipe. Ele não repete a mesma resposta na mesma conversa.

---

## 3. Nova instrução de horário (substitui a antiga)

Vai no prompt do agente, fora do bloco que o cliente escreve, logo abaixo do horário da equipe. Em `prompt-compiler.ts`, constante `INSTRUCAO_HORARIO_ATENDIMENTO`, linhas 72-77.

**Texto antigo** [CÓPIA DO ANTIGO]. **Sai.** Manda não transferir, o contrário do que o Luciano decidiu:

> O horário acima é o da equipe humana. Compare com a data e hora atuais deste prompt (horário de Brasília). Fora desse horário, continue atendendo normalmente, informe o horário de atendimento ao contato quando fizer sentido e NÃO transfira para equipe nem atendente, mesmo que o contato peça ou que outras instruções mandem transferir. Se o horário não permitir saber se está aberto, trate como dentro do horário.

**Texto novo** [PROPOSTA]:

> O horário acima é o da equipe humana. Você atende sempre, a qualquer hora, inclusive fora desse horário. Compare com a data e hora atuais deste prompt (horário de Brasília).
>
> Fora do horário da equipe, continue respondendo normalmente. Quando for transferir o contato para uma equipe ou atendente, escreva uma despedida curta, de até 300 caracteres, que avise que o atendimento por pessoas só acontece no horário da equipe e diga qual é esse horário. Se o contato perguntar sobre o horário de atendimento, informe o horário da equipe.
>
> Use a orientação de fora do expediente como base, com as suas palavras e no tom do atendimento. Nunca repita a mesma resposta na mesma conversa. Em outros assuntos, não volte a falar do horário.
>
> Se o horário não permitir saber se a equipe está atendendo agora, trate como dentro do horário.

**Observação:** esta instrução só vale por instrução ao modelo. O sistema não garante que o agente obedeça. A conversa de teste serve para conferir.

---

## 4. Recusa quando falta a despedida fora do horário

Este texto fala com o **agente**, não com o cliente. É devolvido pela ferramenta de transferência quando o agente tenta transferir fora do horário sem escrever a despedida. Só recusa **uma vez**.

**Padrão do antigo** [CÓPIA DO ANTIGO], `motor/motor/application/ferramentas.py:90` (`DETALHE_DESPEDIDA_LONGA`):

> A despedida passa de 300 caracteres. Escreva uma despedida mais curta.

**Texto proposto** [PROPOSTA]:

> A equipe está fora do horário de atendimento agora. Escreva uma despedida curta que avise o contato que o atendimento por pessoas só acontece no horário da equipe, e tente a transferência de novo.

O sistema acrescenta a ele o aviso que já existe no antigo (`AVISO_ACAO_NAO_REALIZADA`, `ferramentas.py:65-68`), para o agente não dizer ao cliente que já transferiu.

---

## 5. Aviso padrão de horário (segunda tentativa)

Mensagem **fixa**, enviada pelo sistema como despedida quando o agente tenta transferir pela segunda vez, fora do horário, sem despedida. O cliente nunca fica sem transferência. Limite: **300 caracteres**.

**Texto proposto** [PROPOSTA]:

> Vou encaminhar você para a nossa equipe. O atendimento por pessoas só acontece no horário da equipe: {horário da equipe}.

**Contagem de caracteres (espaços incluídos):**
- Parte fixa, sem o horário: **102 caracteres**.
- Sobram **198 caracteres** para o horário.
- Exemplo preenchido: "segunda a sexta, das 8h às 12h e das 14h às 18h" tem 47 caracteres. O aviso completo fica com **149 caracteres**. O exemplo é só para contar; não é o horário de nenhuma empresa.

**Problema a decidir:** um horário com os 7 dias e duas faixas em cada um, escrito por extenso, passa de 198 caracteres (cerca de 278 só no horário) e o aviso estouraria os 300. Por isso há uma **versão sem o horário**, para quando ele não couber:

> Vou encaminhar você para a nossa equipe. O atendimento por pessoas só acontece no horário da equipe, e não neste momento.

Essa versão tem **121 caracteres**.

**Para a Upp decidir:** a regra de quando usar a versão sem horário (por exemplo, "se o horário passar de 198 caracteres") e como o sistema escreve o horário (por exemplo, "segunda a sexta, das 8h às 12h e das 14h às 18h"). Esse formato é só uma proposta.

---

## 6. Aviso ao publicar os dados da empresa

Aparece na confirmação de publicar, na tela da empresa. Vale para todos os agentes de uma vez.

[PROPOSTA]

> **Publicar os dados da empresa?**
> Ao publicar, as mudanças valem para todos os agentes a partir de agora.
> Botões: **Publicar** e **Cancelar**

---

## 7. Aviso no editor do agente: empresa com alterações não publicadas

Aparece no editor do agente, ao lado do aviso de ajustes não publicados do agente. Tem duas versões, conforme quem está vendo.

**Para quem edita a empresa (gestor do cliente e equipe Upp), com link** [PROPOSTA]:

> Os dados da empresa têm alterações não publicadas. Os agentes ainda usam os dados publicados antes.
> Link: **Abrir os dados da empresa**

**Para quem não edita a empresa, sem link** [PROPOSTA]:

> Os dados da empresa têm alterações não publicadas. Os agentes ainda usam os dados publicados antes.

---

## 8. Aviso recomendando testar antes de publicar

O Luciano decidiu que pode publicar sem testar, **com um aviso recomendando testar antes**. Vale também para a versão restaurada.

**Ao publicar um agente** [PROPOSTA]:

> Recomendamos testar o agente antes de publicar. Você pode publicar sem testar, mas é mais seguro conversar com ele primeiro.

**Ao restaurar uma versão** [PROPOSTA]:

> Esta versão voltou como rascunho. Recomendamos testar o agente antes de publicar.

---

## 9. Instrução sobre a razão social

Vai no prompt do agente, fora do bloco que o cliente escreve, junto do bloco "Dados da empresa". A linha "Empresa:" usa o nome fantasia. A razão social entra no bloco. O CNPJ **não** entra nas instruções do agente: fica só no cadastro.

[PROPOSTA]

> A razão social da empresa está nos dados da empresa. Só informe a razão social se o contato perguntar. Não a cite por conta própria.

---

## Já aprovado (não é rascunho)

Texto da pendência que bloqueia a publicação do agente quando a empresa ainda não foi publicada. Aparece na validação de publicação do agente.

> Publique os dados da empresa antes de publicar o agente.

---

## Notas para quem revisa

- Nenhum texto acima cita o nome do produto. Se algum texto passar a citar, a grafia precisa ser definida antes: o feedback do Luciano (item 11) pede "UppChannel" com C maiúsculo, e o pedido deste rascunho indicou "Uppchannel".
- Os horários, nomes e exemplos de resposta são ilustrativos. Nada aqui descreve dados reais de empresa.
