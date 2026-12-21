# DEV-364: Horários da equipe (E4.6 e E4.7)

> Especificação. Só documentação, nenhum código. Ponto de partida: a base na `main` (API em `painel/api` e motor em `motor/`, linhas conferidas em c567a5a) e o web na `main` (etapa 4; linhas do web conferidas em 870dd44). Onde a base ainda pode mudar, está marcado **a confirmar quando a base terminar**.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 1, três rodadas; seção 5.2, 4ª rodada; seção 5.3, decisões do João de 18/12). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seções 2 a 5) e `docs/rascunhos/textos-para-aprovacao-upp-parte-2.md` (seção 4, pendência; seção 5, erro de faixa e aviso de faixas juntadas), ainda **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

O agente atende 24 horas, 7 dias por semana. O horário cadastrado é o da **equipe humana**: serve para o agente informar o cliente e para a regra da transferência fora do horário.

| Decisão | Fonte (respostas, seção 1; 4ª rodada na seção 5.2) |
|---|---|
| O agente sempre atende, 24 h, 7 dias; não existe "agente fora do ar" | 1ª rodada |
| O horário cadastrado é o da equipe humana e serve para informar o cliente | 1ª rodada |
| Horário por dia, com mais de uma faixa no mesmo dia | 1ª rodada |
| **Sem feriados** na v2 | 1ª rodada |
| Obrigatório para publicar | 1ª rodada |
| **Exceção:** o Gestor de Relatórios só com "Agentes de IA" (objetivo `relatorio-agentes`) publica **sem** o horário, e o passo é pulado no editor. Com "Os dois relatórios", ou qualquer outro objetivo ou agente, continua obrigatório | João, 21/12/2026, 19h43 (`esteira-por-agente.md`, 3.8, passo 7) |
| O agente avisa do horário **ao transferir** e **quando o cliente pergunta** | 1ª rodada |
| O agente **nunca repete a mesma resposta** na conversa; em **outro assunto não volta ao horário** | 1ª rodada |
| A "mensagem fora do expediente" continua: é a orientação que o cliente escreve, vai às instruções **entre delimitadores, como dado**; texto padrão = rascunho, seção 2 | 1ª rodada ("orientação para o agente, não texto fixo"); time, revisão das especificações |
| Fuso fixo de Brasília (`America/Sao_Paulo`), sem campo de fuso na tela | 2ª rodada |
| O horário é igual para todos os departamentos (exceção acima, 21/12) | 2ª rodada |
| O horário mora no agente: entra na versão, mudar exige publicar | 2ª rodada |
| O campo antigo "Horário de atendimento da equipe" sai, sem migração e sem texto de referência (v2 do zero, só clientes novos) | 2ª e 3ª rodadas |
| Fora do horário, a transferência sem despedida é recusada **uma vez**; na 2ª tentativa transfere com o aviso padrão. O cliente nunca fica sem transferência | 3ª rodada |
| Borda: dentro = `[início, fim)` (às 18:00 em ponto já é fora) | 3ª rodada |
| Faixa que passa da meia-noite é cadastrada em dois dias (ex.: 22:00–24:00 num dia e 00:00–02:00 no seguinte). O fim pode ser "24:00"; 24:00 de um dia e 00:00 do dia seguinte são contínuos | 4ª rodada, resposta 1 |
| Faixas sobrepostas no mesmo dia são juntadas ao salvar, sem erro | 4ª rodada, resposta 2 |
| Faixas que só encostam no mesmo dia (ex.: 08:00–12:00 e 12:00–14:00) também são juntadas ao salvar | João (respostas, seção 5.2, decisões do João) |
| Quando o sistema junta faixas ao salvar, a tela mostra um **aviso curto** | João (seção 5.2) |
| O motor não corta nem bloqueia o atendimento. A regra antiga "sem faixas = sempre fora" **não se repete** | Efeito nas tasks |
| O `horario` entra no manifesto como **campo opcional, sem subir a `versao_contrato`** (T11) | João, 18/12 (seção 5.3) |
| `horario` malformado: o motor **ignora e registra no log**; o agente continua atendendo **sem o aviso** | João, 18/12 (seção 5.3) |
| Quem atualiza `contrato/` com o campo `horario`: **o João**, no mesmo trabalho do HOR-5 (T11, última parte) | João, 18/12 (seção 5.3, item 21) |
| Testes de tela com Playwright, como na etapa 4, com capturas no roteiro | João, 18/12 (seção 5.3) |

