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

O que o Luciano já respondeu está resumido logo abaixo e marcado nas tasks como **respondido**. O registro completo, com o mapeamento no projeto antigo, é `docs/respostas-luciano-2026-12-17.md`. O que ainda depende das 9 decisões do documento ou das perguntas da seção 6 continua marcado como **PENDENTE**.

**Premissa nova (17/12): a v2 começa do zero, só com clientes novos.** Não há dados de produção para migrar nem versões publicadas antigas. Por isso não entra nenhuma conversão de formato antigo, e o campo de texto "Horário de atendimento da equipe" sai sem migração.

**Respostas do Luciano em 17/12:**

- **Horários (P7).** O agente **sempre atende**. O horário cadastrado é o da **equipe humana** e serve para o agente informar o cliente. Formato: por dia, com mais de uma faixa no mesmo dia, borda [início, fim), fuso de Brasília, sem feriados. O horário mora **no agente**, entra na versão publicada e é **obrigatório para publicar**, igual para todos os departamentos. A "mensagem fora do expediente" é **orientação** para o agente, não texto fixo. Fora do horário, a transferência **acontece**, com aviso: sem despedida, o sistema recusa **uma vez**; na segunda tentativa, transfere e envia um aviso padrão de horário.
- **Tom (P1).** Ficam os **6 estilos**. A Upp aprova os textos; podemos propor um rascunho marcado "RASCUNHO PARA APROVAÇÃO DA UPP".
- **Saudação e encerramento (P3).** São **orientação** para o agente. Não há mensagem fixa e o webhook não muda. A saudação vale só na primeira mensagem da conversa; o encerramento, só quando o atendimento termina. **Os dois são obrigatórios para publicar** (4ª rodada).
- **Publicação (P14).** Pode publicar **sem testar**, com um aviso recomendando o teste. Vale também para a versão restaurada.
- **Guia (decisão 7).** **Só o guia escrito, com busca.** O assistente de IA não entra na v2.
- **Dados da empresa (P12).** Cliente e equipe Upp editam, inclusive razão social, nome fantasia e CNPJ. Setor, diferenciais e público-alvo continuam. A tela é própria, "sobre a empresa", fora do editor do agente.
- **4ª rodada (17/12).** Faixa que passa da meia-noite é cadastrada em dois dias (o fim pode ser "24:00"; 24:00 de um dia e 00:00 do seguinte são contínuos). Faixas sobrepostas no mesmo dia são juntadas ao salvar, sem erro. Restaurar uma versão da empresa gera rascunho. CNPJ: confere os dígitos verificadores e pode repetir entre empresas (sem unicidade).
- **Decisões do João depois da 4ª rodada** (não são do Luciano): ao concluir o atendimento, o agente **sempre escreve** a despedida usando o encerramento como base (o sistema nunca envia o encerramento como texto fixo); faixas que só encostam no mesmo dia (08:00–12:00 e 12:00–14:00) também são juntadas ao salvar.

**Decisões do time em 17/12** (não são do Luciano):

- **T1:** o João monta a fundação. O plano dela está em `docs/fundacao.md`.
- **T4:** migrações numeradas em sequência (0001, 0002, 0003…). Antes de criar uma migração, atualizar a `main`; se duas colidirem, quem entrar por último renumera.
- **T5:** **substituída pela resposta do Luciano à P7.** Continua valendo que o atendimento não tem corte e que a E4.7 **não mexe no webhook**. Deixa de valer "fora do horário o agente não transfere": a transferência acontece, com o aviso.
- **Empresa:**
  - **Razão social** e **Nome fantasia** substituem o campo "nome".
  - Do lado do cliente, só o gestor edita. Publicam o gestor do cliente e a equipe Upp.
  - Os dados da empresa têm **rascunho e publicação próprios**. A publicação vale para todos os agentes de uma vez e tem histórico separado do histórico dos agentes.
  - A conversa de teste usa o **rascunho** da empresa; o atendimento usa o **publicado**.
  - Publicar um agente exige que a empresa tenha sido publicada ao menos uma vez. A pendência é bloqueante e o texto está aprovado: "Publique os dados da empresa antes de publicar o agente."
  - O editor do agente mostra um aviso quando a empresa tem alterações não publicadas. Quem edita a empresa vê o aviso com link para a tela da empresa; quem não edita vê o aviso sem o link.
  - Nas instruções, a linha "Empresa:" é o nome fantasia. A razão social entra no bloco "Dados da empresa", e o agente só a informa se perguntarem. **O CNPJ não entra nas instruções:** fica só no cadastro.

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
│   │           ├── atendimento/, fila/, canais/, execucao/   webhook do Uppchannel e envio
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
| **E2.1** Tela de tom | Frontend | `ED/EtapasTexto.tsx`: `EtapaTom()` (l.96) e prévia (l.86). `ED/vocabulario.ts:266-299`: `TONS` com 6 estilos (profissional, próximo, formal, consultivo, técnico, descontraído), `ROTULO_TOM`, `DESCRICAO_TOM`, `FORMATOS`, `EXEMPLO_FORMATO`. Componentes `Segmentado`, `Campo` e `Alerta` do design system. | Sai o campo livre "Exemplo de resposta" (`tom.exemplo`). No lugar entra um exemplo só de leitura, gerado pela E2.2, que muda junto com o tom. A tela fica como etapa central do fluxo, na posição que o documento indica (etapa 3). | **Livre.** P1 respondida: ficam os 6 estilos. Em aberto só a P2 (o que fazer com "Formato" e "Notas de tom"). |
| **E2.2** Sugestões a partir do tom | Backend | Textos de cada tom no compilador: `API/modulos/agentes/domain/services/prompt-compiler.ts:123` (`TOM`). Padrão `proximo` em `API/modulos/agentes/domain/config-padrao.ts:11`. Os estilos existem só como constantes, repetidas em três lugares (web, `perfis/domain/campos.ts:29` e compilador); na v2 viram uma lista só. | Serviço `sugerir(tom, departamento, nomeDoAgente, nomeFantasia)` que devolve `{exemplo, saudacao, encerramento, apresentacao}`. Recomendo textos prontos, com marcadores `{{nome}}` e `{{empresa}}`: sem custo, previsíveis e testáveis. Gerar por IA seria chamada paga. **Proposta:** começar com textos só por tom (um conjunto por estilo) e separar por departamento depois, quando a E1.1 tiver a lista. O parâmetro `departamento` já entra no serviço, mas fica sem efeito na primeira versão. | **Livre** na primeira versão, só por tom. P16 respondida: a Upp aprova os textos. Proponho um rascunho marcado "RASCUNHO PARA APROVAÇÃO DA UPP"; até a aprovação, os textos ficam **PENDENTES**. A separação por departamento **depende** da E1.1 (decisão 1). |

