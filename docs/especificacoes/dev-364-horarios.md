# DEV-364: Horários de atendimento (E4.6 e E4.7)

> Especificação. Só documentação, nenhum código. Base: o sistema antigo limpo (`$HOME\uppia-antigo`, somente leitura) como ponto de partida. Onde a base da v2 pode mudar, está marcado **a confirmar quando a base terminar**.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 1, rodadas 1 a 3). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seções 2 a 5), ainda **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

Cada agente tem os horários em que atende. Fora deles, o agente continua conversando, mas não transfere para a equipe sem aviso.

| Decisão | Fonte |
|---|---|
| Fuso fixo de Brasília (`America/Sao_Paulo`), sem campo de fuso na tela | Luciano, seção 1 |
| O horário é igual para todos os departamentos | Luciano, seção 1 |
| O horário mora no agente: mudar exige publicar, entra na versão | Time, seção 1 |
| Horário é obrigatório para publicar | Luciano, seção 1 (pendência bloqueante, ver 3) |
| O campo antigo "Horário de atendimento da equipe" sai, sem migração (v2 do zero, só clientes novos) | Time, seção 1 |
| Fora do horário, a transferência sem despedida é recusada **uma vez**; na 2ª tentativa transfere com o aviso padrão | Time, seção 1 |
| Borda: dentro = `[início, fim)` (às 18:00 em ponto já é fora) | Time, seção 1 |
| Sem horário cadastrado (agente antigo/rascunho): o agente atende sem aviso. A regra do antigo "sem faixas = sempre fora" **não se repete** | Seção 1 |

**PENDENTE:** o texto exato da recusa e do aviso padrão (rascunho, seções 4 e 5, aguardam a Upp).

## 2. Modelo de dados

Sem tabela nova. O horário é um campo da configuração do agente (`Agent.rascunho` e `AgentVersion.config`, ambos Json), igual ao antigo em 5d5ef71.

Proposta de forma (campo `horarios` em `ConfigAgente`):

```
horarios: {
  faixas: [ { dia: 0..6, inicio: "HH:MM", fim: "HH:MM" } ],   // 0 = domingo
  mensagemFora: string   // PENDENTE: ver pergunta 3
}
```

- Sem coluna de fuso (fixo). Sem migração: nada muda no `schema.prisma`. Se a base nova exigir coluna, será "próxima migração" (`docs/migracoes.md`), **a confirmar quando a base terminar**.
- Entra no `hash` do rascunho e da versão (assim "há alterações" e o histórico enxergam o horário).
- Sai: coluna `Tenant.horarioAtendimento` (`horario_atendimento`). Tratada em `dev-364-dados-empresa.md`.

## 3. API

Sem rota nova. O horário viaja no rascunho do agente.

| Rota (antigo) | Papéis | O que muda |
|---|---|---|
| `PATCH /agents/:id/draft` | CLIENTE_GESTOR (`ESCRITA`) | aceita `horarios`; erros de campo como hoje (`CAMPO_BLOQUEADO` se a política de campos bloquear) |
| `GET /agents/:id/validation` | quem lê o agente | devolve a pendência de horário |
| `POST /agents/:id/publish` | CLIENTE_GESTOR | falha com `PUBLICACAO_BLOQUEADA` se a pendência existir |

Validações (valores do antigo, **a confirmar quando a base terminar**):
- `inicio` e `fim` no formato `HH:MM`; `inicio < fim` (`faixaValida`); dia de 0 a 6.
- No máximo 28 faixas (`MAXIMO_FAIXAS`); faixas do mesmo dia não podem se sobrepor (**PENDENTE**: o antigo não checava; ver pergunta 2).
- Dia sem faixa = "sem atendimento" naquele dia.
- Pendência bloqueante `HORARIO_NAO_DEFINIDO` (nome proposto) quando não há nenhuma faixa. Etapa: a do horário. Vale para todos os departamentos.

## 4. Telas

Etapa de horários do editor (reaproveita `EtapaHorarios.tsx` de 5d5ef71, sem o campo Fuso).

| Estado | O que mostra |
|---|---|
| Vazio | dias da semana sem faixa; aviso de que o horário é obrigatório para publicar |
| Rascunho | faixas por dia, "Sem atendimento" por dia; marca "alterado, não publicado" |
| Publicado | igual, mais a versão em que entrou |
| Bloqueado | botão Publicar desabilitado com a pendência listada (sem horário) |

Mensagens: orientação de fora do expediente (rascunho, seção 2); recusa (seção 4); aviso padrão (seção 5). Mensagem de erro de faixa (início depois do fim, sobreposição): **PENDENTE**, sem texto aprovado.

## 5. Motor e contrato

