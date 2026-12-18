# Plano do João para a v2 do Personalizador de agentes

17/12/2026 · Entregáveis: E2 (DEV-362), E4 (DEV-364), E6 (DEV-366) e E8 (DEV-368)

Fontes:

- `docs/referencia/Personalizador_de_agentes_v2_mapeamento_e_tasks.pdf` (Ruda, 17/12). É o plano oficial e o "documento" citado aqui.
- `docs/referencia/feedback-consolidado-personalizador-upp.pdf` (Luciano, 17/12), chamado aqui de "feedback".
- Projeto antigo, somente leitura: `C:\Users\Admin\Projetos\uppia-antigo`. Foram lidos a `main` (migrações até a 0044), a tag `rodada-4-fechamento` e o histórico do git.

- `docs/referencia/painel_configuracao_ia_uppchannel.html`: o "painel do William" citado no documento do Ruda. É só referência visual e de fluxo. É um protótipo (dados no navegador, respostas simuladas, troca de visão de demonstração, dados de exemplo): **nenhum código dele é copiado** e ele não entra na fundação. O que ele mostra para as minhas tasks está na seção "Referência: painel do William".

Abreviações de caminho no projeto antigo:

| Abreviação | Caminho |
|---|---|
| `API/` | `painel/api/src/` |
| `WEB/` | `painel/web/src/app/` |
| `ED/` | `painel/web/src/app/(app)/agentes/[id]/_editor/` |

Nada aqui é decisão do Luciano. O que depende das 9 decisões do documento ou das perguntas da seção 6 está marcado como **PENDENTE**.

**Respostas do time em 17/12:**

- **T1:** o João monta a fundação. O plano dela está em `docs/fundacao.md`.
- **T4:** migrações numeradas em sequência (0001, 0002, 0003…). Antes de criar uma migração, atualizar a `main`; se duas colidirem, quem entrar por último renumera.
- **T5:** o atendimento segue como na `main` antiga. Fora do horário, o agente continua atendendo e não transfere. A E4.7 **não mexe no webhook**. Isso vale como **resposta provisória à P7**, até o Luciano confirmar.

---

## 1. Estrutura de pastas proposta

A fundação é compartilhada e ainda não foi combinado quem a monta, então esta estrutura é só uma proposta. Ela segue a do antigo: as mesmas camadas `domain/application/infrastructure/presentation` e o mesmo verificador de arquitetura (dependency-cruiser). Há duas mudanças para reduzir colisões entre as tasks: **um registro único das partes do agente** e o **compilador de instruções dividido por parte**.

> **PROPOSTA PARA O TIME:** `partes.ts`, o compilador dividido (`compilador/` e `partes/`) e o módulo `catalogo/`. Nenhum dos três foi combinado. O `catalogo/` pertence à E1 e aparece aqui só para mostrar onde os meus contratos se ligam.

```
Personalizador_de_IA/
├── painel/
│   ├── api/                           NestJS + Prisma
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── migrations/0001_inicial/   esquema limpo; depois, uma migração por entrega
│   │   ├── scripts/                   preparar-banco, seed, gerar-link-entrada (versão da rodada 4)
│   │   └── src/
│   │       ├── compartilhado/         kernel técnico; sessão e papéis da rodada 4
│   │       └── modulos/
│   │           ├── acesso/            entrada assinada, upp_role_grants, UPP_SEM_ACESSO (rodada 4)
│   │           ├── empresas/          razão social, nome fantasia, CNPJ (E4.11, E4.12)
│   │           ├── catalogo/          PROPOSTA PARA O TIME: agentes Upp por departamento (E1)
│   │           ├── perfis/            permissão e obrigatoriedade por campo (E1)
│   │           ├── agentes/           rascunho, versões, publicação, histórico (E6)
│   │           │   └── domain/
│   │           │       ├── partes.ts          PROPOSTA PARA O TIME: registro único das partes
│   │           │       ├── partes/            PROPOSTA PARA O TIME: uma pasta por parte: tipo, padrão, validação,
│   │           │       │   │                  resumo em texto simples e trecho das instruções
│   │           │       │   ├── quem-e/        E1 + E4.1
│   │           │       │   ├── tom/           E2
│   │           │       │   ├── identidade/    E4.2, E4.3
│   │           │       │   ├── respostas/     E4.4, E4.5
│   │           │       │   ├── horarios/      E4.6, E4.7
│   │           │       │   ├── habilidades/   E4.8, E4.9, E4.13
│   │           │       │   └── base/          E3
│   │           │       ├── compilador/        PROPOSTA PARA O TIME: junta os trechos na ordem; guarda VERSAO_FORMATO
│   │           │       └── historico/         diferença por parte (E6.2)
│   │           ├── sugestoes/         textos sugeridos a partir do tom (E2.2)
│   │           ├── conhecimento/      E3
│   │           ├── teste/             E5
│   │           ├── habilidades/, acoes/                catálogo e gateway de ações
│   │           ├── atendimento/, fila/, canais/, execucao/   webhook do UppChannel e envio
│   │           ├── provedores/        faixas de IA (E5.3), sem tela para o cliente
│   │           └── auditoria/, retencao/   só o que o agente precisa para rodar, sem tela
│   └── web/src/
│       ├── estilos/, componentes/     design system do antigo
│       └── app/
│           ├── (app)/agentes/                 Meus agentes (E7.1)
│           │   └── [id]/
│           │       ├── _etapas/               uma pasta por etapa, espelhando domain/partes
│           │       ├── historico/             E6.1
│           │       └── revisao/               E5.1
│           ├── (app)/empresa/                 E4.11
│           ├── (app)/guia/                    E8.1, cliente
│           ├── (upp)/upp/…                    catálogo, empresas, perfis, guia da equipe
│           └── _guias/                        conteúdo por tarefa e busca
├── motor/                             Python 3.12, mesma arquitetura; MOTOR_MODO=demonstracao
├── contrato/                          contrato painel ↔ motor e manifesto-exemplo.json
├── implantacao/                       scripts da rodada 4 (implantação em duas fases)
├── scripts/                           .env de desenvolvimento e testes de aceite
└── docs/
    ├── referencia/                    os dois PDFs
    ├── contratos/                     contratos entre tasks, depois de combinados
    ├── mapeamentos/                   E3.4, E7.4, E8.2
    └── plano-v2-joao.md
```