### E4 · DEV-364 Identidade, mensagens e horários

| Task | Setor | Vem do antigo | O que é novo | Situação |
|---|---|---|---|---|
| **E4.1** "Quem é o agente" | Frontend | Objetivo dentro da etapa Identidade e `EtapaComportamento()` (l.213), ambos em `ED/EtapasTexto.tsx`. `SUGESTOES_OBJETIVO`, `MODELOS_COMPORTAMENTO` e `LIMITE_PADRAO` (objetivo 5000, comportamento 4000) em `ED/vocabulario.ts`. Componente `BloqueadoPelaUpp`. | Departamento e função só para leitura, como "Base configurada pela Upp". O objetivo é escolhido entre os permitidos, cada um com perguntas-guia e exemplos. Saem os campos de 5.000 e 4.000 caracteres e a etapa Comportamento. | **Depende** do contrato da E1.1 (decisão 1). Nome da etapa em aberto no documento. Pergunta P17. |
| **E4.2** Identidade | Frontend | `EtapaIdentidade()` em `ED/EtapasTexto.tsx:9`: nome, "assinar a conversa" e prévia da assinatura (l.48). Para recuperar a tela de saudação e encerramento, ver o commit `5d5ef71` (antes da migração 0017), que tinha os campos e a prévia em bolha. Limpeza do nome em `API/compartilhado/domain/assinatura.ts`. | Campos saudação e encerramento já preenchidos pela E2.2, com o botão "voltar à sugestão". | **Livre** depois da E2.2. P3 respondida (orientação). P4, P5 e P6 têm proposta do time, ainda sem confirmação do Luciano. |
| **E4.3** Saudação e encerramento no agente e no motor | Backend | Formato anterior em `config-agente.ts`, no commit `5d5ef71`: `identidade: {nome, apresentacao, saudacao, encerramento}`, limite de 300 caracteres. Linhas "Saudação ao iniciar a conversa:" e "Encerramento:" no bloco Identidade do compilador antigo (cerca da l.216). Removidos no commit `8da2381` (11/12), com o motivo "o agente cumprimenta e se despede pelo tom, objetivo e comportamento". | Campos na configuração e no registro de partes, trecho das instruções, resumo e diferença para o histórico. **Respondido (P3):** os textos são orientação para o agente; o sistema não envia mensagem própria e o webhook não muda. O texto do cliente entra como dado delimitado, e uma instrução fixa do sistema manda o agente usá-lo como base. Precisa conversar com a habilidade "concluir atendimento", que no antigo tem despedida própria (`API/modulos/acoes/`, pendência 4.5). | **Livre:** o motor recebe os textos nas instruções. Saudação só na primeira mensagem; encerramento só quando o atendimento termina; os dois obrigatórios para publicar (pendência bloqueante do encerramento: nome **PENDENTE**). Ao concluir, o agente escreve a despedida da ação com base no encerramento (decisão do João). |
| **E4.4** Respostas padrão | Frontend | `ED/EtapaRegras.tsx`: interruptores de conduta (l.10-25) e "Outras regras" (`regras.cliente`, l.44). Catálogo de 6 regras em `API/compartilhado/domain/regras-conduta.ts`. Para recuperar a tela, ver `EtapaRespostas` em `5d5ef71`, com as listas "Temas a evitar" e "Informações a mencionar", removidas pela migração 0021. Observação: não existe nada chamado "respostas padrão" no histórico; o equivalente é `respostas.temasEvitar` e `respostas.informacoesMencionar`. | Os temas a evitar viram transferência para uma pessoa. O aviso de conflito aparece na hora de salvar (vem da E4.5). Uma etapa só, junto das regras. | **Bloqueada** pela decisão 9. Perguntas P8 e P9. |
| **E4.5** Validação de regras conflitantes | Backend | Nada detecta conflito hoje. A base é a validação antes de publicar: `validacao-publicacao.ts` e `API/modulos/agentes/application/services/avaliador-agente.ts`. | Módulo de conferência que roda ao salvar a parte e devolve `{codigo, mensagem simples, partes envolvidas, bloqueia}`. Para a decisão 9, levo uma lista inicial de conflitos detectáveis sem IA: o mesmo tema em "evitar" e em "mencionar"; tema a evitar sem transferência ligada ou sem destino; regra livre que contradiz uma conduta ligada; tema a evitar igual ao objetivo escolhido. | **Bloqueada** pela decisão 9. |
| **E4.6** Horários | Frontend | Para recuperar a tela, ver `ED/EtapaHorarios.tsx` em `5d5ef71` (removido em `203aa7a`, migração 0019): fuso, faixas por dia, várias faixas por dia com `type="time"` e a opção "Sem atendimento". Hoje existe só o campo livre "Horário de atendimento da equipe", em `WEB/_componentes/FormularioDadosEmpresa.tsx:182`. | Horário **da equipe humana**, cadastrado no agente: dias, mais de uma faixa por dia, opção "Sem atendimento" e mensagem fora do expediente (orientação para o agente). Sem campo de fuso (é sempre o de Brasília) e sem feriados. É **obrigatório para publicar**, igual para todos os departamentos. Mudar o horário exige publicar. | **Livre**, inclusive a obrigatoriedade (P7 respondida). Fim pode ser "24:00"; faixa que passa da meia-noite vai em dois dias; faixas sobrepostas ou que só encostam são juntadas ao salvar (4ª rodada e decisão do João). **PENDENTE** só o texto padrão da mensagem fora do expediente (a Upp aprova). |
| **E4.7** Horários no motor | Backend | `dentroDoHorario({fuso, faixas}, instante)` em `API/compartilhado/domain/horario.ts`, no commit `5d5ef71`. A faixa vale como intervalo [início, fim) e, sem faixas, o agente fica **sempre fora**, o que não pode se repetir. `decidirForaDoHorario` ficava em `API/modulos/atendimento/domain/services/decisao-pos-execucao.ts`. O ponto de corte era `atender()` em `processar-mensagem.use-case.ts`, logo depois do teste de mensagem não textual (l.137 da `main`). A categoria `fora_horario` ainda existe em `atendimento/domain/atendimento.ts:68`. O teste tem `horarioSimulado`/`agoraSimulado` em `API/modulos/teste/application/use-cases/enviar-mensagem-teste.use-case.ts`. O fuso hoje é fixo (`FUSO_FIXO`, `prompt-compiler.ts:452`). | Horário estruturado no agente (dias, faixas e mensagem fora do expediente), **sem mexer no webhook** e sem cortar o atendimento: o agente sempre atende (P7 respondida). O que muda: **(1)** a instrução fixa `INSTRUCAO_HORARIO_ATENDIMENTO` (`prompt-compiler.ts:72-77`), que hoje manda não transferir, é **reescrita**: atender sempre; ao encaminhar, avisar que o atendimento humano só acontece no horário; informar o horário quando perguntarem; usar a mensagem fora do expediente como base; não repetir o aviso na mesma conversa. **(2)** A fonte do horário deixa de ser o texto livre da empresa e passa a ser o horário do agente, que entra na versão publicada e no **manifesto** (campo opcional). **(3)** Na ferramenta de transferência do motor (`motor/motor/application/ferramentas.py`), fora do horário e sem despedida: **recusa uma vez**; na segunda tentativa, transfere e preenche a despedida com um **aviso padrão de horário** (até 300 caracteres). Vale só para transferir, não para concluir. **(4)** Função nova "dentro ou fora do horário": por dia, várias faixas, borda [início, fim), fuso de Brasília; dia sem faixa conta como fora. **Sem horário cadastrado, não há aviso nem recusa.** O corte antigo em `atender()` e a função `decidirForaDoHorario` **não voltam**. | **Livre** (P7 respondida). Depende do contrato C8 da E5 (horário simulado no teste) e de acrescentar o horário ao manifesto (contrato painel e motor). **PENDENTES**, sem travar a tela: o texto da recusa, o aviso padrão (a Upp aprova) e se o campo novo sobe a `versao_contrato` (T11). A conta dentro/fora trata 24:00 de um dia e 00:00 do seguinte como contínuos (4ª rodada). |
| **E4.8** Habilidades com sim ou não | Frontend | Etapa do editor: `ED/EtapaHabilidades.tsx:79` e `ED/AcoesHabilidades.tsx` (`BlocoAcao`, l.1087). Tela do menu: `WEB/(app)/habilidades/` (`HabilidadesEmpresa.tsx`, `HabilidadesGlobais.tsx`), com o link em `WEB/_sessao/CascaCliente.tsx:14`. | Um lugar só. Recomendo a etapa "O que o agente faz" no editor; a tela do menu sai para o cliente e o catálogo global fica na Área da Upp. Aparecem só as habilidades liberadas pelo perfil. Ligar uma habilidade já deixa a configuração pronta, sem passar por Comportamento. | **Depende** do contrato da E1.1 (habilidades permitidas e configuração padrão). Qual lugar fica está em aberto no documento; ver P10. |
| **E4.9** Habilidade ligada configura o comportamento | Backend | `API/compartilhado/domain/config-acoes.ts` (`HABILIDADES_POR_ACAO` l.134, schemas l.228-324, `pendenciaDeConfigAcao` l.434). No compilador: `USO_HABILIDADE` (l.144), `usoDaHabilidade` (l.350), `detalhesDaHabilidade` (l.304), `textoHabilidades` (l.356). Catálogo `Skill`/`TenantSkill` (`schema.prisma:423`, `:707`). Descrição das ferramentas no motor: `motor/motor/application/ferramentas.py:130`. **Correção ao ponto 2 da sua lista:** o "quando usar" não está ativo. O zod ainda aceita o campo (l.180, 199, 256), mas as conversões o descartam (l.88, 116, 128); a migração 0032 o tirou do banco e `contrato/README.md:501` diz que ele "não tem efeito". Serve como lugar para o texto pronto por habilidade, não como comportamento que já existe. | Ao ligar uma habilidade, o back aplica a configuração padrão do perfil (destino da transferência etc.) e o texto de uso pronto. Há uma pendência se faltar algo que só a Upp configura. | **Depende** da E1.1. A lista de habilidades depende da décima decisão (habilidades de escrita no Uppchannel ficam fora). |
| **E4.10** Pesquisa de satisfação como opção explicada (Encerrada em 18/12: a pesquisa de satisfação saiu da v2 (decisão do João; ver docs/respostas-luciano-2026-12-17.md, seção 5.2)) | Frontend | "Pesquisa de satisfação ao concluir" em `ED/AcoesHabilidades.tsx:459-488` (`OPCOES_CSAT`). Padrão do lado web em `ED/acoes.ts:35` (`CSAT_PADRAO`). | Fica desligada e recolhida, com explicação do que é e quando usar. | **Livre** para o mecanismo. O texto da explicação vem da Upp (P11). |
| **E4.11** Dados cadastrais da empresa | Frontend | `WEB/_componentes/FormularioDadosEmpresa.tsx` (nome, setor, produtos, diferenciais, público, horário), `ED/SobreAEmpresa.tsx`, `WEB/(upp)/upp/empresas/[id]/conteudo.tsx`, `WEB/_api/empresas.ts`. | Tela própria "Sobre a empresa", **fora do editor do agente**: Razão social e Nome fantasia (substituem "nome"), CNPJ (conferindo os dígitos), setor, diferenciais e público-alvo. O gestor do cliente e a equipe Upp editam e **publicam**: rascunho e publicação próprios no lugar do salvar automático, com indicador de alterações não publicadas e aviso de que a publicação vale para todos os agentes. Saem o horário de texto livre (sem migração) e "Produtos e serviços". | **Livre** (P12 respondida). A retirada de produtos espera a E3 ter o lugar novo (T8). CNPJA **bloqueada** pela decisão 5. **PENDENTE:** o texto do aviso ao publicar (a Upp aprova). |
| **E4.12** Dados cadastrais e CNPJA | Backend | `model Tenant` em `painel/api/prisma/schema.prisma:64-101`. `API/modulos/empresas/` (`alterar-dados-empresa.use-case.ts`, `domain/services/regras-empresa.ts`, `presentation/schemas/empresas.schema.ts`). Entrada nas instruções por `montarDadosEmpresaDoPrompt` (`prompt-compiler.ts:499-518`). | Colunas `razao_social`, `nome_fantasia` e `cnpj`; saem `nome`, `produtos` e `horario_atendimento` (esta última está na `0001_inicial`, porque veio com o sistema antigo, e sai aqui por migração nova). O cliente passa a poder gravar os três dados cadastrais (hoje a API devolve 403 `CAMPO_BLOQUEADO`). As rotas gravam o **rascunho** da empresa; ação nova de **publicar**; o atendimento lê a versão **publicada** e a conversa de teste lê o **rascunho** (o motor não muda: continua recebendo texto). Leitura do estado "rascunho diferente do publicado", para o aviso do editor. Pendência bloqueante ao publicar um agente sem empresa publicada, com o texto aprovado "Publique os dados da empresa antes de publicar o agente." No bloco "Dados da empresa": `Empresa:` é o nome fantasia; entra a razão social, com uma instrução fixa para o agente só informá-la se perguntarem; **o CNPJ não entra** (fica só no cadastro). CNPJA atrás de uma porta, com adaptador de demonstração, só depois da decisão 5. | **Livre** sem CNPJA. O modelo de dados é novo (rascunho e versões da empresa) e ainda precisa ser desenhado (T12). CNPJA **bloqueada** pela decisão 5. **PENDENTES:** o texto da instrução "só se perguntarem" (a Upp aprova) e em qual etapa da revisão a pendência aparece (T13). CNPJ com dígitos verificadores, sem índice único entre empresas (4ª rodada). |
| **E4.13** Pesquisa desligada por padrão (Encerrada em 18/12: a pesquisa de satisfação saiu da v2 (decisão do João; ver docs/respostas-luciano-2026-12-17.md, seção 5.2)) | Backend | `CSAT_PADRAO = 'INTERACTION_ONLY'` em `config-acoes.ts:170`. `config.csat ?? CSAT_PADRAO` em `API/modulos/acoes/domain/services/regras-acao.ts:205`. Envio ao Uppchannel como `csatSurveyRule` em `API/modulos/canais/infrastructure/adapters/uppchannel/mapeamento-uppchannel.ts:117-121`. | Padrão `NEVER` no código e no seed. O valor já existe em `REGRAS_CSAT = ['INTERACTION_ONLY', 'ALWAYS', 'NEVER']` (`config-acoes.ts:168`). **Anotação:** o efeito real no Uppchannel (nenhuma pesquisa enviada ao concluir) só se confirma com token real, fora do modo demonstração. | **Livre.** |

