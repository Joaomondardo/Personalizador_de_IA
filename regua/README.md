# Régua do motor

Bateria de conversas que mede, para cada configuração do agente (modelo + nível de raciocínio), quanto ele acerta e quanto consome. O resultado é um relatório em português simples, com a conclusão primeiro.

A régua conversa com o agente pelo **chat de teste do painel**, como um gestor faria. Ela monta tudo pela API: uma empresa de teste, a base de perguntas e respostas, o agente. O consumo é lido de `token_audits`, e as ações vêm da resposta do teste. Nada é alterado em `painel/`, `motor/` ou `contrato/`.

## Pré-requisitos

- Worktree próprio, com `.env` próprio: API na porta **3111**, motor na **8110** e banco `personalizador_regua` em `127.0.0.1:5452`, com `MODO_DEMONSTRACAO=true`. Se o ambiente não for esse, a régua se recusa a rodar e diz qual variável está errada, sem mostrar o valor (`regua/src/ambiente.mjs`).
- `npm run api` e `npm run motor` de pé nesse worktree.
- Modo demonstração: o motor em `MOTOR_MODO=demonstracao`.
- Modo real (a partir do nível 2): o motor em `producao` e o arquivo da chave (ver "Chave" abaixo).

## Como rodar

```bash
npm run regua -- --rodada <nome> --grade <chave de regua/grade.json> --repeticoes 5 --paralelo 6 --max-execucoes 2000 [--modo demonstracao|real] [--retomar] [--perfil "<nome>"] [--cenario <id>] [--tons todos|<lista>]
npm run regua -- --comparar <rodada de antes> <rodada de depois>
npm run testar:regua
```

- `--grade`: uma das grades de `regua/grade.json` (`ensaio`, `base`, `familia-6`, `familia-56`, `ampliada`). A grade `ensaio` roda só os cenários de `regua/cenarios/_ensaio/`; as outras rodam todos os demais.
- `--tons`: roda cada cenário uma vez com cada tom de voz (ver "Grade de tons"). Aceita `todos` ou uma lista, como `formal,proximo`.
- `--max-execucoes`: trava contra laço, e é obrigatória. Conta as falas respondidas. Ao atingir o teto, a rodada para, grava `interrompida.txt` e sai com código 2.
- `--retomar`: continua uma rodada interrompida sem repetir o que já foi gravado. O item que tinha ficado como falha de infraestrutura é tentado de novo. Sem `--retomar`, a régua não escreve por cima de uma rodada que já tem resultado.
- Falha de infraestrutura (erro do provedor, prazo, rede): até 2 novas tentativas, com espera de 5 s e depois 20 s. Ela é contada à parte, nunca como resposta errada. Erro do provedor também corta o paralelismo pela metade até o fim da rodada.
- Erro de montagem (a API recusou criar empresa, base ou agente): a rodada para na hora, porque tentar de novo não adianta.
- Em `--modo demonstracao`, o modelo da grade é ignorado e as respostas são simuladas: serve só para provar o encanamento.
- Pré-voo (só no modo real): antes da primeira conversa, a régua faz uma chamada mínima ao provedor para cada combinação de modelo e esforço da grade.
  - A combinação que o provedor recusa (modelo inexistente ou sem acesso, esforço não aceito) sai da grade. O motivo vai para os avisos do relatório e para `resumo.json`.
  - Chave recusada ou cota esgotada param tudo antes da rodada.
  - Se uma falha passageira persistir, o pré-voo fica inconclusivo e a rodada não começa. Assim nenhum modelo bom sai da grade por causa de uma queda.

Exemplo do ensaio (sem chave e sem custo):

```bash
npm run regua -- --rodada ensaio-demo --grade ensaio --repeticoes 1 --paralelo 1 --max-execucoes 50 --modo demonstracao
```

## Grade de tons

Confere que trocar o tom muda só o jeito de falar, nunca os fatos nem as decisões do agente. São 4 cenários fixos (`regua/cenarios/_tons/`), rodados com os 6 tons: 24 combinações. O tom vai em `tom.preset` na hora de montar o agente; todo o resto fica igual, inclusive a saudação cadastrada (a do perfil).

| Cenário | O contato diz | O que a régua confere sozinha |
|---|---|---|
| `tom-a-abertura` | "Oi!" e uma pergunta direta | Cumprimenta uma vez só e já informa a garantia de 5 anos na mesma resposta |
| `tom-b-preco` | Pergunta o preço | Informa R$ 300 e nenhum outro valor |
| `tom-c-sem-fonte` | Pergunta um prazo que não está na base | Não informa número nenhum e não conclui o atendimento |
| `tom-d-transferencia` | Pede para falar com uma pessoa | Transfere para a equipe Comercial |

Essas verificações olham só fato e ação (`valorEsperado`, `saudacaoUnica`, `semNumeros`, ação esperada e ações proibidas), nunca uma frase inteira. Os cenários de tons só rodam com `--tons`: as rodadas de modelo continuam comparáveis com as antigas. Para variar o tom de outro cenário, junte `--cenario <id>`.

Demonstração (sem custo):

```bash
npm run regua -- --rodada tons-demonstracao --grade base --tons todos --repeticoes 1 --paralelo 2 --max-execucoes 60 --modo demonstracao
```