**PENDENTE:** texto da recusa e do aviso padrão (rascunho, seções 4 e 5, aguardam a Upp).

## 2. Modelo de dados

Sem tabela nova. O horário é um campo da configuração do agente (`Agent.rascunho` e `AgentVersion.config`, ambos Json; `schema.prisma` da base: `Agent` l.183, `AgentVersion` l.225), na forma que existia em 5d5ef71 (`config-agente.ts:23`), sem o fuso:

```
horarios: {
  faixas: [ { dia: 0..6, inicio: "HH:MM", fim: "HH:MM" ou "24:00" } ],   // 0 = domingo
  mensagemFora: string    // orientação do cliente; padrão = rascunho, seção 2
}
```

- Sem coluna e sem migração. Se a base exigir coluna, será a "próxima migração" (`docs/migracoes.md`), **a confirmar quando a base terminar**.
- Entra no hash do rascunho e da versão, então "há alterações" e o histórico enxergam o horário.
- Sai: coluna `Tenant.horarioAtendimento` (base, `schema.prisma:76`). Tratada em `dev-364-dados-empresa.md`.

## 3. API

Sem rota nova. O horário viaja no rascunho do agente (base, `agentes.controller.ts`).

| Rota (base) | Papéis | O que muda |
|---|---|---|
| `PATCH /agents/:id/draft` (l.78) | CLIENTE_GESTOR (`ESCRITA`, l.32) | aceita `horarios` |
| `GET /agents/:id/validation` (l.139) | quem lê o agente | devolve a pendência de horário |
| `POST /agents/:id/publish` (l.156) | CLIENTE_GESTOR | falha com `PUBLICACAO_BLOQUEADA` (`publicar-agente.use-case.ts:88`) se a pendência existir |

Validações (ponto de partida: regras de 5d5ef71, ajustadas pela 4ª rodada):
- `inicio` de 00:00 a 23:59; `fim` de 00:01 a **24:00**; `inicio < fim`; dia de 0 a 6. O `faixaValida` de 5d5ef71 (`validacao-publicacao.ts:113-115`; erro `FAIXA_INVALIDA`, l.134) usava `HORA = /^([01]\d|2[0-3]):[0-5]\d$/` (l.111), que **recusa 24:00**: o fim precisa aceitar "24:00" como caso à parte.
- Faixa que passa da meia-noite não é uma faixa só: o cliente cadastra duas (até 24:00 num dia e a partir de 00:00 no seguinte).
- **Faixas sobrepostas no mesmo dia são juntadas ao salvar, sem erro** (ex.: 08:00–12:00 e 11:00–14:00 viram 08:00–14:00). Faixas que só encostam também são juntadas (08:00–12:00 e 12:00–14:00 viram 08:00–14:00; decisão do João).
- No máximo 28 faixas, contadas depois de juntar (`MAXIMO_FAIXAS`, 5d5ef71 `perfis/domain/campos.ts:83`; valor **a confirmar**).
- Dia sem faixa = sem atendimento humano naquele dia.
- Pendência bloqueante quando não há nenhuma faixa (`HORARIO_NAO_DEFINIDO`), para todos os departamentos, menos na exceção da seção 1. A regra usa o id do objetivo e fica só em `painel/api/src/modulos/agentes/domain/horario-do-objetivo.ts`; o detalhe do agente a leva ao editor em `horarioEquipeObrigatorio`. Trocar o objetivo volta a exigir o horário e nunca apaga o que já foi preenchido. Em 5d5ef71 isso era só aviso (`SEM_HORARIOS`, l.136-137), e com outro sentido ("sempre fora").
- `mensagemFora`: limite de caracteres pelo perfil (em 5d5ef71 estava em `CAMPOS_COM_LIMITE`); valor **a conferir**.