### E6 · DEV-366 Histórico e restauração

| Task | Setor | Vem do antigo | O que é novo | Situação |
|---|---|---|---|---|
| **E6.1** Histórico por parte do agente | Frontend | `WEB/(app)/agentes/[id]/versoes/page.tsx` e `conteudo.tsx` (`VerVersao`, `ModalComparar`, confirmação de restaurar, `Alerta` de restauração parcial). `ED/vocabulario.ts`: `ROTULO_CAMPO`, `descreverValor` e `diferencasLocais` (l.367). Diferença mostrada antes de publicar: `WEB/(app)/agentes/[id]/_componentes/ModalPublicar.tsx:78`. | Linha do tempo agrupada pelas partes do registro único, com frases simples ("Tom: de Formal para Próximo") e "voltar a esta versão" com um clique. A mesma função de resumo serve para a revisão final da E5.1. | Estrutura **livre**; agrupamento e exibição finais **bloqueados** pela decisão 8. A parte da base **depende** da E3. Ao voltar a uma versão, só o aviso recomendando testar (P14 respondida). Pergunta P13. |
| **E6.2** Diferença por parte | Backend | `API/modulos/agentes/domain/services/comparar-configs.ts`: hoje compara campo a campo por `CAMPOS_PERMISSAO`, sem ordem de etapa, e na base só compara o par base + revisão. `consultar-versoes.use-case.ts` (`comparar`, l.76), `restaurar-versao.use-case.ts`, `domain/services/config-versao.ts` e `domain/hash.ts`. Modelos `AgentVersion` (`schema.prisma:225`) e `DraftRevision` (`:251`). Rotas em `presentation/controllers/agentes.controller.ts:163-191`. | `GET /agentes/:id/versoes/comparar` devolve `[{parte, mudancas: [{campo, rotulo, de, para, resumo}]}]` na ordem do fluxo. Restaurar continua gerando um rascunho e não restaura campo oculto nem somente leitura para o cliente (como no antigo). **Respondido (P14):** restaurar não exige teste; só existe o aviso recomendando testar, que é da E5. Restaurar continua só apagando o selo de teste válido (l.108). O comentário de `restaurar-versao.use-case.ts` diz "o teste volta a ser exigido"; ele contradiz a decisão e é corrigido nesta task. | Estrutura **livre**; agrupamento **bloqueado** pela decisão 8. |
| **E6.3** Histórico da empresa (proposta do time; não está no documento do Ruda) | Frontend e Backend | Não existe: o antigo não guarda versões da empresa (a auditoria registra só o nome do campo alterado, nunca o valor). O modelo é o histórico dos agentes (`WEB/(app)/agentes/[id]/versoes/`, `comparar-configs.ts`). | Lista das versões publicadas da empresa, o que mudou campo a campo (antes e depois) e "voltar a esta versão", que gera um rascunho a publicar. Fica separado do histórico dos agentes, que não mostra mudança da empresa. | Estrutura **livre**; **depende** do modelo de versões da empresa (E4.12). Voltar a uma versão da empresa gera rascunho (confirmado na 4ª rodada). **PENDENTE:** confirmar que a decisão 8 vale só para os agentes. |