**Por que o registro único de partes (PROPOSTA PARA O TIME).** No antigo, quatro listas diferentes descrevem "as partes do agente":

- `ETAPAS` na web: `ED/vocabulario.ts:193`.
- `ETAPAS` na validação: `API/modulos/agentes/domain/services/validacao-publicacao.ts:14`. Esta tem `ia` e `revisao` e não tem `empresa`.
- `CAMPOS_PERMISSAO`, usada na comparação de versões: `API/modulos/agentes/domain/config-agente.ts:78`.
- A lista de campos do perfil: `API/modulos/perfis/domain/campos.ts`.

Juntá-las em `partes.ts` deixa o histórico (E6), as pendências (E1.4), a revisão final (E5.1) e o compilador falando das mesmas partes. A web recebe a mesma lista pela API ou por um JSON em `contrato/`.

**O que não vai para o repositório novo:**

- As 44 migrações.
- Os módulos `precos/`, `tempo-real/` (avaliar se o teste precisa) e as telas de Conversas, Atividade, Auditoria e Ambiente.
- `ENTRADA_SEM_ASSINATURA` e o id fixo da conta Upp `df436025-…`, que fica em `0006_conta_upp_uuid` e em `seed-dados.mjs:14`.
- O campo `quandoUsar` por compatibilidade, o `.claude/agents`, a pasta `agents/`, o changelog e os documentos de rodada.

---

## 2. Minhas tasks: origem, setor e bloqueios

Legenda da coluna "Situação":

- **Livre:** dá para fazer assim que a fundação existir.
- **Depende:** precisa de contrato de outra pessoa ou de uma pergunta da seção 6.
- **Bloqueada:** depende de uma das 9 decisões do documento.

### E2 · DEV-362 Tom de fala

| Task | Setor | Vem do antigo | O que é novo | Situação |
|---|---|---|---|---|
| **E2.1** Tela de tom | Frontend | `ED/EtapasTexto.tsx`: `EtapaTom()` (l.96) e prévia (l.86). `ED/vocabulario.ts:266-299`: `TONS` com 6 estilos (profissional, próximo, formal, consultivo, técnico, descontraído), `ROTULO_TOM`, `DESCRICAO_TOM`, `FORMATOS`, `EXEMPLO_FORMATO`. Componentes `Segmentado`, `Campo` e `Alerta` do design system. | Sai o campo livre "Exemplo de resposta" (`tom.exemplo`). No lugar entra um exemplo só de leitura, gerado pela E2.2, que muda junto com o tom. A tela fica como etapa central do fluxo, na posição que o documento indica (etapa 3). | **Livre.** Pergunta P1 (manter os 6 tons ou só os 3 citados) e P2 (o que fazer com "Formato" e "Notas de tom"). |
| **E2.2** Sugestões a partir do tom | Backend | Textos de cada tom no compilador: `API/modulos/agentes/domain/services/prompt-compiler.ts:123` (`TOM`). Padrão `proximo` em `API/modulos/agentes/domain/config-padrao.ts:11`. Os estilos existem só como constantes, repetidas em três lugares (web, `perfis/domain/campos.ts:29` e compilador); na v2 viram uma lista só. | Serviço `sugerir(tom, departamento, nomeDoAgente, nomeFantasia)` que devolve `{exemplo, saudacao, encerramento, apresentacao}`. Recomendo textos prontos, com marcadores `{{nome}}` e `{{empresa}}`: sem custo, previsíveis e testáveis. Gerar por IA seria chamada paga. **Proposta:** começar com textos só por tom (um conjunto por estilo) e separar por departamento depois, quando a E1.1 tiver a lista. O parâmetro `departamento` já entra no serviço, mas fica sem efeito na primeira versão. | **Livre** na primeira versão, só por tom. Os textos têm de ser escritos pela Upp (P16); até lá ficam marcados como **PENDENTE**. A separação por departamento **depende** da E1.1 (decisão 1). |

### E4 · DEV-364 Identidade, mensagens e horários

