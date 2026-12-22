# EMP-4 (DEV-364): dados da empresa nas instruções do agente e na execução

Registro do bloco EMP-4, feito em 18/12/2026. Continua `docs/dados-empresa-emp2-emp3.md`.

## O que mudou

### De onde vêm os dados

- O atendimento real lê a versão **publicada** dos dados da empresa (`processar-mensagem.use-case.ts`).
- A conversa de teste lê o **rascunho** (`enviar-mensagem-teste.use-case.ts`).
- Antes da 1ª publicação, o atendimento usa só o nome interno da conta (`tenants.nome`) e os produtos, como antes.
- "Produtos e serviços" vem de `tenants` nas duas fontes, até a E3.
- Ponto único: `EmpresasApi.dadosParaInstrucoes(ctx, tenantId, fonte)`. `AgentesApi.dadosEmpresaParaExecucao(ctx, fonte, contato?, t?)` recebe a fonte (`'publicado'` ou `'rascunho'`).

### Bloco "Dados da empresa" das instruções

Dentro do bloco do cliente, nesta ordem (campo vazio = sem linha):

```
Empresa: <nome fantasia>
Razão social: <razão social>
Setor: ...
Produtos e serviços: ...
Diferenciais: ...
```

- "Empresa:" é o nome fantasia. Nome fantasia vazio usa o nome interno da conta.
- O nome vem de uma função só, `nomeDaEmpresaNasInstrucoes` (`agentes/domain/services/empresa-nas-instrucoes.ts`). O `{{empresa}}` da saudação e do encerramento (SAU-4) usa a mesma função: o nome vai ao motor em `empresa.nome`.
- Havendo algum dado, logo depois do fechamento do bloco vem a instrução fixa `INSTRUCAO_DADOS_EMPRESA` (`prompt-compiler.ts`), fora do bloco do cliente: os dados são informação confirmada e o agente responde com eles mesmo quando a base de conhecimento não traz o assunto, sem acrescentar nada (correção do erro "fato da empresa", 19/12/2026).
- Com razão social, depois dela vem a instrução fixa `INSTRUCAO_RAZAO_SOCIAL` (`prompt-compiler.ts`), fora do bloco do cliente. O texto é o do rascunho parte 1, seção 9, num lugar só, com o comentário "aguardando aprovação da Upp".
- O CNPJ não entra.
- O horário de atendimento não entra (é do agente, outro bloco). A constante `INSTRUCAO_HORARIO_ATENDIMENTO` ficou no código, sem uso, como texto de partida do HOR-4 (`docs/especificacoes/dev-364-horarios.md`).
- A subseção `### Contato atual` continua no fim, depois da instrução da razão social.

### Banco

- `tenants` perdeu `setor`, `diferenciais` e `publico_alvo` (direto na `0001_inicial`). Eles vivem só no rascunho e nas versões da empresa.
- `produtos` fica em `tenants`, esperando a E3.
- A criação de empresa (`POST /tenants`) ainda aceita setor, diferenciais e público-alvo: eles vão só para o rascunho.
- A rota de transição `/tenants/.../dados` aceita só o nome interno (só a Upp) e produtos. Setor, diferenciais, público-alvo e horário são recusados (400). A leitura não traz mais esses campos.
- Empresa sem rascunho ganha um rascunho vazio na primeira leitura.
- Seed atualizado. O banco de desenvolvimento foi recriado.

### Editor do agente

- A etapa "Sobre a empresa" passou a se chamar **"Produtos e serviços"** (curto: "Produtos"). O nome é provisório: **PENDENTE**, texto para a Upp. O id interno continua `empresa`.
- A etapa mostra só "Produtos e serviços" (gravação automática, como antes) e um link para a tela "Sobre a empresa" (`/empresa`).
- O guia do cliente foi ajustado nos três trechos que citavam a etapa.

### Contrato

`contrato/README.md`, seção "Dados da empresa no prompt": fontes publicado e rascunho, linhas do bloco, instrução da razão social, CNPJ e horário fora. O motor não mudou.

## Decisões tomadas neste bloco (a confirmar)