### E8 · DEV-368 Guia rápido

| Task | Setor | Vem do antigo | O que é novo | Situação |
|---|---|---|---|---|
| **E8.1** Guia por tarefa com busca | Frontend | Páginas `WEB/(app)/guias/page.tsx` e `WEB/(upp)/upp/guias/page.tsx`. Tipos em `WEB/_guias/tipos.ts`. Conteúdo em `WEB/_guias/cliente.ts` (9 guias, cerca de 19 KB) e `WEB/_guias/upp.ts` (7 guias). Componente `WEB/_componentes/Guias.tsx`: a busca junta o guia inteiro e usa `includes`, então mostra o guia todo e não leva ao trecho. Quase todo o conteúdo antigo descreve o que "não entra" (criar agente, limite de vagas, provedores). | Uma entrada por tarefa: título em forma de pergunta, sinônimos, 3 a 6 passos e um link "ir para a etapa". A busca procura por tarefa, ordena por relevância (título, depois sinônimos, depois passos) e leva ao passo encontrado. O guia abre no topo do editor já filtrado pela etapa atual. Uma versão para o cliente e outra para a equipe Upp. | Mecanismo e formato **livres**. Escopo **decidido** (decisão 7): só guia escrito, com busca, sem IA. O formato está em `docs/mapeamentos/formato-guia.md`. O conteúdo se escreve no fim, quando as telas estiverem prontas. Pergunta P15. |
| **E8.2** Mapear o assistente de IA | Backend (mapeamento) | Não há nada pronto. Pode servir de base: a busca da base de conhecimento (`motor/motor/application/busca_base.py`, `consultar_base.py`) e o modo demonstração do motor. | Só um documento, `docs/mapeamentos/assistente-ia.md`, com escopo, fonte (o guia), como evitar que ele invente funções (ponto 12 do feedback), custo e riscos. | **Encerrada.** O mapeamento foi feito e serviu de insumo para a decisão 7. O Luciano decidiu que o assistente de IA **não entra na v2**; o documento fica só como registro. |