## 4. Telas

Etapa de horários do editor, a partir de `EtapaHorarios.tsx` de 5d5ef71, sem o campo Fuso.

| Estado | O que mostra |
|---|---|
| Vazio | dias da semana sem faixa; aviso de que o horário é obrigatório para publicar; orientação de fora do expediente com o texto padrão |
| Rascunho | faixas por dia, "Sem atendimento" por dia, marca "alterado, não publicado"; "Fecha às" aceita 24:00; faixas sobrepostas ou que só encostam aparecem já juntadas depois de salvar, com o aviso curto de faixas juntadas junto do dia |
| Publicado | igual, mais a versão em que entrou |
| Bloqueado | Publicar desabilitado, com a pendência (sem horário) listada |
| Pulado | Só na exceção da seção 1 e sem nada preenchido: a etapa não aparece, não trava as seguintes e não conta como pendente. Com horário ou orientação já preenchidos, a etapa continua à vista, sem ser obrigatória |

Mensagens: orientação de fora do expediente (rascunho parte 1, seção 2); recusa (parte 1, seção 4); aviso padrão (parte 1, seção 5); pendência de horário não definido (parte 2, seção 4); erro de faixa (parte 2, seção 5; em 5d5ef71 era "A faixa de horário N é inválida: o início precisa ser antes do fim."); aviso de faixas juntadas (parte 2, seção 5: "As faixas de {dia} se encontravam e foram juntadas em uma só."). Todos aguardam a aprovação da Upp.

O aviso de faixas juntadas é informativo: não bloqueia salvar nem publicar. A API devolve as faixas já juntadas; a tela compara com o que o cliente mandou para saber em quais dias mostrar o aviso (proposta; **a conferir** se a API deve dizer isso explicitamente).

## 5. Motor e contrato

**Manifesto:** campo opcional novo `horario` (faixas), no padrão "só quando…" do `manifesto()` (base, `prompt-compiler.ts:425-448`). O `fuso` continua fixo (`FUSO_FIXO`, l.119; uso em l.442). A `versao_contrato` **não sobe**: continua 1 (`prompt-compiler.ts:428`, `config-agente.ts:114`; João, 18/12). `horario` malformado: o motor **ignora o campo e registra no log**, e o agente continua atendendo sem o aviso (João, 18/12). Documentar em `contrato/README.md` (l.131 e l.138, que hoje diz que "o painel não tem mais configuração de horário") e `contrato/manifesto-exemplo.json:27`. Quem documenta é o João, no mesmo trabalho do HOR-5 (João, 18/12).

**Instruções do agente (compilador, base):**
- Reescrever `INSTRUCAO_HORARIO_ATENDIMENTO` (`prompt-compiler.ts:74-75`, comentário l.68-73): hoje manda NÃO transferir; passa a ser o texto do rascunho, seção 3.
- Hoje ela entra junto do bloco da empresa, ligada ao texto livre do horário (`montarDadosEmpresaDoPrompt`, l.486-505: l.489, l.497 e l.502). Passa a sair da configuração do agente, com as faixas, como fazia `textoHorarios` em 5d5ef71 (`prompt-compiler.ts:155-161`, sem a linha do fuso).
- Acrescentar a orientação de fora do expediente (rascunho, seção 2), delimitada como dado do cliente.

