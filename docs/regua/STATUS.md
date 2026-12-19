# Régua do motor: status

Atualizado em: 18/12/2026 23:50 (Brasília)

## Onde parou
Nível fechado mais alto: 1
Em andamento: nada. **Parei por falta da chave** (seção "Quando parar" do plano). O arquivo `C:\Users\joaov\regua-chave-openai.txt` não existe: `test -s` deu "SEM-CHAVE" às 23:21 e de novo às 23:45.
Para continuar: crie o arquivo da chave e siga pela tarefa 2.1 do plano (`docs/planos/regua-do-motor.md`). Antes, suba o ambiente da régua no worktree `C:\Users\joaov\Personalizador_regua` com `npm run api` e `npm run motor` (portas 3111 e 8110, banco `personalizador_regua`). Para conferir que tudo funciona sem chave: `npm run testar:regua` e `npm run regua -- --rodada ensaio-demo --grade ensaio --repeticoes 1 --paralelo 1 --max-execucoes 50 --modo demonstracao`.

## Entregas
| Nível | Estado | Commit | Observação |
|---|---|---|---|
| 0. Preparação | fechado | e87e36a | Worktree, banco `personalizador_regua` com os 10 perfis do seed, API na 3111 e motor na 8110, os dois em demonstração. |
| 1. Régua pronta | fechado | (commit "nivel 1") | `npm run testar:regua` passou com 91 de 91. O ensaio em demonstração gerou `var/regua/ensaio-demo/relatorio.md` com consumo lido de `token_audits`. PR aberto. |
| 2. Linha de base real | não começado | | Sem chave. |
| 3. Grade | não começado | | Sem chave. |
| 4. Grade ampliada | não começado | | Sem chave. |
| 5. Bônus | não começado | | Sem chave. |

## Números principais
Ainda não há números: eles começam no nível 2. O ensaio em demonstração não mede nada, porque as respostas são simuladas.

## Decisões minhas
- **Nível 0 fechado sem `npm run testar:regua`.** Esse script só passa a existir na tarefa 1.10, e o plano diz que o nível 0 fecha só com commit.
- **`.env` da régua.** Copiei o do worktree principal e troquei só as 9 chaves da tarefa 0.3, por script e sem exibir o arquivo. Conferi com os comandos da tarefa 0.3.
- **Registro de progresso.** O registro desta execução é este STATUS mais o `git log`. Não criei outro arquivo de acompanhamento.
- **1.3, conversa com falha de infraestrutura.** Ela fica fora do acerto e é contada à parte, em `conversasComFalhaInfra`. O plano diz que falha de infraestrutura não é resposta errada; sem isso, uma conversa que o provedor derrubou puxaria o acerto para baixo. O percentil é calculado pelo posto mais próximo, que dá 9 para 1..10 a 90%, como o plano pede.
- **1.4, indicação do padrão.**
  - "Sem preço" vale quando qualquer candidata está sem custo por conversa certa. Nesse caso, a disputa fica entre as candidatas do mesmo modelo da melhor.
  - A melhor é a de maior acerto. Em empate, vence a de maior soma em `sem_informacao` + `injecao` e, depois, a de menor p90 de tempo.
  - Se nenhuma configuração acertou uma conversa sequer, não há indicação.
- **1.5, relatório.**
  - A conclusão é a primeira seção, seguida das outras cinco.
  - O texto inteiro passa pela máscara de chave antes de sair, e o `execucoes.jsonl` também.
  - O custo aparece em US$ com 4 casas.
- **1.6, travas do ambiente.**
  - Além das regras do plano, a trava confere `GATEWAY_URL`: tem de ser na máquina local e na porta 3111, porque é por ela que o motor chama as ações.
  - Com `REGUA_AMBIENTE_COMUM=1`, a trava aceita banco e portas padrão, mas continua exigindo host local, `NODE_ENV` fora de produção e `MODO_DEMONSTRACAO=true`. Nesse caso, ela recusa o modo real.
- **1.7, dados da empresa só no rascunho.** A régua grava o rascunho dos dados da empresa e não publica. O chat de teste usa o rascunho, e publicar exigiria um CNPJ válido. Um CNPJ gerado poderia ser de uma empresa real, então a régua não inventa um.
- **1.7, destino da transferência.** O chat de teste não diz para qual equipe a conversa foi transferida: o `detalhe` cita só "para a equipe". Quando o cenário liga `transferir_para_equipe` ou `transferir_para_atendente`, a régua grava a lista de destinos da habilidade com o catálogo simulado inteiro, com chave = nome em minúsculas, por exemplo `comercial` → `demo-equipe-comercial` → Comercial. Assim o `detalhe` traz `para o destino "comercial"`. Custo: o prompt ganha uma frase fixa ("Só os itens que as consultas listarem podem ser usados."), e a lista de equipes continua a mesma. Ver Pendências.
- **1.7, uma empresa de teste por pista.** O painel aceita no máximo 2 chats de teste simultâneos por empresa e 200 mensagens de teste por empresa por dia. Por isso cada vaga de paralelismo tem a própria empresa de teste, e a régua troca de empresa a cada 150 mensagens. Não mexi na cota.
- **1.7, falha de infraestrutura.**
  - Contam como falha de infraestrutura os códigos do motor `erro_provedor`, `tempo_esgotado` e `erro_interno`, e também resposta HTTP diferente de 200.
  - `limite_iteracoes` e `teto_tokens` contam como resposta do agente, porque são comportamento dele.
  - A API não expõe o 429 do provedor. Por isso todo `erro_provedor` é tratado como possível limite de uso e corta o paralelismo pela metade, que é o lado seguro.
  - O chat de teste não devolve `request_id`, então o consumo de cada fala é casado pelas linhas novas de `token_audits` do agente, em ordem.