### Referência: painel do William

O que o protótipo `docs/referencia/painel_configuracao_ia_uppchannel.html` mostra para as minhas tasks. Serve de modelo de tela e de fluxo; os textos e os dados dele não são oficiais.

| Entregável | O que o painel mostra | Como uso |
|---|---|---|
| **E2** Tom | **Três tons:** Próximo, Formal e Técnico. | P1 respondida: ficam os **6 estilos** do antigo, não os 3 do painel. Os textos de exemplo do painel não são oficiais: os da E2.2 continuam **PENDENTES** até a Upp aprovar. |
| **E4** Identidade e horários | Identidade com saudação e encerramento. Horários com dias, "Abre às", "Fecha às" e "Mensagem fora do expediente". | Referência de campos e de tela para E4.2 e E4.6. Ver as divergências abaixo. |
| **E6** Histórico | Lista de versões, com a versão "No ar" marcada. "O que mudou", com antes e depois. Botão "Usar como rascunho": a versão vira rascunho, precisa ser testada e publicada, e as áreas bloqueadas pela Upp não voltam. | Modelo para E6.1 e E6.2. Bate com o antigo em dois pontos: restaurar gera um rascunho e não devolve o que o cliente não pode editar. Diverge na exigência de teste (ver abaixo). |
| **E8** Guia | Guia do cliente em **quatro passos**: mudar, testar, publicar e voltar atrás. Há também um guia da equipe Upp, separado. | Modelo de tamanho e de ordem para a E8.1. O escopo está decidido (só guia escrito); o conteúdo final é escrito por último. |

