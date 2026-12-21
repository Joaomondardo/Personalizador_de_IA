# DEV-368: Guia por tarefa com busca (E8.1)

> Especificação. Só documentação. O guia do cliente é só web; o da equipe Upp vem da API desde 21/12 (seção 3). O ponto de partida é o web na `main`, depois da etapa 4 (linhas conferidas em 870dd44). **A confirmar quando a base terminar** onde a base puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5, decisão 7; seção 5.3, decisões do João de 18/12). Formato detalhado: `docs/mapeamentos/formato-guia.md` (na `main` desde 18/12, já com a decisão 7 fechada). Este arquivo **não traz o conteúdo do guia**: é **PENDENTE**.

## 1. Objetivo e decisões que valem

Guia curto, organizado por tarefa, com busca que leva ao passo, para o cliente e para a equipe Upp.

| Decisão | Fonte |
|---|---|
| A v2 tem **só o guia escrito, com busca**. O assistente de IA (E8.2) está **fora da v2** | Luciano, seção 5 (decisão 7) |
| O conteúdo final é escrito por último, com as telas estáveis | Plano E8.1 |
| Formato: título em pergunta, sinônimos, 3 a 6 passos, etapa, público, link "ir para a etapa" | `formato-guia.md`, seção 1 |
| Busca por tarefa: título, depois sinônimos, depois passos; leva ao passo; sem IA | `formato-guia.md`, seção 2 |
| Versões separadas: cliente e equipe Upp, mesmo formato | `formato-guia.md`, seção 4 |
| O guia **abre filtrado pela etapa atual**; o guia da Upp é **separado** (P15) | João, 18/12 (respostas, seção 5.3) |
| Testes de tela com Playwright, como na etapa 4, com capturas no roteiro | João, 18/12 (seção 5.3) |

**PENDENTE:** conteúdo (guias do cliente e da equipe); sinônimos reais; textos de "nada encontrado" e "ver todas as tarefas". A P15 foi respondida (João, 18/12).

## 2. Modelo de dados

**Sem banco.** O guia do cliente é conteúdo estático do painel (`painel/web/src/app/_guias/tarefas.ts`). O da equipe Upp é conteúdo estático da API (`painel/api/src/modulos/guias/domain/guia-upp.ts`), no mesmo formato. Nenhuma migração.

Forma proposta da entrada (substitui `Guia{id,titulo,resumo,blocos}`, `_guias/tipos.ts:9-13` na `main`):

```
Tarefa {
  id, titulo (pergunta), sinonimos: string[],
  passos: string[]   // 3 a 6
  etapa: IdDaEtapa,  // do registro de etapas do editor (PENDENTE: ids)
  publico: 'cliente' | 'upp',
  irParaEtapa: IdDaEtapa
}
```

Sai: `blocos` de cinco tipos (`p`, `titulo`, `passos`, `lista`, `aviso`). A conferência "passos entre 3 e 6, título com `?`" pode virar teste de unidade sobre os dados.

## 3. API

**Guia do cliente: nenhuma.** Não há rota, papel nem erro de servidor.

**Guia da equipe Upp (21/12): `GET /upp-guide`**, só para MASTER e UPP. Devolve `{ descricao, tarefas }`, com `Cache-Control: no-store`. Sem sessão, 401; conta de cliente ou pessoa da Upp sem acesso administrativo, 403. Motivo: o que fica no painel (HTML e JavaScript) qualquer pessoa baixa sem entrar, então o texto do guia da Upp só pode sair depois que a API confirma a conta (conferido em `e2e/guia-separado.spec.ts`).

As duas páginas continuam sendo páginas do painel: cliente (todos os papéis do cliente, inclusive leitor) e equipe Upp (MASTER e UPP). A separação de público é por rota/layout, como hoje (`(app)/guias` e `(upp)/upp/guias`); **a confirmar quando a base terminar** (a base pode renomear as áreas).

## 4. Telas

Páginas `(app)/guias` e `(upp)/upp/guias`, e o Guia rápido no topo do editor.