| Task | Setor | Vem do antigo | O que é novo | Situação |
|---|---|---|---|---|
| **E4.1** "Quem é o agente" | Frontend | Objetivo dentro da etapa Identidade e `EtapaComportamento()` (l.213), ambos em `ED/EtapasTexto.tsx`. `SUGESTOES_OBJETIVO`, `MODELOS_COMPORTAMENTO` e `LIMITE_PADRAO` (objetivo 5000, comportamento 4000) em `ED/vocabulario.ts`. Componente `BloqueadoPelaUpp`. | Departamento e função só para leitura, como "Base configurada pela Upp". O objetivo é escolhido entre os permitidos, cada um com perguntas-guia e exemplos. Saem os campos de 5.000 e 4.000 caracteres e a etapa Comportamento. | **Depende** do contrato da E1.1 (decisão 1). Nome da etapa em aberto no documento. Pergunta P17. |
| **E4.2** Identidade | Frontend | `EtapaIdentidade()` em `ED/EtapasTexto.tsx:9`: nome, "assinar a conversa" e prévia da assinatura (l.48). Para recuperar a tela de saudação e encerramento, ver o commit `5d5ef71` (antes da migração 0017), que tinha os campos e a prévia em bolha. Limpeza do nome em `API/compartilhado/domain/assinatura.ts`. | Campos saudação e encerramento já preenchidos pela E2.2, com o botão "voltar à sugestão". | **Livre** depois da E2.2. Perguntas P3, P5 e P6. |
| **E4.3** Saudação e encerramento no agente e no motor | Backend | Formato anterior em `config-agente.ts`, no commit `5d5ef71`: `identidade: {nome, apresentacao, saudacao, encerramento}`, limite de 300 caracteres. Linhas "Saudação ao iniciar a conversa:" e "Encerramento:" no bloco Identidade do compilador antigo (cerca da l.216). Removidos no commit `8da2381` (11/12), com o motivo "o agente cumprimenta e se despede pelo tom, objetivo e comportamento". | Campos na configuração e no registro de partes, trecho das instruções, resumo e diferença para o histórico. Se a decisão for mensagem fixa, a saudação é enviada pelo sistema; ver P3. Precisa conversar com a habilidade "concluir atendimento", que no antigo tem despedida própria (`API/modulos/acoes/`, pendência 4.5). | **Livre** na forma literal do documento: o motor recebe os textos nas instruções. P3 pode mudar o comportamento. |
| **E4.4** Respostas padrão | Frontend | `ED/EtapaRegras.tsx`: interruptores de conduta (l.10-25) e "Outras regras" (`regras.cliente`, l.44). Catálogo de 6 regras em `API/compartilhado/domain/regras-conduta.ts`. Para recuperar a tela, ver `EtapaRespostas` em `5d5ef71`, com as listas "Temas a evitar" e "Informações a mencionar", removidas pela migração 0021. Observação: não existe nada chamado "respostas padrão" no histórico; o equivalente é `respostas.temasEvitar` e `respostas.informacoesMencionar`. | Os temas a evitar viram transferência para uma pessoa. O aviso de conflito aparece na hora de salvar (vem da E4.5). Uma etapa só, junto das regras. | **Bloqueada** pela decisão 9. Perguntas P8 e P9. |
| **E4.5** Validação de regras conflitantes | Backend | Nada detecta conflito hoje. A base é a validação antes de publicar: `validacao-publicacao.ts` e `API/modulos/agentes/application/services/avaliador-agente.ts`. | Módulo de conferência que roda ao salvar a parte e devolve `{codigo, mensagem simples, partes envolvidas, bloqueia}`. Para a decisão 9, levo uma lista inicial de conflitos detectáveis sem IA: o mesmo tema em "evitar" e em "mencionar"; tema a evitar sem transferência ligada ou sem destino; regra livre que contradiz uma conduta ligada; tema a evitar igual ao objetivo escolhido. | **Bloqueada** pela decisão 9. |
| **E4.6** Horários | Frontend | Para recuperar a tela, ver `ED/EtapaHorarios.tsx` em `5d5ef71` (removido em `203aa7a`, migração 0019): fuso, faixas por dia, várias faixas por dia com `type="time"` e a opção "Sem atendimento". Hoje existe só o campo livre "Horário de atendimento da equipe", em `WEB/_componentes/FormularioDadosEmpresa.tsx:182`. | Horário por agente, com dias, faixas e mensagem fora do expediente. É obrigatório conforme o mapa da E1.4. | **Livre**, com a resposta provisória à P7 (o agente segue atendendo e não transfere). A obrigatoriedade está **bloqueada** pela decisão 2; a tela não está. |
| **E4.7** Horários no motor | Backend | `dentroDoHorario({fuso, faixas}, instante)` em `API/compartilhado/domain/horario.ts`, no commit `5d5ef71`. A faixa vale como intervalo [início, fim) e, sem faixas, o agente fica **sempre fora**, o que não pode se repetir. `decidirForaDoHorario` ficava em `API/modulos/atendimento/domain/services/decisao-pos-execucao.ts`. O ponto de corte era `atender()` em `processar-mensagem.use-case.ts`, logo depois do teste de mensagem não textual (l.137 da `main`). A categoria `fora_horario` ainda existe em `atendimento/domain/atendimento.ts:68`. O teste tem `horarioSimulado`/`agoraSimulado` em `API/modulos/teste/application/use-cases/enviar-mensagem-teste.use-case.ts`. O fuso hoje é fixo (`FUSO_FIXO`, `prompt-compiler.ts:452`). | Horário estruturado por agente (dias, faixas e mensagem fora do expediente), **sem mexer no webhook** (resposta do time à T5). Segue o modelo da `main` antiga: "fora do horário o agente segue atendendo e não transfere" (commit `94637d7`, migração 0038, `INSTRUCAO_HORARIO_ATENDIMENTO` em `prompt-compiler.ts:76`). O painel calcula se o momento está dentro ou fora do horário e manda isso, com a mensagem fora do expediente, no bloco de informações atuais que já acompanha cada mensagem (`montarDadosEmpresaDoPrompt`, `prompt-compiler.ts:499`). O corte antigo em `atender()` e a função `decidirForaDoHorario` **não voltam**. Horário vazio, por enquanto: sem restrição, como acontece hoje quando o texto do horário está em branco. | **Livre**, com a resposta provisória à P7. Obrigatoriedade **bloqueada** pela decisão 2. Se o Luciano escolher a opção (a) da P7, a task volta a mexer no atendimento. |
| **E4.8** Habilidades com sim ou não | Frontend | Etapa do editor: `ED/EtapaHabilidades.tsx:79` e `ED/AcoesHabilidades.tsx` (`BlocoAcao`, l.1087). Tela do menu: `WEB/(app)/habilidades/` (`HabilidadesEmpresa.tsx`, `HabilidadesGlobais.tsx`), com o link em `WEB/_sessao/CascaCliente.tsx:14`. | Um lugar só. Recomendo a etapa "O que o agente faz" no editor; a tela do menu sai para o cliente e o catálogo global fica na Área da Upp. Aparecem só as habilidades liberadas pelo perfil. Ligar uma habilidade já deixa a configuração pronta, sem passar por Comportamento. | **Depende** do contrato da E1.1 (habilidades permitidas e configuração padrão). Qual lugar fica está em aberto no documento; ver P10. |
| **E4.9** Habilidade ligada configura o comportamento | Backend | `API/compartilhado/domain/config-acoes.ts` (`HABILIDADES_POR_ACAO` l.134, schemas l.228-324, `pendenciaDeConfigAcao` l.434). No compilador: `USO_HABILIDADE` (l.144), `usoDaHabilidade` (l.350), `detalhesDaHabilidade` (l.304), `textoHabilidades` (l.356). Catálogo `Skill`/`TenantSkill` (`schema.prisma:423`, `:707`). Descrição das ferramentas no motor: `motor/motor/application/ferramentas.py:130`. **Correção ao ponto 2 da sua lista:** o "quando usar" não está ativo. O zod ainda aceita o campo (l.180, 199, 256), mas as conversões o descartam (l.88, 116, 128); a migração 0032 o tirou do banco e `contrato/README.md:501` diz que ele "não tem efeito". Serve como lugar para o texto pronto por habilidade, não como comportamento que já existe. | Ao ligar uma habilidade, o back aplica a configuração padrão do perfil (destino da transferência etc.) e o texto de uso pronto. Há uma pendência se faltar algo que só a Upp configura. | **Depende** da E1.1. A lista de habilidades depende da décima decisão (habilidades de escrita no UppChannel ficam fora). |
| **E4.10** Pesquisa de satisfação como opção explicada | Frontend | "Pesquisa de satisfação ao concluir" em `ED/AcoesHabilidades.tsx:459-488` (`OPCOES_CSAT`). Padrão do lado web em `ED/acoes.ts:35` (`CSAT_PADRAO`). | Fica desligada e recolhida, com explicação do que é e quando usar. | **Livre** para o mecanismo. O texto da explicação vem da Upp (P11). |
| **E4.11** Dados cadastrais da empresa | Frontend | `WEB/_componentes/FormularioDadosEmpresa.tsx` (nome, setor, produtos, diferenciais, público, horário), `ED/SobreAEmpresa.tsx`, `WEB/(upp)/upp/empresas/[id]/conteudo.tsx`, `WEB/_api/empresas.ts`. | Razão social, nome fantasia e CNPJ (conferindo os dígitos). Sai "Produtos e serviços". | **Livre** para os 3 campos. A retirada de produtos espera a E3 ter o lugar novo (T8). CNPJA **bloqueada** pela decisão 5. Pergunta P12. |
| **E4.12** Dados cadastrais e CNPJA | Backend | `model Tenant` em `painel/api/prisma/schema.prisma:64-101`. `API/modulos/empresas/` (`alterar-dados-empresa.use-case.ts`, `domain/services/regras-empresa.ts`, `presentation/schemas/empresas.schema.ts`). Entrada nas instruções por `montarDadosEmpresaDoPrompt` (`prompt-compiler.ts:499-518`). | Colunas `razao_social`, `nome_fantasia` e `cnpj`, sem `produtos`. CNPJA atrás de uma porta, com adaptador de demonstração, e só depois da decisão 5. | **Livre** sem CNPJA. CNPJA **bloqueada** pela decisão 5. |
| **E4.13** Pesquisa desligada por padrão | Backend | `CSAT_PADRAO = 'INTERACTION_ONLY'` em `config-acoes.ts:170`. `config.csat ?? CSAT_PADRAO` em `API/modulos/acoes/domain/services/regras-acao.ts:205`. Envio ao UppChannel como `csatSurveyRule` em `API/modulos/canais/infrastructure/adapters/uppchannel/mapeamento-uppchannel.ts:117-121`. | Padrão `NEVER` no código e no seed. O valor já existe em `REGRAS_CSAT = ['INTERACTION_ONLY', 'ALWAYS', 'NEVER']` (`config-acoes.ts:168`). **Anotação:** o efeito real no UppChannel (nenhuma pesquisa enviada ao concluir) só se confirma com token real, fora do modo demonstração. | **Livre.** |

