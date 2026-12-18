# Cards da base para os 4 modelos em rascunho

> Especificação. Só documentação. **Tudo aqui é PENDENTE**, para o João aprovar.
> Modelos: **Vendedor, Customer Success, Suporte e Gestor de Atendimento**, que ficam em rascunho até a Upp validar (`docs/respostas-luciano-2026-12-17.md`, seção 5.4, item 35).
> Regras da versão enxuta (item 53): **3 a 4 cards por agente, de 1 a 3 obrigatórios**, só os formatos que já funcionam (texto, pergunta e resposta, PDF, imagem e link).
> Formato: o mesmo dos 4 modelos aprovados, no PR #9 do Deivity (branch `feat/e3-base-cards`, ainda não juntado):
> - **id**, **título**, **para que serve**, **orientações** (o que o cliente preenche), **exemplo** e **obrigatório** (`painel/api/scripts/lib/seed-dados.mjs`, `CARDS_BASE`);
> - o card é dado do catálogo (`cardsBase` do perfil; contrato em `docs/contratos/contratos-joao-com-outras-tasks.md`, na branch).
> Fontes de cada card: as fichas do Ruda (`docs/especificacoes/dev-361-perfis-de-agente/`) e a matriz da DEV-363 (`docs/especificacoes/dev-363-base-de-conhecimento.md`). Cada card cita a seção de onde saiu.

## 1. Regras seguidas (as mesmas dos 4 aprovados)