| Estado | O que mostra |
|---|---|
| Vazio (sem busca) | lista de tarefas por etapa, em ordem do fluxo |
| Com busca | tarefas ordenadas por título > sinônimos > passos; o passo onde o termo apareceu fica destacado; link "ir para a etapa" |
| Nada encontrado | aviso e lista de tarefas, não tela vazia (texto **PENDENTE**) |
| Filtrado pela etapa | aberto no editor, mostra só as tarefas da etapa atual, com controle "ver todas" (P15, João, 18/12) |

Não há rascunho/publicado/bloqueado: o guia não é editável pelo usuário. A busca ignora maiúsculas e acentos (`dobrar`, reaproveitada). Mensagens: nenhuma consta no rascunho de textos; todas **PENDENTE**.

## 5. Motor e contrato

**Nenhuma mudança.** O guia não passa pelo manifesto nem pelas instruções do agente. Sem chamadas pagas: a busca é por texto, no navegador.

**De outras tasks:** cada dono (E1 a E6) revisa o passo a passo da própria tarefa e o conteúdo vem no fim; E7 (teste com pessoa não técnica) levanta os sinônimos reais; o editor precisa expor a etapa atual (registro de etapas da fundação, casca do editor com um dono só). Contratos: ids das etapas (C2, **a confirmar** com o registro de etapas).

## 6. Testes a escrever

Unidade (função de busca, puro): acerto no título vem antes de sinônimo e de passo; empate em ordem do fluxo; ignora acento e caixa; devolve o índice do passo achado; sem resultado devolve vazio; filtro por etapa e por público; busca do cliente nunca devolve tarefa da equipe, e o inverso.
Unidade (dados): toda entrada tem 3 a 6 passos, `etapa` existente no registro e público válido.
Tela (Playwright, como na etapa 4, em `painel/web/e2e/`, com capturas no roteiro; João, 18/12): busca leva ao passo, link "ir para a etapa" abre a etapa certa, guia aberto já filtrado pela etapa atual, guia da Upp separado, tela estreita, estado de nada encontrado.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (web na `main` 870dd44, depois da etapa 4); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/web/src/app/_guias/tipos.ts` | `Guia` 9-13 (`blocos` l.13) | tipo `Tarefa` |
| (a) | `painel/web/src/app/_guias/cliente.ts` | arquivo (9 guias, 18.643 bytes) | conteúdo por tarefa, **por último** |
| (a) | `painel/web/src/app/_guias/upp.ts` | arquivo (7 guias, 11.432 bytes) | idem |
| (a) | `painel/web/src/app/_componentes/Guias.tsx` | `dobrar` 7, `textoDoGuia` 39, filtro com `includes` 59 | busca por entrada, com destaque do passo; reaproveita `dobrar` |
| (a) | `painel/web/src/app/(app)/guias/page.tsx` | arquivo | tarefas do cliente |
| (a) | `painel/web/src/app/(upp)/upp/guias/page.tsx` | arquivo | tarefas da equipe |
| (a) | `painel/web/src/app/(app)/agentes/[id]/conteudo.tsx` (casca do editor) | etapa atual em l.206 | Guia rápido no topo, filtrado pela etapa (P15, João, 18/12); linha exata do topo **a conferir** |
| (a) | `painel/web/src/app/_sessao/CascaCliente.tsx` | 15 | só conferir o item de menu |
| (a) | `painel/web/src/app/_sessao/EstruturaUpp.tsx` | 14 | idem |
| (c) | função de busca por tarefa (pura, testável) | | |

## 8. Perguntas abertas

1. ~~P15: abrir já na tarefa da etapa atual? Guia da equipe = o do cliente mais as tarefas da Área da Upp?~~ Respondida (João, 18/12; respostas, seção 5.3): abre filtrado pela etapa atual; o guia da Upp é separado.
2. Quem escreve o conteúdo final e quando (depois das telas estáveis)?
3. Identificadores das etapas do editor.
4. Textos de "nada encontrado" e "ver todas as tarefas".
5. ~~Ajustar a `formato-guia.md` para "assistente fora da v2".~~ Feito ao entrar na `main` (18/12).