- A estimativa de consumo do editor (`EstimadorConsumo`) usa o **rascunho**, como o chat de teste.
- Rascunho com nome fantasia em branco: a linha "Empresa:" usa o nome interno da conta.

## Não feito (fora do bloco)

- ~~**PENDENTE (E5):** o indicador de "testada" não reage à mudança do rascunho da empresa.~~ Feito depois (João, 18/12, como dono da E5; respostas, seção 5.4, item 56): ver "Indicador de testada", abaixo.
- EMP-5: a trava de publicar o agente sem empresa publicada.

## Indicador de "testada" (parte que faltou, 18/12/2026)

Decisão (João, 18/12, como dono da E5; respostas, seção 5.4, item 56): mudar o rascunho da empresa marca o agente como "não testado", porque o teste usa o rascunho da empresa.

- `agents.teste_hash` passa a guardar a **identidade do teste**: a identidade de comportamento do rascunho do agente junto com a **impressão do rascunho da empresa** (`agentes/domain/services/identidade-do-teste.ts`).
- A impressão é o hash do texto da empresa como ele entra nas instruções do chat de teste (`dados` e `publicoAlvo`, sem o contato). Só muda quando muda o que o agente recebe. Voltar ao mesmo texto volta a valer.
- A identidade de comportamento em si não muda: versões, "prompt desatualizado" e snapshot continuam sem a empresa.
- Valem com a empresa: `testeValido` do editor (`GET /agents/:id`), da validação (`GET /agents/:id/validation`) e do chat de teste, e o `testada` da auditoria ao publicar.
- O chat de teste lê a impressão **antes** de executar e a passa a `registrarTesteValido`. Se o rascunho da empresa mudar durante o teste, nada é marcado, como já acontece com o rascunho do agente.
- Um `teste_hash` gravado antes desta mudança não vale mais: o agente aparece "não testado" até testar de novo (a v2 não tem produção).

## Textos PENDENTE

- Nome da etapa: "Produtos e serviços"; nome curto: "Produtos" (`vocabulario.ts`).
- Frase da etapa: "Razão social, nome fantasia, CNPJ, setor, diferenciais e público-alvo ficam na tela Sobre a empresa." e o link "Abrir Sobre a empresa" (`SobreAEmpresa.tsx`).
- Guia do cliente (`_guias/cliente.ts`): os três trechos reescritos.
- `INSTRUCAO_RAZAO_SOCIAL`: texto do rascunho parte 1, seção 9, aguardando aprovação da Upp. O rótulo "Razão social:" do bloco também é provisório.

## Retratos do compilador

Nenhum retrato mudou. Os dados da empresa não entram no prompt compilado: o motor troca o marcador a cada execução.

## Motor

O teste do marcador (`motor/tests/test_execucao.py`) usa texto livre no lugar dos dados da empresa. Não precisou de ajuste.

## Verificação

Rodado em 18/12/2026, com o banco de desenvolvimento recriado:

- typecheck da API e do web;
- `verificar:arquitetura`: sem violações;
- `testar:api`: 2365 passaram, 6 pulados, 1 a fazer;
- `testar:motor`: 630 passaram;
- `testar:aceite`: 114 de 114;
- `testar:web`: 142 passaram, 2 pulados (os dois de "Testar base", já pulados antes).

Testes escritos antes do código (falharam antes dele):

- `painel/api/src/modulos/agentes/tests/dados-empresa-instrucoes.spec.ts`: bloco com nome fantasia e razão social, sem CNPJ e sem horário; nome antes da 1ª publicação.
- `painel/api/src/modulos/agentes/tests/dados-empresa-instrucoes.integracao.spec.ts`: no Postgres, publicado e rascunho, antes e depois da 1ª publicação; colunas que saíram de `tenants`.
- `atendimento.integracao.spec.ts` e `teste.integracao.spec.ts`: o atendimento pede `publicado` e o teste pede `rascunho`.
- `empresas/tests/dados-transicao.spec.ts`: a rota de transição sem setor, diferenciais e público-alvo.
- `painel/web/e2e/agentes.spec.ts`: a etapa nova, com captura `dados-empresa/editor-etapa-produtos.png`.

Saiu `agentes/tests/dados-empresa-horario.spec.ts`: testava o horário no bloco da empresa, que saiu.