### E6 · DEV-366 Histórico e restauração

| Task | Setor | Vem do antigo | O que é novo | Situação |
|---|---|---|---|---|
| **E6.1** Histórico por parte do agente | Frontend | `WEB/(app)/agentes/[id]/versoes/page.tsx` e `conteudo.tsx` (`VerVersao`, `ModalComparar`, confirmação de restaurar, `Alerta` de restauração parcial). `ED/vocabulario.ts`: `ROTULO_CAMPO`, `descreverValor` e `diferencasLocais` (l.367). Diferença mostrada antes de publicar: `WEB/(app)/agentes/[id]/_componentes/ModalPublicar.tsx:78`. | Linha do tempo agrupada pelas partes do registro único, com frases simples ("Tom: de Formal para Próximo") e "voltar a esta versão" com um clique. A mesma função de resumo serve para a revisão final da E5.1. | Estrutura **livre**; agrupamento e exibição finais **bloqueados** pela decisão 8. A parte da base **depende** da E3. Pergunta P13. |
| **E6.2** Diferença por parte | Backend | `API/modulos/agentes/domain/services/comparar-configs.ts`: hoje compara campo a campo por `CAMPOS_PERMISSAO`, sem ordem de etapa, e na base só compara o par base + revisão. `consultar-versoes.use-case.ts` (`comparar`, l.76), `restaurar-versao.use-case.ts`, `domain/services/config-versao.ts` e `domain/hash.ts`. Modelos `AgentVersion` (`schema.prisma:225`) e `DraftRevision` (`:251`). Rotas em `presentation/controllers/agentes.controller.ts:163-191`. | `GET /agentes/:id/versoes/comparar` devolve `[{parte, mudancas: [{campo, rotulo, de, para, resumo}]}]` na ordem do fluxo. Restaurar continua gerando um rascunho e não restaura campo oculto nem somente leitura para o cliente (como no antigo). **Atenção:** o comentário de `restaurar-versao.use-case.ts` diz "o teste volta a ser exigido", mas `publicar-agente.use-case.ts` não exige teste; restaurar só apaga o selo de teste válido (l.108). | Estrutura **livre**; agrupamento **bloqueado** pela decisão 8. A exigência de teste depois de restaurar **depende** de P14. |

