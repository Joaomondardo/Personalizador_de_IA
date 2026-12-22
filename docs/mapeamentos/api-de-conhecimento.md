# Mapeamento: API de conhecimento do cliente (E3.4)

22/12/2026 · Só mapeamento. Nada foi construído.

> **Situação: fora da v2, registrada como item futuro** (João, 18/12; `docs/respostas-luciano-2026-12-17.md`, item 42, decisão 4). Este arquivo registra o que é preciso para viabilizar, como a task pede. Onde diz **PROPOSTA**, é sugestão técnica ainda sem decisão. Onde diz **PENDENTE**, falta resposta da Upp ou do cliente.

**Fontes:** `docs/referencia/Personalizador_de_agentes_v2_mapeamento_e_tasks.pdf` (E3.4 e decisão 4), `docs/especificacoes/dev-363-base-de-conhecimento.md` (P11) e o código da `main` em 2db8b3e.

## 1. O que é

Alguns clientes já guardam o conteúdo em outro sistema (central de ajuda, catálogo, sistema próprio). A ideia é o agente usar esse conteúdo sem que alguém precise copiá-lo à mão para a base.

Não faz parte: gravar dados no sistema do cliente, nem executar ações nele.

## 2. Dois caminhos

| | A. Copiar para a base de tempos em tempos | B. Consultar a API durante a conversa |
|---|---|---|
| Como funciona | Uma rotina lê a API e atualiza os itens da base | O agente chama a API a cada dúvida |
| Se a API cair | O agente responde com a última cópia | O agente fica sem a informação |
| Atualidade | Atraso igual ao intervalo da rotina | Na hora |
| Tempo de resposta | Não muda | Soma o tempo da API do cliente |
| Dados do contato | Não saem do sistema | A pergunta do contato vai para o sistema do cliente |
| Teste e histórico | A versão do agente aponta uma revisão da base | A resposta pode mudar sem nenhuma versão nova |

**PROPOSTA:** começar pelo caminho A. O B só se justifica para dado que muda a todo momento, como preço e estoque, e merece um mapeamento próprio.

## 3. O que já existe e o que falta (caminho A)

Caminhos relativos a `painel/api/src`.

| Peça | Hoje | O que falta |
|---|---|---|
| Leitura de endereço externo | `modulos/conhecimento/infrastructure/adapters/buscador-link.seguro.ts`: até 3 redirecionamentos, limite de tempo e de tamanho | Só lê página HTML ou texto, sem autenticação. Falta ler JSON, enviar a credencial e paginar |
| Proteção contra endereço interno | `modulos/conhecimento/domain/guarda-ssrf.ts` | Reaproveita. Aceita `http`; com credencial, exigir `https` e não repassar a credencial em redirecionamento para outro endereço |
| Guarda da credencial | `compartilhado/infrastructure/cifra.ts` (`CifraCredenciais`) | Onde guardar por empresa, e a tela para cadastrar, trocar e remover |
| Processamento do texto | `modulos/conhecimento/application/use-cases/processar-item.use-case.ts`, pela fila | Reaproveita depois que o conteúdo virar texto |
| Tipo do item | `DOCUMENTO`, `LINK` e `FAQ` (`TipoItem`, `prisma/schema.prisma`) | Um tipo novo e o identificador do conteúdo no sistema do cliente, para atualizar em vez de duplicar. Exige migração |
| Rotina periódica | Há rotinas parecidas (coleta dos números, retenção); a base não tem nenhuma, nem para os links | A rotina, com trava para não rodar duas vezes e registro da última leitura |
| Revisões | A base guarda revisões, e o agente usa a revisão escolhida | Decidir quando a revisão nova vale (seção 4, item 4) |
| Cards obrigatórios | `card_id` no item; só item pronto conta para publicar | Dizer a qual card pertence cada conteúdo recebido |

## 4. O que precisa ser respondido antes

1. **PENDENTE (Upp):** existe um cliente interessado, com API documentada e ambiente de teste? Sem um caso real, o formato seria adivinhado.
2. **PENDENTE (cliente):** tipo de acesso (chave, usuário e senha, OAuth), formato da resposta, paginação, limite de chamadas e se há como pedir só o que mudou.
3. **PENDENTE (Upp):** intervalo de atualização e volume máximo por empresa.
4. **PENDENTE (Upp):** o conteúdo atualizado vale na hora ou espera revisão? Hoje, uma revisão nova da base **não** muda o agente publicado: alguém precisa escolher a revisão e publicar. Valer na hora quebra essa regra e deixa entrar conteúdo que ninguém testou.
5. **PENDENTE (Upp):** o que fazer quando um conteúdo some no sistema do cliente. **PROPOSTA:** arquivar o item e avisar; se a leitura vier vazia ou com erro, não arquivar nada.
6. **PENDENTE (Upp):** quem cadastra a integração: o cliente ou só a Upp. **PROPOSTA:** só a Upp no começo.

## 5. Riscos

- **Custo:** cada conteúdo novo ou alterado gera uma chamada paga de embedding. A rotina precisa comparar o conteúdo e processar só o que mudou.
- **Conteúdo malicioso ou errado:** o texto vem de fora. O motor já entrega os trechos da base ao modelo como dado delimitado, o que reduz o risco de instrução escondida, mas não o elimina.
- **Dados pessoais:** a API pode devolver mais do que o necessário. Ler só os campos combinados e não registrar o conteúdo em log.
- **Credencial:** pedir acesso só de leitura. Nunca mostrar a credencial de volta na tela nem gravar em log.
- **Falha silenciosa:** a API pode parar sem ninguém notar. A tela precisa mostrar a última atualização e o erro.

## 6. Entregas, quando for aprovado (PROPOSTA)

1. Leitura manual de uma API real, em homologação: credencial, formato e transformação em itens da base.
2. Atualização sem duplicar: identificador externo, comparação do conteúdo e arquivamento.
3. Rotina periódica com trava, registro e aviso de erro.
4. Tela da Upp para cadastrar e acompanhar.

Cada entrega com testes automatizados e sem chamada paga. Não há estimativa de prazo: depende das respostas da seção 4.

## 7. Alternativas que já funcionam

- **Link público:** se a central de ajuda do cliente é aberta, cada página pode entrar na base como link. O sistema lê uma vez; não relê sozinho.
- **Arquivo:** o cliente exporta o conteúdo e envia como documento.

## 8. Conclusão

É viável. Fica como item futuro até existir um cliente com API documentada (seção 4, item 1).