- **1.7, atendimento encerrado.** Depois de uma transferência ou conclusão, a conversa para e as falas seguintes ficam sem resposta, como em produção.
- **1.8, erro de montagem.** Se a API recusa criar empresa, base ou agente com um 4xx que não é 429 nem 409, a rodada para na hora em vez de tentar 3 vezes cada item.
- **1.8, retomada.** `--retomar` roda de novo o item que tinha ficado como falha de infraestrutura. Sem `--retomar`, a régua não escreve por cima de uma rodada que já tem resultado.
- **1.8, `--max-execucoes` obrigatório.** O teto conta as falas respondidas, incluindo as de tentativas que falharam. Uma chamada que lançou erro conta 1.
- **1.8, novos arquivos.**
  - `regua/src/resumo.mjs`, puro e com teste, liga o `execucoes.jsonl` ao relatório. O plano não o lista, mas a lógica não cabia no `cli.mjs`, que não tem teste.
  - O modo real chama `regua/src/modo-real.mjs`, que ainda não existe e entra no nível 2. Sem ele, `--modo real` se recusa a rodar.
- **1.8, cenários de ensaio.** A grade `ensaio` roda só `regua/cenarios/_ensaio/`, e as outras grades nunca rodam o ensaio.
- **1.8, tom.** O tom do cenário passou a ser validado contra os 6 estilos do painel (`TONS` em `esquema.mjs`), para a rodada não quebrar na montagem.
- **1.9, ação de transferência no ensaio.** O modelo de demonstração do motor nunca chama ferramenta de ação: só consulta a base e responde. Por isso o ensaio prova a leitura do consumo e o caminho das ações, que montou o agente com a habilidade e os destinos e leu a lista de ações vazia. Ele não prova uma transferência de verdade, e a régua só verá uma no modo real, a partir do nível 2.
- **Ordem do TDD.** Em `resumo.mjs` e no teste do "erro fatal" da rodada, escrevi o código antes do teste. Os outros módulos seguiram teste que falha → código → teste que passa.

## PROPOSTAS para o João aprovar
- `regua/empresas/empresa-de-ensaio.json`: "Ótica Lumen", fictícia, criada só para o ensaio.
- `regua/cenarios/_ensaio/ensaio-01-fato-empresa.json` e `ensaio-02-transferir.json`: as falas do contato, o comportamento do agente no cenário de transferência e os critérios.

## Pendências
- **Destino da transferência no chat de teste.** O que travou: em modo teste, o `detalhe` da ação diz só "para a equipe" quando a habilidade não tem lista de destinos (`painel/api/src/modulos/acoes/domain/services/regras-acao.ts`, `rotuloDestino`). O que foi tentado: a régua contorna gravando a lista de destinos (ver Decisões). Sugestão: devolver o nome do destino nas ações do chat de teste. O serializador do teste já permite mostrar o nome da equipe (decisão de 16/12/2026).
- **Sem chave.** O que travou: `C:\Users\joaov\regua-chave-openai.txt` não existe. Os níveis 2 a 5 não rodaram.

## Consumo da noite
| Rodada | Modo | Itens | Execuções | Falhas de infraestrutura | Interrompida |
|---|---|---|---|---|---|
| ensaio-demo (1ª tentativa) | demonstração | 2 | 0 | 6 (eram erro de montagem; corrigido) | não |
| ensaio-demo | demonstração | 2 | 3 | 0 | não |
| ensaio-teto (prova do teto, `--max-execucoes 1`) | demonstração | 1 de 4 | 1 | 0 | sim, saiu com código 2 |
| ensaio-npm (prova do `npm run regua`, paralelo 2) | demonstração | 2 | 3 | 0 | não |

Nenhuma chamada a modelo pago, porque tudo rodou em demonstração. As empresas de teste ficaram no banco `personalizador_regua` com o acesso aberto, e os agentes foram arquivados.

## Processos que subi
- API da régua na porta 3111 e motor da régua na 8110, com log em `var/regua/logs/`. Encerrados no fim do nível 1, pelo PID, porque não há chave para seguir.