### E8 · DEV-368 Guia rápido

| Task | Setor | Vem do antigo | O que é novo | Situação |
|---|---|---|---|---|
| **E8.1** Guia por tarefa com busca | Frontend | Páginas `WEB/(app)/guias/page.tsx` e `WEB/(upp)/upp/guias/page.tsx`. Tipos em `WEB/_guias/tipos.ts`. Conteúdo em `WEB/_guias/cliente.ts` (9 guias, cerca de 19 KB) e `WEB/_guias/upp.ts` (7 guias). Componente `WEB/_componentes/Guias.tsx`: a busca junta o guia inteiro e usa `includes`, então mostra o guia todo e não leva ao trecho. Quase todo o conteúdo antigo descreve o que "não entra" (criar agente, limite de vagas, provedores). | Uma entrada por tarefa: título em forma de pergunta, sinônimos, 3 a 6 passos e um link "ir para a etapa". A busca procura por tarefa, ordena por relevância (título, depois sinônimos, depois passos) e leva ao passo encontrado. O guia abre no topo do editor já filtrado pela etapa atual. Uma versão para o cliente e outra para a equipe Upp. | Mecanismo e formato **livres**. Escopo, fontes e conteúdo **bloqueados** pela decisão 7. O conteúdo se escreve no fim, quando as telas estiverem prontas. Pergunta P15. |
| **E8.2** Mapear o assistente de IA | Backend (mapeamento) | Não há nada pronto. Pode servir de base: a busca da base de conhecimento (`motor/motor/application/busca_base.py`, `consultar_base.py`) e o modo demonstração do motor. | Só um documento, `docs/mapeamentos/assistente-ia.md`, com escopo, fonte (o guia), como evitar que ele invente funções (ponto 12 do feedback), custo e riscos. Não se constrói na v2 sem decisão. | O mapeamento é **livre** e serve de insumo para a decisão 7. Construir está **bloqueado**. |

### Referência: painel do William

O que o protótipo `docs/referencia/painel_configuracao_ia_uppchannel.html` mostra para as minhas tasks. Serve de modelo de tela e de fluxo; os textos e os dados dele não são oficiais.

| Entregável | O que o painel mostra | Como uso |
|---|---|---|
| **E2** Tom | **Três tons:** Próximo, Formal e Técnico. | Referência para a P1 (o antigo tem 6 estilos). Os textos de exemplo do painel não são oficiais: os da E2.2 continuam **PENDENTES** até a Upp escrever. |
| **E4** Identidade e horários | Identidade com saudação e encerramento. Horários com dias, "Abre às", "Fecha às" e "Mensagem fora do expediente". | Referência de campos e de tela para E4.2 e E4.6. Ver as duas divergências abaixo. |
| **E6** Histórico | Lista de versões, com a versão "No ar" marcada. "O que mudou", com antes e depois. Botão "Usar como rascunho": a versão vira rascunho, precisa ser testada e publicada, e as áreas bloqueadas pela Upp não voltam. | Modelo para E6.1 e E6.2. Bate com o antigo em dois pontos: restaurar gera um rascunho e não devolve o que o cliente não pode editar. "Precisa testar" reforça a P14. |
| **E8** Guia | Guia do cliente em **quatro passos**: mudar, testar, publicar e voltar atrás. Há também um guia da equipe Upp, separado. | Modelo de tamanho e de ordem para a E8.1. O conteúdo final continua dependendo da decisão 7. |

**Divergências entre o painel e o que está combinado:**

1. **Fora do horário.** No painel, o agente responde **só com a mensagem fixa** de fora do expediente. É a opção (a) da P7, contrária à resposta provisória do time (T5), em que o agente segue atendendo e não transfere. Fica a resposta provisória até o Luciano decidir; a divergência está registrada na P7 de `docs/perguntas-prioritarias.md`.
2. **Formato do horário.** O painel tem **um único horário para todos os dias** marcados (abre às, fecha às). O antigo, até 11/12, tinha **faixas por dia**, com mais de uma faixa no mesmo dia. A escolha muda o formato guardado na E4.7 e a tela da E4.6; entra na P7.

---

## 3. O que preciso receber de E1, E3, E5 e E7

São formatos propostos para combinar com cada pessoa, não para eu construir.

### De E1 (perfis e catálogo)

**C1. Agente do catálogo** (E1.1). Vem junto em `GET /agentes/:id` ou numa rota própria:

```ts
{
  departamento: { id: string; nome: string };        // PENDENTE: decisão 1
  funcao: string;                                     // texto da Upp, só leitura
  objetivosPermitidos: Array<{
    id: string; titulo: string; descricao: string;
    perguntasGuia: string[]; exemplos: string[];
  }>;
  campos: Record<IdCampo, { nivel: 'oculto' | 'leitura' | 'edicao'; obrigatorio: boolean; limite?: number }>;
  habilidadesPermitidas: ChaveHabilidade[];
  configPadraoHabilidades: Record<ChaveHabilidade, ConfigAcao>; // destino da transferência etc.
  baseConfiguradaPelaUpp: string[];   // o que aparece como "Base configurada pela Upp"
}
```