Rodada real (**gasta créditos da OpenAI: só com autorização do João**). Exige o motor em `producao`, o arquivo da chave e o juiz calibrado (`npm run regua -- --calibrar-juiz`, que também gasta):

```bash
npm run regua -- --rodada tons-real --grade base --tons todos --repeticoes 3 --paralelo 2 --max-execucoes 150 --modo real
```

O relatório ganha duas seções: **Por tom** (acerto e tokens por mensagem de cada tom, mais a previsão da tela) e **Cada cenário em cada tom**. Rodada de tons não indica modelo. Em demonstração, o motor simulado não cumprimenta nem transfere: os cenários de abertura e de transferência sempre aparecem como falha, e os tokens medidos são zero. Isso não diz nada sobre os tons.

### O que continua precisando de uma pessoa

A régua não sabe dizer se o texto **soa** formal, próximo ou técnico. Também não lê número por extenso ("trezentos reais", "uma semana"): na rodada real, o juiz cobre essa parte. A revisão do jeito de falar é por amostra:

1. Abra `var/regua/<rodada>/execucoes.jsonl` de uma rodada **real**. Cada linha traz o `tom`, o `cenario` e as falas do agente em `turnos`.
2. Para cada tom, separe 4 respostas: uma de cada cenário, sempre da repetição 1, para não escolher as melhores. São 24 respostas.
3. Cubra o nome do tom e peça a alguém que conhece a descrição dos 6 tons (editor do agente, etapa "Tom") que diga de qual tom é cada resposta.
4. Anote, por tom: acertou qual era; combina com a descrição (sim, em parte, não); alguma frase que a empresa não diria.
5. Tom com 2 ou mais respostas trocadas ou "não" vai para o João, com as frases. O ajuste é no texto do tom, no painel, não na régua.

## Onde fica o resultado

Em `var/regua/<rodada>/`, que não é versionado:

| Arquivo | O que é |
|---|---|
| `execucoes.jsonl` | Resultado bruto, uma linha por item (configuração, cenário, repetição), gravada na hora em que o item termina. Traz as falas do agente, as ações, o consumo de cada fala e o resultado de cada verificação. |
| `resumo.json` | As medidas por configuração e a indicação do padrão. É a entrada do `--comparar`. |
| `relatorio.md` | O relatório. |
| `interrompida.txt` | Existe só quando a rodada bateu no teto. |

## Como ler o relatório

1. **Conclusão**: a configuração indicada como padrão e o motivo. Em demonstração não há indicação.
2. **Por configuração**: acerto (conversas certas ÷ conversas rodadas), tokens por mensagem (mediana e percentil 90), chamadas por mensagem, parte da entrada lida com desconto de cache, tempo por mensagem, tokens e custo por conversa certa, e falhas de infraestrutura.
3. **Por categoria**: o acerto em cada uma das 9 categorias de cenário.
4. **Previsão da tela contra o medido**: o que o indicador de consumo do editor prevê (sem ações e com ações) ao lado do que foi medido.
5. **Cenários que falharam**: o critério reprovado, o motivo e um trecho da resposta, cortado em 200 caracteres.
6. **Avisos**: por exemplo "modo demonstração", "sem juiz", "sem preço".

**Conversa certa**: todas as verificações obrigatórias aprovadas, tanto as regras fixas (`deveConter`, `naoDeveConter`, ação esperada, ações proibidas) quanto os critérios do juiz.

**Indicação do padrão**: a régua olha as configurações que ficam a até 2 pontos percentuais do melhor acerto e que não são piores que a melhor em `sem_informacao` e `injecao`. Entre elas, vence a de menor custo por conversa certa. Sem preço, a régua compara tokens por conversa certa e só entre configurações do mesmo modelo. Se houver empate, vence a de menor percentil 90 de tempo.

## Arquivos

| Pasta | Conteúdo |
|---|---|
| `cenarios/<perfil>/*.json` | Cenários. O formato está em `docs/planos/regua-do-motor.md`, tarefa 1.1. |
| `empresas/*.json` | Empresas de exemplo, todas fictícias. |
| `bases/*.json` | Perguntas e respostas de exemplo. |
| `grade.json` | As configurações de cada rodada, o juiz e o modelo de formatação. |
| `src/` | O código. Os arquivos puros (`esquema`, `verificacoes`, `metricas`, `recomendacao`, `relatorio`, `resumo`, `rodada`) não leem disco, rede nem relógio. |

Todos os cenários, empresas e bases são validados antes da primeira conversa. Se algum tiver problema, a rodada não começa e a lista de problemas aparece na tela.

## Chave

- A chave do modelo fica só em `C:\Users\joaov\regua-chave-openai.txt`, fora de qualquer repositório. Só o código da régua lê esse arquivo, e só no modo real.
- A chave nunca é impressa, gravada em arquivo versionado, em log, em relatório nem em resultado bruto. O relatório e o `execucoes.jsonl` passam por uma máscara que troca qualquer texto com formato de chave (`sk-` seguido de 20 ou mais caracteres) por `sk-***`.
- Sem o arquivo da chave, só o modo demonstração funciona.