**Divergências entre o painel e o que foi decidido.** As três foram resolvidas pelo Luciano em 17/12; vale a resposta dele.

1. **Fora do horário.** No painel, o agente responde **só com a mensagem fixa** de fora do expediente. Decidido: o agente sempre atende, a mensagem é orientação e a transferência acontece, com aviso.
2. **Formato do horário.** O painel tem **um único horário para todos os dias** marcados (abre às, fecha às). Decidido: horário **por dia**, com mais de uma faixa no mesmo dia, como no antigo até 11/12.
3. **Teste ao restaurar.** No painel, a versão restaurada precisa ser testada antes de publicar. Decidido: pode publicar sem testar, com aviso.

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
- `regras.temasEvitar`, `regras.informacoesMencionar` (eram `respostas.*`; renomeados no item 69 das respostas, João, 18/12), `regras.conduta`, `regras.cliente`
- `horarios.faixas`, `horarios.mensagemFora` (sem campo de fuso: é sempre o de Brasília)
- `habilidades.ativas`

**C3. Obrigatoriedade** (E1.4). A E1.4 diz *o que* é obrigatório em cada agente; cada parte diz *se está preenchida*. Cada parte expõe:

```ts
pendencias(config, campos) → Array<{ parte: IdParte; campo: IdCampo; codigo: string; mensagem: string; bloqueia: boolean }>
```

O validador da E1.4 junta as pendências de todas as partes. A conferência das faixas do horário fica comigo. O horário é obrigatório para publicar em todos os departamentos (P7 respondida), então ele não depende do mapa por departamento da E1.

**Fato novo na entrada da validação:** "a empresa já foi publicada?". Sem isso, publicar o agente é bloqueado com o texto aprovado "Publique os dados da empresa antes de publicar o agente." Como a empresa não é parte do agente, a pendência não tem parte dona: falta combinar em qual etapa da revisão ela aparece (T13).

**C4. Empresas na Área da Upp** (E1.2). Uma tela só para razão social, nome fantasia, CNPJ, agentes liberados e webhook. Combinar se a E1.2 usa os campos e as rotas da E4.12 em vez de criar outros. Os dados da empresa passam a ter rascunho e publicação (E4.12): a tela da Upp grava o rascunho e publica pela mesma ação que o gestor do cliente usa.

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
- O chat aceita um horário simulado (`agoraSimulado`), como no antigo. É ele que decide o "dentro ou fora do horário" na transferência (recusa da despedida e aviso padrão, E4.7).
- A conversa de teste usa o **rascunho da empresa**; o atendimento usa a versão publicada (decisão do time).
- Os meus campos entram no hash que invalida o teste (`hash.ts`, `identidadeDeComportamento`).

**C9. Publicar e restaurar.**

- **Respondido (P14):** publicar não exige teste, nem depois de restaurar. A E5 mostra um aviso recomendando testar; o texto e o lugar do aviso são da E5.
- Preciso receber `testeValido` e a lista de pendências no mesmo formato de C3, agora com a pendência da empresa nunca publicada.
- O editor do agente ganha um segundo aviso, separado do de ajustes não publicados do agente: "a empresa tem alterações não publicadas". Quem edita a empresa vê o aviso com link para a tela da empresa; quem não edita vê sem o link.

**C10. Revisão final** (E5.1). A revisão consome a função `resumo(parte, config)` de cada parte, a mesma do histórico. Eu entrego a das minhas partes.

**C11. Padrões da Upp.** Se IA e formatação saírem da tela do cliente (E5.2, E5.4), alguém precisa preencher os padrões da Upp. No antigo, `FORMATACAO_MODELO_OBRIGATORIO` (`avaliador-agente.ts:118`) bloqueia a publicação sem modelo de formatação. Preciso saber quem garante esses padrões para não aparecer ao cliente uma pendência que ele não consegue resolver.

### De E7 (autonomia)

**C12. Textos.** Um glossário curto do que pode e do que não pode aparecer na tela (sem tokens, temperatura, provedor ou webhook; sempre Uppchannel), para eu escrever as minhas telas já assim. A E7.2 revisa no fim.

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
| `API/modulos/atendimento/application/use-cases/processar-mensagem.use-case.ts` | Ninguém da minha parte | Saudação e horário ficaram como orientação (P3 e P7): o atendimento e o webhook não mudam. A leitura dos dados da empresa neste arquivo (`dadosEmpresaParaExecucao`, l.140) passa a devolver a versão publicada, sem mudar a chamada. |
| O manifesto: `contrato/README.md`, `contrato/manifesto-exemplo.json` e `prompt-compiler.ts:436-470` | E4.7 (horário do agente), E5 (IA e formatação) | Campo opcional novo. Painel e motor mudam juntos. **PENDENTE:** se sobe a `versao_contrato` (T11). |
| `motor/motor/application/ferramentas.py` (ferramenta de transferência) | E4.7 (recusa da despedida e aviso padrão), E4.9 | Mexo só na conferência feita antes de chamar o gateway, nas entradas de transferência. |
| `API/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts` e `montarDadosEmpresaDoPrompt` | E4.12 (empresa publicada, razão social), E4.7 (sai o horário de texto livre), E3 (sai produtos) | A E4.12 entra primeiro; as outras duas mexem depois, em cima dela. |
| `API/modulos/teste/…/enviar-mensagem-teste.use-case.ts` | E5, E4.7 (horário simulado) | Contrato C8. |
| `API/compartilhado/domain/config-acoes.ts` e `API/modulos/acoes/domain/services/regras-acao.ts` | E4.9, E4.13, quem ficar com ações e Uppchannel | Mexo só nos padrões e na configuração aplicada ao ligar a habilidade. |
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
2. E8.2: **encerrada.** O mapeamento do assistente de IA foi feito e fica como registro em `docs/mapeamentos/assistente-ia.md`; o assistente não entra na v2 (decisão 7).
3. Lista inicial de conflitos de regras (E4.5) e proposta de agrupamento do histórico (E6), para levar às decisões 9 e 8.