**Motor (base, `motor/`):**
- Função nova dentro/fora, borda `[início, fim)`, hora de Brasília. Fim "24:00" = fim do dia (1440 minutos); 24:00 de um dia e 00:00 do dia seguinte são contínuos, então 23:59 de segunda e 00:01 de terça caem no mesmo período se houver as duas faixas. Referência: `dentroDoHorario` de 5d5ef71 (`compartilhado/domain/horario.ts:33-37`), **sem** a linha "sem faixas = fora" (l.34).
- Hora atual: `self._agora` (`ferramentas.py:308`); no teste, `entrada.agora` (`ferramentas.py:778-779`; `tipos.py:75`) com o horário simulado do painel (`enviar-mensagem-teste.use-case.ts:85` e l.141, base). Contrato C8.
- Transferência: `_transferir_para` (`ferramentas.py:562-575`; checagem da despedida longa em l.570-571), usado por `transferir_para_equipe` e `transferir_para_atendente` (l.556-560). Fora do horário e sem despedida: 1ª tentativa recusa via `_recusa_local` (l.535-537) com o texto da seção 4; 2ª tentativa transfere com o aviso padrão da seção 5.
- As entradas da habilidade antiga `transferir_atendimento` já não existem no motor da base (saíram com a compatibilidade antiga entre painel e motor); só sobram as duas acima.
- Contador próprio para essa recusa. Não reaproveitar `MAX_CORRECOES_POR_ACAO = 3` (l.104), que só conta recusas do gateway (incremento em l.509).
- Despedida: `LIMITE_DESPEDIDA = 300` (l.87). Se o aviso completo passar de 300, vai a versão sem horário (rascunho, seção 5).
- Manifesto no motor: `Manifesto` (`tipos.py:121`, `fuso` l.134, leitura l.219-225) ganha `horario` opcional. Malformado: ignorado, com registro no log, sem recusar o manifesto; sem `horario`, não há aviso nem recusa na transferência.
- `fora_horario` continua só rótulo (base: `atendimento.ts:68`; `processar-mensagem.use-case.ts:283`). O webhook não muda.

**De outras tasks:** E1 (departamentos: o horário é do agente, igual para todos), E5 (revisão e teste: mostra o horário e a pendência). Contratos: C2 (id `horarios`), C3 (pendências por parte), C8 (horário simulado).

## 6. Testes a escrever

