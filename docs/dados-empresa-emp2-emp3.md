# Dados da empresa: EMP-2 e EMP-3 (DEV-364)

Feito em 18/12/2026. Registro do que entrou, das decisões que valeram e do que ficou pendente.
A especificação é `docs/especificacoes/dev-364-dados-empresa.md`; a ordem dos blocos é `docs/planos/ordem-de-implementacao-joao.md`.

## Decisões do João (18/12) aplicadas

- Rascunho e versões da empresa seguem o molde de `agent_versions`: RLS, versão imutável e hash na publicação.
- `tenants.nome` fica: é o nome interno da conta, definido pela Upp na criação.
- Nome mostrado no login e nas listas da Upp: o nome interno até a 1ª publicação dos dados da empresa; depois, o nome fantasia publicado. O rascunho não muda o nome mostrado.
- Sai `horario_atendimento` de `tenants`. `produtos` fica, esperando a E3.
- Setor, diferenciais e público-alvo ficam nos dois lugares (em `tenants` e no rascunho/versões) até o EMP-4, porque as instruções do agente ainda leem de `tenants`.
- CNPJ: conferido por `conferirCnpj`, guardado normalizado, pode repetir entre empresas (sem índice único), preenchido à mão. Obrigatório para publicar.
- A rota `/tenants/.../dados` fica como rota de transição até o EMP-6, para a tela atual continuar funcionando.
- Quem pode: CLIENTE_GESTOR e Upp editam, publicam, restauram e descartam; o leitor só lê.
- Dois gestores ao mesmo tempo: quem salva por último é recusado com aviso; nada se perde.

## EMP-2: banco e modelo

Tudo na `0001_inicial` (o banco de desenvolvimento foi recriado).

| Tabela | O que guarda | Proteções |
|---|---|---|
| `empresa_rascunhos` | Um rascunho por empresa: razão social, nome fantasia, CNPJ, setor, diferenciais, público-alvo, hash, revisão e quem gravou por último | RLS por empresa; o painel lê, cria e altera |
| `empresa_versoes` | Versões publicadas: número, dados (os seis campos), hash, nota, autor e data | RLS por empresa; o painel só lê e cria; gatilhos recusam UPDATE, DELETE e TRUNCATE; número único por empresa |

- O hash é o sha256 dos seis campos em ordem fixa (`hashDadosEmpresa`). O seed calcula igual, e um teste confere as duas cópias.
- A revisão do rascunho sobe 1 a cada gravação. A gravação só acontece se a revisão ainda for a que a tela leu.
- Criar empresa (API) e o seed criam o rascunho com o que já existe no cadastro: setor, diferenciais e público-alvo. Razão social, nome fantasia e CNPJ nascem vazios.
- Empresa que já existia sem rascunho ganha um na primeira leitura dos dados.

Rota de transição `/tenants/atual/dados` e `/tenants/:id/dados`:

- A leitura devolve `nome` (o nome mostrado) e `horarioAtendimento` sempre vazio, porque a tela ainda lê o campo.
- A gravação aceita setor, produtos, diferenciais e público-alvo, e o nome interno só pela Upp (o cliente recebe 403 `CAMPO_BLOQUEADO`, como antes).
- `horarioAtendimento` enviado é recusado com 400.

As instruções do agente continuam lendo `tenants` e usam o nome interno na linha "Empresa:", como antes. Elas não leem mais o horário de atendimento do cadastro.

## EMP-3: rotas

Para a conta cliente (a própria empresa) e, com o mesmo corpo, para a Upp em qualquer empresa (`/tenants/:id/empresa...`, papéis MASTER e UPP).

| Rota do cliente | O que faz | Quem |
|---|---|---|
| `GET /tenants/atual/empresa` | Devolve o rascunho (com a revisão), a última versão publicada e se há alterações não publicadas | gestor e leitor |
| `PATCH /tenants/atual/empresa` | Grava no rascunho só os campos enviados. Exige `revisaoBase` | gestor |
| `POST /tenants/atual/empresa/publish` | Publica o rascunho como versão nova. Corpo: `nota` e, opcional, `revisaoBase` | gestor |
| `GET /tenants/atual/empresa/versions` | Lista todas as versões, da mais nova para a mais antiga, sem paginação | gestor e leitor |
| `POST /tenants/atual/empresa/versions/:numero/restore` | Copia a versão para o rascunho. Só o rascunho muda. Corpo: `confirmar` e `revisaoBase`, opcionais | gestor |
| `POST /tenants/atual/empresa/discard` | O rascunho volta a ser igual à última versão publicada | gestor |