**Manifesto:** campo opcional novo `horario` (faixas, sem fuso próprio), seguindo o padrão "só quando…" do `manifesto()` (`prompt-compiler.ts:436-470`). O `fuso` do manifesto continua fixo (`FUSO_FIXO`, `prompt-compiler.ts:120-121` e `:453`). Subir `versao_contrato` (hoje 1, `prompt-compiler.ts:439`) é decisão da fundação: **a confirmar quando a base terminar**, junto com `contrato/README.md` e `manifesto-exemplo.json`.

**Instruções do agente (compilador):**
- Reescrever `INSTRUCAO_HORARIO_ATENDIMENTO` (`prompt-compiler.ts:72-77`): hoje manda NÃO transferir; passa a usar o texto do rascunho, seção 3.
- Acrescentar a orientação de fora do expediente (rascunho, seção 2).

**Motor (Python):**
- Função nova dentro/fora de horário, borda `[início, fim)`, usando a hora de Brasília (`self._agora()`, `ferramentas.py:343`). Não repete `dentroDoHorario` do antigo (`painel/api/src/compartilhado/domain/horario.ts`).
- Ferramenta de transferência (`ferramentas.py`, entradas em :603-604, :613, :652): fora do horário e sem despedida na 1ª tentativa, recusa via `_recusa_local` (`:576-578`) com o texto da seção 4; na 2ª, transfere com o aviso padrão da seção 5.
- Contador próprio para essa recusa. Não reaproveitar `MAX_CORRECOES_POR_ACAO = 3` (`:107`), que só conta recusas do gateway (`:548-550`).
- Limite da despedida: `LIMITE_DESPEDIDA = 300` (`:89`). Se o aviso completo passar de 300, usa a versão sem horário (rascunho, seção 5).
- Teste do agente usa horário simulado (contrato C8 do plano): `entrada.agora` (`ferramentas.py:926-927`).
- `fora_horario` no webhook continua só rótulo (`atendimento.ts:68`; `processar-mensagem.use-case.ts:283`).

**De outras tasks:** E1 (departamentos: o horário é do agente, não do departamento), E5 (revisão e teste: mostra o horário e a pendência; C3 pendências por parte, C8 horário simulado). Contratos combinados: C2 (id do campo `horarios`), C3, C8.

## 6. Testes a escrever

Unidade (`painel/api`, vitest): `faixaValida`; limite de 28 faixas; pendência bloqueante sem faixa; compilador sem horário (nada no manifesto) e com horário; texto novo da instrução.
Unidade (`motor/tests`, pytest): borda 17:59 dentro, 18:00 fora; dia sem faixa; 1ª recusa e 2ª transferência; aviso de 300 caracteres e fallback sem horário; contador independente.
Integração (`*.integracao.spec.ts`): salvar rascunho com horário; publicar sem horário falha; publicar com horário entra na versão e muda o hash.
Tela: o web não tem framework de teste de tela (só `typecheck` e `build`). **PENDENTE** definir como cobrir (E5 / fundação); enquanto isso, roteiro manual por estado (vazio, rascunho, publicado, bloqueado).
`scripts/aceite`: caso de transferência fora do horário.

## 7. Arquivos do antigo que serão alterados

| Arquivo | Linhas | Mudança |
|---|---|---|
| `painel/api/src/modulos/agentes/domain/config-agente.ts` | `ConfigAgente`; `CAMPOS_PERMISSAO` 78-105 | campo `horarios` |
| `painel/api/src/modulos/agentes/domain/config-padrao.ts` | `configVazia()` | valor inicial |
| `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | 90, 113-116 | pendência, `faixaValida`, `etapaDoCampo` |
| `painel/api/src/modulos/perfis/domain/campos.ts` | 83 | `MAXIMO_FAIXAS` |
| `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | 72-77, 120-121, 436-470, 453 | instrução, manifesto |
| `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | 193-202 (`ETAPAS`) | nova etapa |
| `painel/web/.../EtapaHorarios.tsx` (de 5d5ef71) | arquivo | tela sem Fuso |
| `motor/` `ferramentas.py` | 65-68, 89-90, 343, 576-578, 603-652, 926-927 | recusa e aviso |
| `motor/` `tipos.py` | 124-260 | campo `horario` no manifesto |
| `contrato/README.md` (:131) e `manifesto-exemplo.json` (:27) | | documentar campo |

## 8. Perguntas abertas

1. Texto da recusa e do aviso padrão: aguardam aprovação da Upp (rascunho, seções 4 e 5).
2. Faixas sobrepostas no mesmo dia: bloquear ou juntar?
3. `mensagemFora` continua existindo, ou a orientação (rascunho, seção 2) a substitui? Não decidido.
4. Subir `versao_contrato` ou manter 1 com campo opcional? (fundação)
5. Como testar telas, já que o web não tem framework?
