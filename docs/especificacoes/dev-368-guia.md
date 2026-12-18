# DEV-368: Guia por tarefa com busca (E8.1)

> Especificação. Só documentação. Base: sistema antigo limpo (`$HOME\uppia-antigo`, somente leitura) como ponto de partida; **a confirmar quando a base terminar** onde a base puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5, decisão 7). Formato detalhado: `docs/mapeamentos/formato-guia.md` (branch `docs/joao-formato-guia`, ainda fora da `main`). Este arquivo **não traz o conteúdo do guia**: é **PENDENTE**.

## 1. Objetivo e decisões que valem

Guia curto, organizado por tarefa, com busca que leva ao passo, para o cliente e para a equipe Upp.

| Decisão | Fonte |
|---|---|
| A v2 tem **só o guia escrito, com busca**. O assistente de IA (E8.2) está **fora da v2** | Luciano, seção 5 (decisão 7) |
| O conteúdo final é escrito por último, com as telas estáveis | Plano E8.1 |
| Formato: título em pergunta, sinônimos, 3 a 6 passos, etapa, público, link "ir para a etapa" | `formato-guia.md`, seção 1 |
| Busca por tarefa: título, depois sinônimos, depois passos; leva ao passo; sem IA | `formato-guia.md`, seção 2 |
| Versões separadas: cliente e equipe Upp, mesmo formato | `formato-guia.md`, seção 4 |

**PENDENTE:** conteúdo (guias do cliente e da equipe); P15 (o guia abre já filtrado pela etapa atual? o guia da equipe repete as tarefas do cliente?); sinônimos reais; textos de "nada encontrado" e "ver todas as tarefas".

## 2. Modelo de dados

**Sem banco.** O guia é conteúdo estático do painel (arquivos no web), como no antigo (`_guias/cliente.ts`, `_guias/upp.ts`). Nenhuma migração.

Forma proposta da entrada (substitui `Guia{id,titulo,resumo,blocos}`, `_guias/tipos.ts`):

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

**Nenhuma.** Não há rota, papel nem erro de servidor. As duas páginas continuam sendo páginas do painel: cliente (todos os papéis do cliente, inclusive leitor) e equipe Upp (MASTER e UPP). A separação de público é por rota/layout, como hoje (`(app)/guias` e `(upp)/upp/guias`); **a confirmar quando a base terminar** (a base pode renomear as áreas).

## 4. Telas

Páginas `(app)/guias` e `(upp)/upp/guias`, e o Guia rápido no topo do editor.

| Estado | O que mostra |
|---|---|
| Vazio (sem busca) | lista de tarefas por etapa, em ordem do fluxo |
| Com busca | tarefas ordenadas por título > sinônimos > passos; o passo onde o termo apareceu fica destacado; link "ir para a etapa" |
| Nada encontrado | aviso e lista de tarefas, não tela vazia (texto **PENDENTE**) |
| Filtrado pela etapa | aberto no editor, mostra só as tarefas da etapa atual, com controle "ver todas" (P15, **PENDENTE**) |

Não há rascunho/publicado/bloqueado: o guia não é editável pelo usuário. A busca ignora maiúsculas e acentos (`dobrar`, reaproveitada). Mensagens: nenhuma consta no rascunho de textos; todas **PENDENTE**.

## 5. Motor e contrato

**Nenhuma mudança.** O guia não passa pelo manifesto nem pelas instruções do agente. Sem chamadas pagas: a busca é por texto, no navegador.

**De outras tasks:** cada dono (E1 a E6) revisa o passo a passo da própria tarefa e o conteúdo vem no fim; E7 (teste com pessoa não técnica) levanta os sinônimos reais; o editor precisa expor a etapa atual (registro de etapas da fundação, casca do editor com um dono só). Contratos: ids das etapas (C2, **a confirmar** com o registro de etapas).

## 6. Testes a escrever

Unidade (função de busca, puro): acerto no título vem antes de sinônimo e de passo; empate em ordem do fluxo; ignora acento e caixa; devolve o índice do passo achado; sem resultado devolve vazio; filtro por etapa e por público; busca do cliente nunca devolve tarefa da equipe, e o inverso.
Unidade (dados): toda entrada tem 3 a 6 passos, `etapa` existente no registro e público válido.
Tela: o web não tem framework de teste de tela; roteiro manual: busca leva ao passo, link "ir para a etapa" abre a etapa certa, tela estreita, estado de nada encontrado.

## 7. Arquivos do antigo que serão alterados

| Arquivo | Mudança |
|---|---|
| `painel/web/src/app/_guias/tipos.ts` | novo tipo `Tarefa` |
| `painel/web/src/app/_guias/cliente.ts` (9 guias, ~19 KB) | conteúdo refeito por tarefa, **por último** |
| `painel/web/src/app/_guias/upp.ts` (7 guias) | idem |
| `painel/web/src/app/_componentes/Guias.tsx` | `textoDoGuia` + `includes` (mostra o guia inteiro) vira busca por entrada com destaque do passo; reaproveita `dobrar`, índice lateral e estado "nada encontrado" |
| `painel/web/src/app/(app)/guias/page.tsx` | passa as tarefas do cliente |
| `painel/web/src/app/(upp)/upp/guias/page.tsx` | passa as da equipe |
| `painel/web/src/app/(app)/agentes/[id]/conteudo.tsx` (casca do editor) | botão Guia rápido no topo, filtrado pela etapa (se P15 confirmar) |
| `painel/web/src/app/_sessao/CascaCliente.tsx:16` e `EstruturaUpp.tsx:15` | só conferir o item de menu |

O caminho da pasta de sessão e o nome do editor: conferir na base nova (**a confirmar quando a base terminar**).

## 8. Perguntas abertas

1. P15: abrir já na tarefa da etapa atual? Guia da equipe = o do cliente mais as tarefas da Área da Upp?
2. Quem escreve o conteúdo final e quando (depois das telas estáveis)?
3. Identificadores das etapas do editor.
4. Textos de "nada encontrado" e "ver todas as tarefas".
5. A `formato-guia.md` ainda trata a decisão 7 como aberta e cita o assistente; ao entrar na `main`, ajustar para "assistente fora da v2".