- **Ficam fora da base**, como nos aprovados (comentário de `CARDS_BASE` no PR #9):
  - dados da empresa: vêm de "Sobre a empresa";
  - horários: são do agente;
  - transferência, follow-up e CRM: são da Upp e das habilidades.
- **Arquivo nunca é obrigatório:** todo card obrigatório aceita texto. PDF, imagem e link entram como complemento.
- **O quarto card é "Perguntas frequentes", opcional**, como nos 4 aprovados, quando o modelo conversa com cliente final.
- O que a ficha diz que é **configurado pela Upp** (critérios de risco, matriz de prioridade, fórmulas e metas) **não** vira card do cliente.
- **Exemplos:** só repetem regras que a ficha ou a matriz já trazem. Onde não há nada na fonte, o exemplo fica **PENDENTE**. Não há dado de cliente real.

## 2. Vendedor

Fontes: ficha 004 (seções 2, 4 e 6; a ficha diz que a Bianca é referência, **não** a definição do modelo, seção 8) e DEV-363, seção 16.

| id | Título | Para que serve | Orientações | Exemplo | Obrigatório | Fonte |
|---|---|---|---|---|---|---|
| `produtos-servicos` | Produtos e serviços | O que a empresa vende, para quem serve cada item e quanto custa. | Produto ou serviço; Descrição e o que inclui; Preço ou "sob consulta"; Benefícios aprovados; Imagem ou catálogo em PDF (opcional) | "Não aceitar apenas nome e preço" (regra da matriz). Exemplo de item: **PENDENTE** | sim | DEV-363 16.2; ficha 004, seção 4 ("usa somente preços, links e fotos oficiais") |
| `condicoes-negociacao` | Condições e limites de negociação | O que o agente pode oferecer e o que é sempre decisão da equipe. | Formas de pagamento e parcelamento aceitos; Descontos permitidos e quando precisam de aprovação; Garantia e prazos oficiais; Link de compra de cada produto; O que o agente nunca concede | Enviar o link de compra só depois de um aceite claro. | sim | DEV-363 16.3 e 16.9; ficha 004, seções 2 e 4 |
| `objecoes` | Objeções e respostas aprovadas | Responder objeções com respostas verdadeiras e aprovadas pela empresa. | Objeção (preço, prazo, concorrente, prioridade); Resposta aprovada; O que não pode prometer ou afirmar | Não prometer resultado garantido. | sim | DEV-363 16.6; ficha 004, seções 2 e 4 |
| `perguntas-frequentes` | Perguntas frequentes | Respostas prontas de vendas. | Pergunta e resposta | **PENDENTE** | não | padrão dos aprovados |

Ficam fora: follow-up e cadência (DEV-363 16.10) e encaminhamento e fechamento (16.11), pela regra da seção 1. Concorrência (16.7) e materiais de venda (16.8) são "Recomendado" na matriz e não cabem no limite de 4 cards. **PENDENTE:** se algum deles substitui as perguntas frequentes.

## 3. Customer Success

Fontes: ficha 006 (seções 3, 4, 9 e 13) e DEV-363, seção 17.

| id | Título | Para que serve | Orientações | Exemplo | Obrigatório | Fonte |
|---|---|---|---|---|---|---|
| `o-que-foi-contratado` | O que o cliente contratou | Orientar sobre os produtos, planos e funcionalidades contratados. | Produto, serviço ou plano; Para que serve; Funcionalidades incluídas em cada plano; Material oficial em PDF ou link (opcional) | **PENDENTE** | sim | DEV-363 17.2; ficha 006, seção 3 ("serviços ou módulos contratados") |
| `implantacao` | Implantação (onboarding) | Acompanhar os primeiros passos e saber quando a implantação terminou. | Etapas, da contratação à ativação; Dados e acessos pedidos ao cliente (nunca senha); O que é do cliente e o que é da empresa; Como saber que terminou | Pedir os acessos necessários, sem pedir senha. | sim | DEV-363 17.3; ficha 006, seções 4 e 6 |
| `duvidas-de-uso` | Dúvidas de uso e procedimentos | Responder como usar o que foi contratado, com a documentação oficial. | Dúvida; Passo a passo; Como confirmar que resolveu; Quando passar para o Suporte | Erro, indisponibilidade ou integração vão para o Suporte Técnico. | sim | DEV-363 17.4 e 17.5; ficha 006, seções 5 e 8 |
| `perguntas-frequentes` | Perguntas frequentes | Respostas prontas de acompanhamento. | Pergunta e resposta | **PENDENTE** | não | padrão dos aprovados |

Ficam fora:
- critérios de risco e cadência de acompanhamento: a ficha 006 (seção 13) diz que são **configurados pela Upp**;
- encaminhamento (DEV-363 17.12), pela regra da seção 1;
- cobrança e planos (17.6) e SLA (17.7): **PENDENTE** se entram, porque a ficha manda cobrança para o Financeiro (seção 8).

## 4. Suporte

Fontes: ficha 007 (seções 3, 4, 5, 6, 10 e 14). A DEV-363 não tem matriz própria de Suporte; as seções 17.4 e 17.5 (CS) são parecidas e serviram de apoio.

| id | Título | Para que serve | Orientações | Exemplo | Obrigatório | Fonte |
|---|---|---|---|---|---|---|
| `produtos-atendidos` | Produtos e serviços atendidos | Saber de qual produto, serviço ou módulo é a dúvida. | Produto ou módulo; O que faz; Versões ou planos; Limitações conhecidas | **PENDENTE** | sim | ficha 007, seções 3 e 10 ("versões e limitações conhecidas") |
| `procedimentos` | Procedimentos de solução | Orientar só procedimentos documentados, seguros e reversíveis. | Problema ou sintoma; Passo a passo; Resultado esperado; Cuidados; Tutorial em PDF, imagem ou link (opcional) | Confirmar com o cliente se o passo resolveu antes de encerrar. | sim | ficha 007, seções 4, 6 e 13; DEV-363 17.5 |
| `o-que-perguntar` | O que perguntar antes de orientar | Coletar só o necessário para entender o problema. | Dados a pedir por tipo de problema (o que tentou fazer, o que esperava, o que aconteceu, mensagem de erro, desde quando); O que nunca pedir | Nunca pedir senha, token ou código de acesso. | sim | ficha 007, seções 3 e 5 |
| `perguntas-frequentes` | Perguntas frequentes | Respostas prontas de suporte. | Pergunta e resposta | **PENDENTE** | não | ficha 007, seção 10 ("perguntas frequentes") |

Ficam fora: classificação e prioridade, horários de cobertura e critérios de encaminhamento. A ficha 007 (seção 14) diz que são **configurados pela Upp**.

## 5. Gestor de Atendimento

Fontes: ficha 008 (seções 4, 7, 10, 14 e 15). A DEV-363 não tem matriz para este modelo.

Este modelo é diferente dos outros três. Ele não conversa com cliente final, e os números da operação vêm do Uppchannel, não da base (`docs/especificacoes/gestor-de-atendimento-dados.md`). Por isso os cards abaixo guardam só o que a empresa define. Não há card de perguntas frequentes.

| id | Título | Para que serve | Orientações | Exemplo | Obrigatório | Fonte |
|---|---|---|---|---|---|---|
| `equipes-responsaveis` | Equipes e o que cada uma atende | Agrupar e explicar os números por equipe. | Equipe; O que atende; Papel responsável (cargo, não nome de pessoa) | **PENDENTE** | sim | ficha 008, seção 10 ("estrutura de equipes, departamentos, papéis e responsáveis") |
| `metas-prazos` | Metas e prazos do atendimento | Comparar os números com o que a empresa espera. | Indicador; Meta; Horário que vale; Regra de prioridade | **PENDENTE** | **PENDENTE** (ver abaixo) | ficha 008, seções 7 e 10 ("base de metas e SLAs") |
| `criterios-qualidade` | Critérios de qualidade | Avaliar amostras de atendimento com critérios aprovados pela empresa. | Critério; Como avaliar; Exemplo de atendimento bom e ruim | **PENDENTE** | não | ficha 008, seções 4 e 15 ("rubricas objetivas e aprovadas pela empresa") |

**PENDENTE no `metas-prazos`:** a ficha 008 se contradiz.
- A seção 10 fala numa "base de metas e SLAs".
- A seção 14 diz que metas e fórmulas são "configuráveis pela Upp" e que alterar indicadores oficiais é "bloqueado para o cliente".

Se for da Upp, o card sai, e o modelo fica com 2 cards, abaixo do mínimo de 3. Nesse caso, falta decidir que card entra no lugar.

## 6. Resumo

| Modelo | Cards | Obrigatórios |
|---|---|---|
| Vendedor | 4 | 3 |
| Customer Success | 4 | 3 |
| Suporte | 4 | 3 |
| Gestor de Atendimento | 3 | 1 ou 2 (`metas-prazos` PENDENTE) |

Todos dentro da regra do item 53 (3 a 4 cards, de 1 a 3 obrigatórios), menos o caso do Gestor em que `metas-prazos` sai.

## 7. Perguntas abertas

1. Aprovar as listas acima, modelo por modelo (João).
2. Vendedor: concorrência ou materiais de venda entram no lugar das perguntas frequentes?
3. Customer Success: cobrança, planos e SLA entram na base do CS ou ficam com o Financeiro e a Upp?
4. Gestor de Atendimento: metas e prazos são preenchidos pelo cliente (card) ou configurados pela Upp? Se for pela Upp, qual card entra no lugar?
5. Os exemplos marcados PENDENTE: o João escreve, ou ficam como nos aprovados (exemplos inventados, sem dado real)?
6. Ao aprovar, quem passa os cards para `CARDS_BASE` no seed? A E3 é do João (item 84); o código do PR #9 fica com a FRENTE A.