**C2. Ids dos campos.** Uma lista combinada que vale para todos, que proponho morar em `partes.ts`. Meus campos:

- `tom.preset`, `tom.exemplo` (só leitura)
- `identidade.nome`, `identidade.assinar`, `identidade.saudacao`, `identidade.encerramento`
- `respostas.temasEvitar`, `respostas.informacoesMencionar`, `regras.conduta`, `regras.cliente`
- `horarios.fuso`, `horarios.faixas`, `horarios.mensagemFora`
- `habilidades.ativas`

**C3. Obrigatoriedade** (E1.4). A E1.4 diz *o que* é obrigatório em cada agente; cada parte diz *se está preenchida*. Cada parte expõe:

```ts
pendencias(config, campos) → Array<{ parte: IdParte; campo: IdCampo; codigo: string; mensagem: string; bloqueia: boolean }>
```

O validador da E1.4 junta as pendências de todas as partes. Assim, "horário obrigatório para vendas" fica no mapa da E1 e a conferência das faixas fica comigo.

**C4. Empresas na Área da Upp** (E1.2). Uma tela só para razão social, nome fantasia, CNPJ, agentes liberados e webhook. Combinar se a E1.2 usa os campos e as rotas da E4.12 em vez de criar outros.

### De E3 (base de conhecimento)

**C5. Diferença da base entre duas versões**, para o histórico (E6). Pela API do módulo:

```ts
descreverMudancas(revisoesAntes, revisoesDepois) → Array<{ base: string; item: string; tipo: 'adicionado' | 'removido' | 'alterado' }>
```

Na versão, o agente guarda só o par base + revisão, e eu não leio as tabelas da base diretamente.

**C6. Produtos e serviços.** A E3 cria o pedido de produtos e serviços na base antes de eu tirar o campo da empresa (E4.11), para o conteúdo não ficar sem lugar.

**C7. Resumo da parte "base"** no mesmo formato de C3, para a revisão final e o histórico.

### De E5 (teste e IA)

**C8. Teste usa as minhas partes.**

- O chat de teste compila o rascunho com saudação, encerramento, respostas padrão e horários.
- O chat aceita um horário simulado (`agoraSimulado`), como no antigo, para mostrar a mensagem fora do expediente.
- Os meus campos entram no hash que invalida o teste (`hash.ts`, `identidadeDeComportamento`).

**C9. Publicar e restaurar.**

- A E5 define se publicar exige teste (P14). Eu só preciso saber se restaurar deve zerar o teste válido e bloquear a publicação.
- Preciso receber `testeValido` e a lista de pendências no mesmo formato de C3.

**C10. Revisão final** (E5.1). A revisão consome a função `resumo(parte, config)` de cada parte, a mesma do histórico. Eu entrego a das minhas partes.

**C11. Padrões da Upp.** Se IA e formatação saírem da tela do cliente (E5.2, E5.4), alguém precisa preencher os padrões da Upp. No antigo, `FORMATACAO_MODELO_OBRIGATORIO` (`avaliador-agente.ts:118`) bloqueia a publicação sem modelo de formatação. Preciso saber quem garante esses padrões para não aparecer ao cliente uma pendência que ele não consegue resolver.

### De E7 (autonomia)

**C12. Textos.** Um glossário curto do que pode e do que não pode aparecer na tela (sem tokens, temperatura, provedor ou webhook; sempre UppChannel), para eu escrever as minhas telas já assim. A E7.2 revisa no fim.

**C13. Teste com pessoa não técnica** (E7.5). O roteiro inclui as minhas etapas, e eu recebo onde a pessoa travou, para ajustar tom, identidade, respostas, horários, habilidades, histórico e guia.

**C14. Voz** (E7.4). Se o ElevenLabs entrar, saudação, encerramento e mensagem fora do expediente também viram áudio. Basta eu saber o formato.

---

## 4. Onde as tasks colidem nos mesmos arquivos

| Arquivo ou área no antigo | Quem mexe | Proposta |
|---|---|---|
| `API/modulos/agentes/domain/services/prompt-compiler.ts`: um arquivo só monta todas as instruções (`compilarPrompt`, l.520) | E1 (regras protegidas, função, objetivo), E2, E4 (identidade, respostas, horários, habilidades, empresa), E3 (consulta à base), E5 (manifesto de IA e formatação) | PROPOSTA PARA O TIME: dividir em `compilador/`. Cada parte devolve o seu trecho e um arquivo só define a ordem e o `VERSAO_FORMATO`. Mudar o texto fixo continua exigindo subir a versão; quem sobe a versão precisa ser combinado. |
| Registro de etapas: `ED/vocabulario.ts`, `ETAPAS` em `validacao-publicacao.ts`, `CAMPOS_PERMISSAO` em `config-agente.ts` e `perfis/domain/campos.ts` | Todos | PROPOSTA PARA O TIME: `partes.ts` como fonte única, editado por PRs pequenos de um dono combinado. |
| `config-agente.ts` e `config-padrao.ts`, com o tipo e o padrão do agente inteiro | Todos | Um tipo e um padrão por parte; `config-agente.ts` só junta. |
| `validacao-publicacao.ts` e `avaliador-agente.ts` (pendências) | E1.4, E3, E4, E5 | Contrato C3: cada parte com suas pendências; a E1.4 junta. |
| Editor: `WEB/(app)/agentes/[id]/conteudo.tsx` (navegação l.431-474, `switch` por etapa l.558-576) | E4.1, E2.1, E3.1, E4.x, E5.1 (teste e revisão), E6 (link do histórico), E8 (guia no topo) | Uma pasta por etapa em `_etapas/`. A casca do editor tem um dono só e recebe as etapas pelo registro. |
| `painel/api/prisma/schema.prisma` e as migrações | Todos | Uma migração por entrega depois da `0001_inicial`, com nome combinado, para não haver duas `0002`. |
| `API/modulos/atendimento/application/use-cases/processar-mensagem.use-case.ts` | E4.3 (só se a saudação for mensagem fixa, P3) | Pela resposta à T5, o atendimento fica como na `main` antiga e a E4.7 não mexe aqui. |
| `API/modulos/teste/…/enviar-mensagem-teste.use-case.ts` | E5, E4.7 (horário simulado) | Contrato C8. |
| `API/compartilhado/domain/config-acoes.ts` e `API/modulos/acoes/domain/services/regras-acao.ts` | E4.9, E4.13, quem ficar com ações e UppChannel | Mexo só nos padrões e na configuração aplicada ao ligar a habilidade. |
| `painel/api/scripts/lib/seed-dados.mjs` (dados iniciais) | E1 (catálogo), E2 (tom padrão), E4.13 (sem pesquisa), E3 | Um arquivo de seed por área. Nenhum texto inventado: o que não foi decidido fica marcado como **PENDENTE**. |
| Módulo `empresas/` e a tela de Empresas da Upp | E4.11, E4.12, E1.2 | Contrato C4. |
| `WEB/_guias/*` | E8 (mecanismo e conteúdo) e todos (o assunto) | Cada dono revisa o passo a passo da própria tarefa antes da entrega. |
| `ModalPublicar.tsx` e a revisão final | E5.1, E6 | Contrato C10: a mesma função de resumo. |
| `domain/hash.ts` (o que invalida o teste) | Todos que criam campo | Todo campo novo entra no hash; um teste automático confere. |