**Etapa 1: livre, assim que a fundação existir**

4. E4.13: pesquisa desligada por padrão (`NEVER`). O efeito no Uppchannel se confirma depois, com token real.
5. E4.3: saudação e encerramento na configuração, nas instruções (como orientação), no hash e no resumo.
6. E2.1: tela de tom com os 6 estilos, sem o campo livre de exemplo.
7. E2.2: mecanismo de sugestões só por tom, com os textos marcados como **PENDENTE** até a Upp aprovar.
8. E4.2: tela de identidade com as sugestões.
9. E4.6 e E4.7: horários da equipe no agente (tela, versão, manifesto, instrução reescrita e a conferência na transferência). Passaram para esta etapa com a resposta à P7. Os textos da recusa e do aviso padrão ficam **PENDENTES**.
10. E6.2 e E6.1: diferença e histórico por parte, com o agrupamento provisório pelas etapas da v2.
11. E4.12 e E4.11: razão social, nome fantasia e CNPJ, com rascunho e publicação da empresa, tela própria e a pendência de empresa nunca publicada. Sem CNPJA.
12. E6.3: histórico da empresa, em cima do modelo de versões da E4.12.
13. E4.10: pesquisa como opção explicada (o mecanismo; o texto vem da Upp).
14. E8.1: formato do guia por tarefa e busca, com 2 ou 3 tarefas de exemplo.

**Etapa 2: depende de contrato de outra pessoa**

15. E4.8 e E4.9: habilidades, quando o contrato C1 da E1.1 existir.
16. E4.1: "Quem é o agente", quando houver C1 e a decisão 1.
17. Parte "base" do histórico, quando houver o contrato C5 da E3.
18. Retirar "Produtos e serviços" da empresa, quando a E3 tiver o lugar novo (C6).

**Etapa 3: bloqueado pelas 9 decisões**

19. E4.4 e E4.5: respostas padrão e conflitos (decisão 9).
20. Ajuste final do histórico (decisão 8).
21. CNPJA (decisão 5).

**Por último**

22. Conteúdo final do guia do cliente e da equipe Upp, quando as telas estiverem estáveis. O escopo já está decidido (só guia escrito, com busca).
23. Troca dos textos **PENDENTES** pelos aprovados pela Upp (lista na seção 3 de `docs/perguntas-prioritarias.md`).

---

## 6. Perguntas além das 9 do documento

### Para o Luciano

| # | Pergunta | Trava |
|---|---|---|
| P1 | **Respondida (17/12): ficam os 6 estilos.** A pergunta era: a tela de tom atual tem 6 estilos (profissional, próximo, formal, consultivo, técnico, descontraído) e o documento fala em "formal, próximo ou técnico"; ficam os 6 ou só 3? | E2.1, E2.2 |
| P2 | Na tela de tom também há "Formato das respostas" e "Notas de tom" (texto livre). Ficam? "Formato" se sobrepõe à escolha simples de formatação da E5.4 ("mensagens curtas ou longas"). | E2.1, E5.4 |
| P3 | **Respondida (17/12).** Orientação para o agente, não mensagem fixa. Saudação só na primeira mensagem; encerramento só quando o atendimento termina; os dois obrigatórios para publicar (4ª rodada). | E4.3 |
| P4 | A saudação é obrigatória para publicar? No antigo era (`SAUDACAO_OBRIGATORIA`). Entra no mapa da decisão 2. | E4.3, E1.4 |
| P5 | A E2.2 cita também a "apresentação", mas a identidade (E4.2) só tem nome, saudação e encerramento. A apresentação é um quarto campo ou faz parte da saudação? | E2.2, E4.2 |
| P6 | Se o cliente edita a saudação e depois troca o tom, o sistema substitui o texto, pergunta antes ou mantém o que ele escreveu? | E4.2 |
| P7 | **Respondida (17/12).** O agente sempre atende. O horário é o da equipe humana: por dia, com várias faixas, borda [início, fim), fuso de Brasília, sem feriados; mora no agente e é obrigatório para publicar. A mensagem fora do expediente é orientação. A transferência fora do horário acontece, com aviso (sem despedida: recusa uma vez; depois, aviso padrão). O campo de texto livre da empresa sai. Nem a opção (a) nem a (b) da pergunta original. | E4.6, E4.7 |
| P8 | "Temas a evitar viram transferência": para qual equipe ou atendente, e quem escolhe (a Upp no catálogo ou o cliente)? E se o agente não tiver a transferência liberada? "Sempre mencionar" vale em toda resposta ou só quando o assunto for relacionado? | E4.4, E4.9 |
| P9 | As 6 "Regras de conduta" (liga e desliga) e o campo livre "Outras regras" ficam na mesma etapa das respostas padrão? O texto livre continua? Detectar conflito em texto livre exige IA (custo); sem texto livre, a checagem é toda sem IA. | E4.4, E4.5 |
| P10 | Qual dos dois lugares de habilidades fica? Recomendo a etapa "O que o agente faz" no editor e tirar a tela do menu do cliente. | E4.8 |
| P11 (Encerrada em 18/12: a pesquisa de satisfação saiu da v2 (decisão do João; ver docs/respostas-luciano-2026-12-17.md, seção 5.2)) | Em quais agentes a pesquisa de satisfação "faz sentido" e quem escreve a explicação? | E4.10 |
| P12 | **Respondida (17/12).** Cliente e equipe Upp editam todos os dados, inclusive razão social, nome fantasia e CNPJ. Setor, diferenciais e público-alvo continuam. A empresa sai do editor do agente e vira a tela própria "sobre a empresa". O horário da equipe sai da empresa (P7). | E4.11, E4.12 |
| P13 | O histórico mostra só as versões publicadas ou também cada alteração salva no rascunho? Mostra quem fez a mudança? | E6.1, E6.2 |
| P14 | **Respondida (17/12): não exige.** Pode publicar sem testar, com um aviso recomendando o teste. Vale também para a versão restaurada. | E5.1, E6.2 |
| P15 | O guia rápido da equipe Upp cobre as mesmas tarefas do cliente mais as da Área da Upp, ou é outro conteúdo? O guia abre já na tarefa da etapa em que o cliente está? (O escopo do guia já foi decidido: só guia escrito, com busca.) | E8.1 |
| P16 | **Respondida (17/12): a Upp aprova os textos.** Podemos propor um rascunho, marcado "RASCUNHO PARA APROVAÇÃO DA UPP". Seguimos com textos prontos, um conjunto por tom; a separação por departamento vem depois. | E2.2 |
| P17 | Em "Quem é o agente", o cliente só escolhe o objetivo numa lista ou pode completar com um texto curto (com limite)? O campo "Comportamento" de hoje some de vez? | E4.1 |