Recusas:

| Situação | Resposta |
|---|---|
| Salvar, publicar, restaurar ou descartar com revisão velha | 409 `RASCUNHO_DESATUALIZADO`, com a revisão atual: "Os dados da empresa foram alterados por outra pessoa. Atualize a tela para ver a versão mais recente." |
| CNPJ inválido ao salvar | 400, erro no campo `cnpj` |
| Publicar sem razão social, nome fantasia (2 a 120 caracteres) ou CNPJ válido | 400, erro por campo |
| Publicar sem nota ou com nota acima de 280 caracteres (mesmo limite dos agentes) | 400, erro no campo `nota` |
| Publicar sem mudança desde a última versão | 409 `SEM_ALTERACOES` |
| Restaurar por cima de alterações não publicadas, sem `confirmar` | 409 `CONFIRMACAO_NECESSARIA` |
| Restaurar versão que não existe | 404 `VERSAO_NAO_ENCONTRADA` |
| Descartar sem nada publicado | 409 `SEM_VERSAO_PUBLICADA` |
| Leitor tentando escrever | 403 |
| Cliente tentando alcançar outra empresa | 403, com `acesso.negado` na auditoria |

Auditoria (nunca com o conteúdo dos campos nem o CNPJ, só os nomes dos campos ou o número da versão):

- `tenant.dados_alterados` ao salvar o rascunho;
- `empresa.publicada` ao publicar;
- `empresa.versao_restaurada` ao restaurar;
- `empresa.rascunho_descartado` ao descartar.

## Decisões aprovadas depois da entrega

- **Aprovado pelo João, 18/12.** Descartar sem nada publicado responde 409 `SEM_VERSAO_PUBLICADA` ("Ainda não há dados publicados para voltar."). A especificação não define esse caso.
- **Aprovado pelo João, 18/12.** O evento de auditoria do descarte se chama `empresa.rascunho_descartado`. A especificação só nomeia os outros três.
- **Aprovado pelo João, 18/12.** A lista de versões traz número, nota, autor, data e qual é a vigente, sem os dados de cada versão. Ver o conteúdo de uma versão antiga é a DEV-366.
- **Aprovado pelo João, 18/12.** O rascunho de uma empresa nova nasce com o nome fantasia vazio (não copia o nome interno).
- **Aprovado pelo João, 18/12.** A linha "Empresa:" das instruções do agente usa o nome interno da conta até o EMP-4, mesmo depois da 1ª publicação.

## Pendente

- EMP-4: ligar os dados publicados às instruções do agente e ao teste, e tirar setor, diferenciais e público-alvo de `tenants`. Espera o texto da Upp e a E5.
- EMP-5 a EMP-7 e as telas (EMP-6): as telas novas não foram feitas. Da tela atual ("Sobre a empresa", no editor do agente) saiu só o campo "Horário de atendimento da equipe", por decisão do João em 18/12, para ninguém receber erro antes do EMP-6; o guia do cliente deixou de citar o campo.
- `produtos` continua em `tenants` e fora do rascunho, esperando a E3.
- DEV-366: ver o conteúdo de uma versão foi feito depois, no HIS-3 (`GET /tenants/atual/empresa/versions/:numero` e `GET /tenants/:id/empresa/versions/:numero`; gestor, leitor e Upp leem; devolve número, nota, autor, data, se é a vigente e os seis campos). Comparar versões (`/versions/compare`) não foi feito: espera o formato do C10 (E5).
- A Upp ainda não tem tela para editar o nome interno; a rota de transição aceita.

## Verificação

Rodado em 18/12/2026, com o banco de desenvolvimento recriado:

- typecheck da API e do web;
- `verificar:arquitetura`: sem violações;
- suíte inteira da API: 2356 passaram, 6 pulados, 1 a fazer;
- aceite: 114 de 114;
- navegador: 117 passaram, 2 pulados.

Testes novos, em `painel/api/src/modulos/empresas/tests/`: `dados-empresa.spec.ts`, `dados-empresa.integracao.spec.ts`, `dados-empresa-fluxo.integracao.spec.ts` e `dados-transicao.spec.ts`, mais um caso em `scripts/aceite/empresas.test.mjs`.
Os três primeiros foram escritos antes do código e falharam antes dele. O `dados-transicao.spec.ts` e o caso de aceite vieram junto com o código. Na correção do nome interno (decisão de 18/12), código e testes mudaram juntos.