---

## 5. Ordem de trabalho

Tudo o que é código depende da fundação (esquema limpo, painel, motor e segurança da rodada 4). O João monta a fundação (resposta à T1), conforme `docs/fundacao.md`; as tasks abaixo entram depois, em cima dela.

**Etapa 0: sem fundação, só documento**

1. Combinar os contratos da seção 3 com E1, E3, E5 e E7 e gravá-los em `docs/contratos/`.
2. E8.2: mapeamento do assistente de IA, como insumo para a decisão 7.
3. Lista inicial de conflitos de regras (E4.5) e proposta de agrupamento do histórico (E6), para levar às decisões 9 e 8.

**Etapa 1: livre, assim que a fundação existir**

4. E4.13: pesquisa desligada por padrão (`NEVER`). O efeito no UppChannel se confirma depois, com token real.
5. E4.3: saudação e encerramento na configuração, nas instruções, no hash e no resumo.
6. E2.1: tela de tom, sem o campo livre de exemplo.
7. E2.2: mecanismo de sugestões só por tom, com os textos marcados como **PENDENTE**.
8. E4.2: tela de identidade com as sugestões.
9. E6.2 e E6.1: diferença e histórico por parte, com o agrupamento provisório pelas etapas da v2.
10. E4.12 e E4.11: razão social, nome fantasia e CNPJ, sem CNPJA.
11. E4.10: pesquisa como opção explicada (o mecanismo; o texto vem da Upp).
12. E8.1: formato do guia por tarefa e busca, com 2 ou 3 tarefas de exemplo.

**Etapa 2: depende de contrato ou de resposta**

13. E4.8 e E4.9: habilidades, quando o contrato C1 da E1.1 existir.
14. E4.1: "Quem é o agente", quando houver C1 e a decisão 1.
15. E4.6 e E4.7: horários, com a resposta provisória à P7 (sem mexer no webhook). A obrigatoriedade entra quando houver a decisão 2.
16. Parte "base" do histórico, quando houver o contrato C5 da E3.
17. Retirar "Produtos e serviços" da empresa, quando a E3 tiver o lugar novo (C6).

**Etapa 3: bloqueado pelas 9 decisões**

18. E4.4 e E4.5: respostas padrão e conflitos (decisão 9).
19. Ajuste final do histórico (decisão 8).
20. CNPJA (decisão 5).
21. Conteúdo final do guia do cliente e da equipe Upp (decisão 7), escrito por último, quando as telas estiverem estáveis.

---

## 6. Perguntas além das 9 do documento

### Para o Luciano