### Para o time

| # | Pergunta |
|---|---|
| T1 | **Respondida:** o João monta a fundação (`docs/fundacao.md`). |
| T2 | Aceitamos o registro único de partes (`partes.ts`) e a lista de ids de campo (C2)? Quem é o dono? |
| T3 | Aceitamos o compilador dividido por parte? Quem sobe o `VERSAO_FORMATO`? |
| T4 | **Respondida:** numeração em sequência; atualizar a `main` antes de criar uma migração; se duas colidirem, quem entrar por último renumera. |
| T5 | **Substituída pela resposta do Luciano à P7.** Continua valendo: o atendimento não tem corte e a E4.7 não mexe no webhook. Deixa de valer: "fora do horário o agente não transfere". |
| T6 | A E1.4 aceita o contrato C3 (cada parte com as próprias pendências)? |
| T7 | A E5 aceita C8 a C11 (horário simulado, hash, função de resumo, padrões da Upp para IA e formatação)? |
| T8 | A E3 cria o pedido de produtos e serviços na base antes de eu tirar o campo da empresa? |
| T9 | Quem escreve o glossário de linguagem da E7.2? |
| T10 | Quais habilidades entram na v2 enquanto a décima decisão (habilidades de escrita no Uppchannel, sem validação com token real) não sai? |
| T11 | O horário do agente entra no manifesto (contrato painel e motor) como campo opcional. Isso sobe a `versao_contrato` (hoje `1`) ou não? |
| T12 | Como ficam as tabelas de rascunho e de versões da empresa (E4.12)? Seguem o modelo das versões dos agentes? |
| T13 | Em qual etapa da revisão aparece a pendência "Publique os dados da empresa antes de publicar o agente.", já que a empresa não é etapa do agente? Toca o contrato C3 (T6). |

---

## Divergências e achados que mudam o que se esperava

1. **O horário e o atendimento** (seu ponto 1). O corte antigo ficava em `atender()`, depois da mensagem não textual; a `main` faz o contrário: o agente segue atendendo e não transfere. **Resolvido pelo Luciano (P7):** o agente sempre atende, sem corte e sem mexer no webhook, e a transferência fora do horário acontece, com o aviso na despedida. A instrução da `main` ("não transfira") é reescrita. Sem faixas, o código antigo de 11/12 deixava o agente **sempre** fora; isso não se repete: sem horário cadastrado não há aviso nem recusa.
2. **O "quando usar" não está ativo** (seu ponto 2). O schema ainda aceita o campo, mas a conversão o descarta, o banco já não o tem (migração 0032) e o contrato diz que ele não tem efeito. Dá para reaproveitar como lugar do texto pronto por habilidade, não como comportamento que já existe.
3. **A busca do guia filtra o guia inteiro** (seu ponto 3). Confirmado em `Guias.tsx`: junta o guia todo e usa `includes`.
4. **Publicar não exige teste** (seu ponto 4). Confirmado no cabeçalho de `publicar-agente.use-case.ts`. **Resolvido pelo Luciano (P14):** fica assim, com um aviso recomendando testar. O comentário de `restaurar-versao.use-case.ts` contradiz isso e é corrigido na E6.2.
5. **O histórico compara campo a campo** (seu ponto 5). O servidor usa `CAMPOS_PERMISSAO` e não `ETAPAS`; só a diferença mostrada antes de publicar segue `ETAPAS`. São quatro listas diferentes, daí a proposta do registro único.
6. **Formatação obrigatória** (seu ponto 6). Confirmado: `FORMATACAO_MODELO_OBRIGATORIO` em `avaliador-agente.ts:118` bloqueia a publicação.
7. **"Respostas padrão" nunca existiu com esse nome.** O equivalente são `respostas.temasEvitar` e `respostas.informacoesMencionar`, removidos na migração 0021. O seed antigo tinha "Política" e "Religião" como temas a evitar; não reaproveito como padrão sem aprovação.
8. **As migrações 0017, 0019 e 0021 só mexem em dados** (chaves do JSON dos perfis), sem apagar colunas. O formato completo está no commit `5d5ef71` (11/12).