Unidade (`painel/api`, vitest): validação de faixa (fim 24:00 aceito, início 24:00 recusado, início ≥ fim recusado); juntar faixas sobrepostas (08:00–12:00 + 11:00–14:00 = 08:00–14:00; uma dentro da outra; dias diferentes não juntam); juntar faixas que só encostam (08:00–12:00 + 12:00–14:00 = 08:00–14:00); a resposta indica em que dias houve junção (para o aviso); faixas separadas por um intervalo (08:00–12:00 e 13:00–18:00) continuam separadas; limite de faixas; pendência bloqueante sem faixa; compilador com horário (instrução nova, faixas, orientação delimitada) e manifesto com `horario`; sem `Tenant.horarioAtendimento` no bloco da empresa.
Unidade (`motor/tests`, pytest): 17:59 dentro, 18:00 fora; 23:59 de um dia e 00:00 do seguinte dentro com as faixas 22:00–24:00 e 00:00–02:00; 24:00 sem faixa no dia seguinte = fora; dia sem faixa; 1ª recusa e 2ª transferência; contador independente das correções do gateway; aviso de 300 caracteres e versão sem horário; teste com `agora` simulado.
Integração (`*.integracao.spec.ts`): salvar rascunho com faixas sobrepostas ou que só encostam devolve as faixas juntadas, sem erro e sem bloquear a publicação; salvar rascunho com horário; publicar sem horário falha; publicar com horário entra na versão e muda o hash.
Unidade (`motor/tests`, pytest), pela decisão de 18/12: manifesto com `horario` malformado é aceito, o campo é ignorado, há registro no log e a transferência segue sem recusa e sem aviso.
Tela (Playwright, como na etapa 4, em `painel/web/e2e/`, com capturas no roteiro; João, 18/12): estados da etapa; aviso de faixas juntadas aparece só nos dias em que houve junção e some ao editar de novo.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API e motor na base `main` c567a5a; web na `main` 870dd44, depois da etapa 4); **(b)** existe só no histórico do antigo, com o commit onde estava e o que removeu; **(c)** arquivo novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/config-agente.ts` | `ConfigAgente` 22; `CAMPOS_PERMISSAO` 68-94; `CAMPOS_COM_LIMITE` 98-107 | campo `horarios` |
| (a) | `painel/api/src/modulos/agentes/domain/config-padrao.ts` | `configVazia()` 7 | valor inicial (com `mensagemFora` padrão) |
| (a) | `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | `EtapaId` 12, `ETAPAS` 14, `etapaDoCampo` 90, `validarPublicacao` 116 | etapa e pendência de horário |
| (a) | `painel/api/src/modulos/perfis/domain/campos.ts` | mapa de campos 34-39 | tipo `faixas` |
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | 68-75, 119, 425-448 (428, 442), 486-505 | instrução nova, horário no manifesto, sai do bloco da empresa |
| (a) | `contrato/README.md` (base) | 131, 138 | documentar `horario` (o João, no HOR-5) |
| (a) | `contrato/manifesto-exemplo.json` (base) | 27 | idem |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | `ROTULO_CAMPO` 6, `ETAPAS` 193 | etapa e rótulos |
| (a) | `motor/motor/application/ferramentas.py` | 87-88, 104, 308, 509, 535-537, 556-575, 778-779 | recusa e aviso |
| (a) | `motor/motor/domain/tipos.py` | `Manifesto` 121-248 | campo `horario` |
| (b) | `painel/api/src/compartilhado/domain/horario.ts` (`dentroDoHorario`, l.33-37) | 5d5ef71; removido em 203aa7a | referência para a função nova; não volta igual |
| (b) | `faixaValida` em `validacao-publicacao.ts:113-115` | 5d5ef71; removido em 203aa7a | volta como validação de faixa. **Não confundir** com o `faixaValida` que existe hoje em `compartilhado/domain/limites-consumo.ts:24`, que é de limite de consumo e não tem relação com horário |
| (b) | `MAXIMO_FAIXAS = 28` em `perfis/domain/campos.ts:83` | 5d5ef71; removido em 203aa7a | volta (valor a confirmar) |
| (b) | `textoHorarios` em `prompt-compiler.ts:155-161` | 5d5ef71; removido em 203aa7a | referência para o trecho das instruções |
| (b) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapaHorarios.tsx` | 5d5ef71; removido em 203aa7a; **não veio na etapa 4** (não existe na `main`) | modelo da tela, sem o Fuso |
| (a) | `motor/motor/domain/horario.py` (`dentro_do_horario`) | função dentro/fora | **feita** (HOR-2, 41c36b1) |
| (a) | `painel/api/src/compartilhado/domain/horario.ts` (`faixaHorarioValida`, `juntarFaixas`, `excedeMaximoFaixas`, `MAXIMO_FAIXAS`) | funções de faixa | **feitas** (HOR-1, 0fe592d) |
| (c) | etapa de horários no web (nome **a conferir** com o registro de etapas) | | inclui o aviso de faixas juntadas |

## 8. Perguntas abertas

1. Texto da recusa e do aviso padrão: aguardam a Upp (rascunho, seções 4 e 5).
2. ~~Subir `versao_contrato` ou manter 1 com campo opcional? (fundação)~~ Respondida (João, 18/12; respostas, seção 5.3): campo opcional, sem subir; malformado é ignorado com log. Quem atualiza `contrato/`: o João, no HOR-5 (item 21).
3. ~~Como testar telas, já que o web não tem framework?~~ Respondida (João, 18/12): Playwright, como na etapa 4, com capturas no roteiro.