| # | Pergunta | Trava |
|---|---|---|
| P1 | A tela de tom atual tem **6** estilos (profissional, próximo, formal, consultivo, técnico, descontraído). O documento fala em "formal, próximo ou técnico" e também em "manter a tela atual". Ficam os 6 ou só 3? | E2.1, E2.2 |
| P2 | Na tela de tom também há "Formato das respostas" e "Notas de tom" (texto livre). Ficam? "Formato" se sobrepõe à escolha simples de formatação da E5.4 ("mensagens curtas ou longas"). | E2.1, E5.4 |
| P3 | A saudação e o encerramento são enviados **exatamente** como o cliente escreveu (mensagem fixa do sistema) ou servem de orientação para o agente? A saudação vale só na primeira mensagem da conversa? O encerramento vale só quando o agente conclui o atendimento? | E4.3, E4.7 |
| P4 | A saudação é obrigatória para publicar? No antigo era (`SAUDACAO_OBRIGATORIA`). Entra no mapa da decisão 2. | E4.3, E1.4 |
| P5 | A E2.2 cita também a "apresentação", mas a identidade (E4.2) só tem nome, saudação e encerramento. A apresentação é um quarto campo ou faz parte da saudação? | E2.2, E4.2 |
| P6 | Se o cliente edita a saudação e depois troca o tom, o sistema substitui o texto, pergunta antes ou mantém o que ele escreveu? | E4.2 |
| P7 | **Fora do horário, o que o agente faz?** (a) não responde e o sistema envia a mensagem fora do expediente, como no antigo até 11/12; ou (b) segue atendendo e só não transfere para uma pessoa, como na `main` de 16/12. A mensagem vai uma vez por conversa ou a cada mensagem do contato? Há feriados? O fuso é sempre o de São Paulo? O "horário da equipe" da empresa continua existindo ao lado do horário do agente? | E4.6, E4.7 |
| P8 | "Temas a evitar viram transferência": para qual equipe ou atendente, e quem escolhe (a Upp no catálogo ou o cliente)? E se o agente não tiver a transferência liberada? "Sempre mencionar" vale em toda resposta ou só quando o assunto for relacionado? | E4.4, E4.9 |
| P9 | As 6 "Regras de conduta" (liga e desliga) e o campo livre "Outras regras" ficam na mesma etapa das respostas padrão? O texto livre continua? Detectar conflito em texto livre exige IA (custo); sem texto livre, a checagem é toda sem IA. | E4.4, E4.5 |
| P10 | Qual dos dois lugares de habilidades fica? Recomendo a etapa "O que o agente faz" no editor e tirar a tela do menu do cliente. | E4.8 |
| P11 | Em quais agentes a pesquisa de satisfação "faz sentido" e quem escreve a explicação? | E4.10 |
| P12 | Na empresa, continuam setor, diferenciais, público e horário da equipe, além de razão social, nome fantasia e CNPJ? Quem edita esses dados: o cliente ou só a Upp? A empresa sai do editor do agente (no antigo era a primeira etapa)? | E4.11, E4.12 |
| P13 | O histórico mostra só as versões publicadas ou também cada alteração salva no rascunho? Mostra quem fez a mudança? | E6.1, E6.2 |
| P14 | **Publicar exige teste?** A spec de 10/12 (P1 e P2) exigia teste antes de publicar e depois de restaurar; a implementação de 17/12 tirou a exigência (risco aceito "Publicar sem teste"); o documento do Ruda pede de novo "teste antes de publicar qualquer mudança". | E5.1, E6.2 |
| P15 | O guia rápido da equipe Upp cobre as mesmas tarefas do cliente mais as da Área da Upp, ou é outro conteúdo? O guia abre já na tarefa da etapa em que o cliente está? | E8.1 |
| P16 | As sugestões a partir do tom (exemplo, saudação, encerramento) vêm de textos prontos ou de IA? Recomendo textos prontos: sem custo e sempre iguais. Se forem prontos, quem escreve? Proposta: começar só por tom e separar por departamento depois. | E2.2 |
| P17 | Em "Quem é o agente", o cliente só escolhe o objetivo numa lista ou pode completar com um texto curto (com limite)? O campo "Comportamento" de hoje some de vez? | E4.1 |

### Para o time

| # | Pergunta |
|---|---|
| T1 | **Respondida:** o João monta a fundação (`docs/fundacao.md`). |
| T2 | Aceitamos o registro único de partes (`partes.ts`) e a lista de ids de campo (C2)? Quem é o dono? |
| T3 | Aceitamos o compilador dividido por parte? Quem sobe o `VERSAO_FORMATO`? |
| T4 | **Respondida:** numeração em sequência; atualizar a `main` antes de criar uma migração; se duas colidirem, quem entrar por último renumera. |
| T5 | **Respondida:** o atendimento segue como na `main` antiga; a E4.7 não mexe no webhook. Vale como resposta provisória à P7. |
| T6 | A E1.4 aceita o contrato C3 (cada parte com as próprias pendências)? |
| T7 | A E5 aceita C8 a C11 (horário simulado, hash, função de resumo, padrões da Upp para IA e formatação)? |
| T8 | A E3 cria o pedido de produtos e serviços na base antes de eu tirar o campo da empresa? |
| T9 | Quem escreve o glossário de linguagem da E7.2? |
| T10 | Quais habilidades entram na v2 enquanto a décima decisão (habilidades de escrita no UppChannel, sem validação com token real) não sai? |

---

## Divergências e achados que mudam o que se esperava

1. **O horário e o atendimento** (seu ponto 1). O corte antigo ficava em `atender()`, depois da mensagem não textual; a `main` faz o contrário: o agente segue atendendo e não transfere. **Resolvido provisoriamente pela T5:** fica o comportamento da `main` e a E4.7 não mexe no webhook. Sem faixas, o código antigo de 11/12 deixava o agente **sempre** fora; isso não se repete.
2. **O "quando usar" não está ativo** (seu ponto 2). O schema ainda aceita o campo, mas a conversão o descarta, o banco já não o tem (migração 0032) e o contrato diz que ele não tem efeito. Dá para reaproveitar como lugar do texto pronto por habilidade, não como comportamento que já existe.
3. **A busca do guia filtra o guia inteiro** (seu ponto 3). Confirmado em `Guias.tsx`: junta o guia todo e usa `includes`.
4. **Publicar não exige teste** (seu ponto 4). Confirmado no cabeçalho de `publicar-agente.use-case.ts`. O comentário de `restaurar-versao.use-case.ts` contradiz isso.
5. **O histórico compara campo a campo** (seu ponto 5). O servidor usa `CAMPOS_PERMISSAO` e não `ETAPAS`; só a diferença mostrada antes de publicar segue `ETAPAS`. São quatro listas diferentes, daí a proposta do registro único.
6. **Formatação obrigatória** (seu ponto 6). Confirmado: `FORMATACAO_MODELO_OBRIGATORIO` em `avaliador-agente.ts:118` bloqueia a publicação.
7. **"Respostas padrão" nunca existiu com esse nome.** O equivalente são `respostas.temasEvitar` e `respostas.informacoesMencionar`, removidos na migração 0021. O seed antigo tinha "Política" e "Religião" como temas a evitar; não reaproveito como padrão sem aprovação.
8. **As migrações 0017, 0019 e 0021 só mexem em dados** (chaves do JSON dos perfis), sem apagar colunas. O formato completo está no commit `5d5ef71` (11/12).
