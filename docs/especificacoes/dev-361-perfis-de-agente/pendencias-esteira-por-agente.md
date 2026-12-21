# Pendências da esteira por agente

> Documento do Ruda (DEV-361), de 20/12. Lista o que precisa ser decidido antes de programar a [esteira por agente](esteira-por-agente.md).
> Para conversar com o João. O que muda comportamento vai também para o Wesley, antes de começar (seção 4).
> **Dados fictícios:** este arquivo não cita cliente, pessoa, telefone, link ou ID real.
> Cada item traz: o que é, por que importa, as opções, a sugestão do Ruda e quem decide. A linha **Decisão** fica em branco para preencher na conversa.

## Como usar

1. Comece pela ordem sugerida da seção 6: alguns blocos mudam a estrutura de todos os agentes e precisam vir antes.
2. Preencha a linha **Decisão** de cada item.
3. Com as decisões feitas, a esteira e o catálogo são atualizados e só então vão para o código.

---

## 1. Já decidido (não precisa voltar)

| Data | Decisão | Quem |
|---|---|---|
| 18/12 | SDR consultivo sai do catálogo: foge do que é um SDR real | Ruda |
| 20/12 | Os agentes do Personalizador são os 8 do site da Upp: SDR, Vendedor, Recepcionista / Triagem, Financeiro, Suporte, Customer Success, Gestor de Atendimento e Gestor de Relatórios (este último é novo, ficha 009). Quando o Luciano fala em "atendimento geral" ou "pré-venda", são nomes diferentes para agentes desses 8 | Ruda |
| 20/12 | Ordem das telas: agente → perguntas do agente → identidade e tom → empresa → regras → base → horário → habilidades → inteligência → teste e publicação | Ruda (sobre o retorno do Luciano de 19/12) |
| 20/12 | Aviso "Estou ciente" para campos recomendados e opcionais que mudam o atendimento | Ruda |
| 20/12 | Esteira do SDR aprovada | Ruda |
| 19/12 | Customer Success conclui o atendimento; SDR não conclui, transfere | Luciano (item 6) |

---

## 2. Pendências gerais (valem para vários agentes)

**G1. Travar o avanço passo a passo na criação**
- **O que é:** criando um agente, o "Continuar" só leva ao próximo passo com os obrigatórios feitos. Editando, a navegação é livre e o que faltar trava só a publicação.
- **Por que importa:** hoje as pendências (contrato C3) travam só a publicação. A mudança torna a criação guiada, como o Luciano pediu ("botão, botão, coisas que façam sentido").
- **Opções:** (a) travar por passo na criação; (b) manter como hoje, travando só a publicação.
- **Sugestão:** (a).
- **Quem decide:** João. Avisar o Wesley (muda comportamento).
- **Decisão:**

**G2. Aviso "Estou ciente" e registro de ciência**
- **O que é:** campo recomendado ou opcional ⚠ vazio faz aparecer, no fim da página, a lista de riscos e o botão "Estou ciente". O mesmo vale para ação recomendada desligada e para inteligência mais barata que a recomendada. Cada clique é registrado com quem, quando e quais campos, e o passo 10 lista "Você seguiu sem".
- **Por que importa:** é a regra nova do Ruda. Pede um lugar para guardar o texto do aviso de cada campo, por agente, e um registro novo.
- **Opções:** (a) o texto do aviso fica no catálogo, por modelo e campo; (b) o texto fica fixo no front.
- **Sugestão:** (a). O risco muda por agente: "Público-alvo" avisa no SDR, no Vendedor e no CS, cada um com um texto, e não avisa no Financeiro.
- **Quem decide:** João. Avisar o Wesley.
- **Decisão:**

**G3. Regra "pergunta = decisão curta; base = conteúdo; Upp = comportamento"**
- **O que é:** a informação fica num lugar só. Por essa regra:
  - saem perguntas que viraram card: SDR regiões, Recepcionista setores, Financeiro documentos e orientações;
  - saem cards que viraram pergunta: SDR "O que perguntar ao interessado" e Suporte "O que perguntar antes de orientar";
  - sai um card que virou regra da Upp: Financeiro "Identificação e sigilo".
- **Por que importa:** resolve a pendência 4 de `perguntas-por-agente.md` e evita que o cliente preencha a mesma coisa duas vezes.
- **Opções:** aprovar a regra inteira ou caso a caso.
- **Sugestão:** aprovar a regra inteira.
- **Quem decide:** João.
- **Decisão:**

**G4. Telas novas e mudanças de lugar**
- **O que é:**
  - o nome do agente sobe para o passo 1;
  - as perguntas do agente ganham tela própria (passo 2);
  - identidade e tom ficam na mesma tela (passo 3);
  - a empresa entra como passo 4, com resumo e "Está tudo certo" quando os dados já estão publicados.
- **Por que importa:** mexe na lista `ETAPAS` (`vocabulario.ts`) e na ordem das pendências de `/validation`.
- **Opções:** (a) fazer tudo; (b) fazer só a ordem e manter as telas como estão.
- **Sugestão:** (a).
- **Quem decide:** João. Avisar o Wesley.
- **Decisão:** em parte, decidido pelo João: as perguntas do agente ganham tela própria no passo 2 (20/12) e o nome do agente sobe para o passo 1 (21/12), digitado uma vez na criação. Continuam em aberto: identidade e tom na mesma tela (passo 3) e a empresa como passo 4.

**G5. Inteligência em 3 faixas**
- **O que é:** a etapa `respostas` ("Modelo de IA") vira 3 botões: Econômica, Equilibrada e Avançada. O modelo, o nível de raciocínio e os demais campos (formatação, envio, memória, teto) ficam com a Upp.
- **Por que importa:** no áudio de 19/12, o Luciano disse que o cliente leigo não vai saber escolher entre os modelos. Há duas leituras do áudio:
  - (a) faixas, em que o cliente não vê o nome do modelo;
  - (b) o cliente escolhe o modelo, com uma explicação de para que serve e quanto custa, e depois o raciocínio baixo, médio ou alto.
- **Também falta:**
  - definir o modelo e o raciocínio de cada faixa, com a régua do motor;
  - confirmar a faixa recomendada de cada agente (está na seção 4 da esteira; a do Financeiro é provisória);
  - o custo por conversa, que precisa do preço de cada modelo.
- **Sugestão:** (a). É a mais fácil para o cliente e já foi aprovada no SDR.
- **Quem decide:** João e Luciano.
- **Decisão:** (a) 3 faixas (João, 20/12). Econômica = gpt-6-luna, raciocínio baixo; Equilibrada = gpt-6-luna, médio; Avançada = gpt-6.2-sol, médio. O gpt-6.1-terra sai da escolha do cliente. Faixa recomendada de SDR e Recepcionista / Triagem: Econômica. Feito nos PRs #42 e #44.

**G6. Publicar os dados da empresa sem digitar nota**
- **O que é:** "Salvar e usar nos agentes" publica com nota automática. Hoje a nota é digitada.
- **Por que importa:** é um passo a menos para o cliente no meio da esteira.
- **Sugestão:** nota automática "Atualizado na criação do agente [nome]".
- **Quem decide:** João. Avisar o Wesley.
- **Decisão:**

**G7. "Criar agora" uma base sem sair da esteira**
- **O que é:** no card do passo 6, o botão abre os campos do card e cria a base ali mesmo.
- **Por que importa:** hoje o cliente sai para a página de Base de conhecimento e perde o fio da criação.
- **Sugestão:** fazer. A base criada aparece também na página de Base de conhecimento.
- **Quem decide:** João. Avisar o Wesley.
- **Decisão:**

**G8. Nota da publicação já preenchida**
- **O que é:** o campo vem com o texto "Primeira versão do [agente]". O painel já preenche "Primeira publicação" na primeira vez; falta só decidir o texto.
- **Sugestão:** fazer na primeira publicação. Nas seguintes, o campo vem vazio.
- **Quem decide:** João.
- **Decisão:**

**G9. Arquivo enviado pelo cliente vai junto na transferência?**
- **O que é:** comprovante no Financeiro, print no Suporte, foto em qualquer agente.
- **Por que importa:** se não for, a equipe pede o arquivo de novo e o cliente repete o envio.
- **A CONFERIR:** o que `transferir_para_equipe` leva hoje.
- **Quem decide:** João.
- **Decisão:**

**G10. Campo "Em quanto tempo a equipe dá retorno?"**
- **O que é:** campo novo e opcional (com aviso) na Recepcionista, no Financeiro, no Suporte e no CS.
- **Por que importa:** sem ele, o agente não consegue dizer ao cliente quando terá resposta.
- **Opções:** (a) pergunta por agente; (b) dado da empresa, que vale para todos.
- **Sugestão:** (a). Cada equipe tem o seu prazo.
- **Quem decide:** João.
- **Decisão:**

**G11. Só aparecem os agentes contratados**
- **O que é:** a regra da E1.2, mais os modelos em rascunho visíveis só para as empresas que a Upp liberar.
- **Por que importa:** o Luciano lembrou que quem não contratou um agente nem precisa vê-lo. Pode entrar como release depois.
- **Opções:** (a) agora; (b) release seguinte.
- **Quem decide:** João.
- **Decisão:**

**G12. Itens fixos com cadeado na tela de regras**
- **O que é:**
  - a lista "Já vem no [agente]", que mostra ao cliente as regras do modelo só para leitura;
  - linhas fixas em "Assuntos que vão direto para a equipe": Recepcionista (4 casos), Financeiro (protesto, cartório, processo, órgão de defesa do consumidor), Suporte (invasão, fora do ar) e CS (cancelamento, reclamação grave).
- **Por que importa:** é um tipo novo de item, que o cliente vê e não apaga.
- **Sugestão:** fazer. A ficha 006 (seção 13) já prevê "somente leitura para o cliente".
- **Quem decide:** João. Avisar o Wesley.
- **Decisão:**

**G13. Níveis "Obrigatório se" e "Recomendado" no catálogo**
- **O que é:** hoje o catálogo tem a lista `obrigatorios` e o `obrigatorio` de cada card. A esteira precisa de mais dois níveis:
  - **Condicional:** card de juros (Financeiro), Implantação (CS), Equipes e horário (Gestor de Relatórios), Site e card do CRM (SDR).
  - **Recomendado:** com o texto de aviso.
- **Por que importa:** é a maior mudança de modelo de dados da esteira.
- **Opções:** (a) campo `nivel` e `aviso` por item no catálogo, mais uma condição simples (`seResposta`); (b) tratar as condições no front, caso a caso.
- **Sugestão:** (a).
- **Quem decide:** João. Avisar o Wesley.
- **Decisão:** opção (a), só para o "Obrigatório se" (João, 21/12; PR T2 da Frente T). O catálogo guarda uma condição simples, sem E/OU: em card da base e em pergunta, `obrigatorioSe` = `{ pergunta, resposta }` (outra pergunta do objetivo com certa resposta) ou `{ objetivos: [...] }` (um dos objetivos escolhido); no objetivo, `exige` lista o que ele pede para publicar (`conhecimento.bases`, `empresa.site` ou `habilidade:<chave>`, cada um com uma condição opcional). A API resolve a condição na validação: verdadeira e item vazio, pendência que bloqueia a publicação (e o avanço na criação); falsa, o item volta ao nível que tinha. Agente publicado não muda: a pendência só aparece na próxima publicação. A Upp configura na aba Catálogo. O "Recomendado" continua como está (`aviso` da pergunta).

**G14. Situações de teste guiado (4 por agente)**
- **O que é:** botões no passo 10, cada um com o que se espera.
- **Por que importa:** as mesmas situações podem virar a bateria da régua do motor, nível 5 (bônus: "cenários para perfis das fichas", ainda não começado).
- **Sugestão:** usar as situações da esteira como base do nível 5.
- **Quem decide:** João.
- **Decisão:**

**G15. Horário do agente na tela**
- **O que é:** `horarios.faixas` é obrigatório para todos (`OBRIGATORIOS_FIXOS`), mas hoje não aparece como etapa em `ETAPAS`.
- **A CONFERIR:** onde o cliente preenche hoje.
- **Sugestão:** tela própria no passo 7. Nos Gestores, sem "Mensagem fora do horário".
- **Quem decide:** João.
- **Decisão:**

**G17. "Atendimento geral" e "Pré-vendas" aparecem no catálogo do cliente**
- **O que é:** os dois são perfis de demonstração do seed (`seed-dados.mjs`, `perfis()`), mas o `perfisDeProducao()` também os leva para produção como PUBLICADO. Já os 8 modelos do catálogo nascem em RASCUNHO. Resultado: o cliente vê "Atendimento geral" e "Pré-vendas" ao lado de SDR, Financeiro e Recepcionista. É a confusão que o Luciano apontou no áudio de 19/12 ("quando eu coloco um catálogo atendimento geral e pré-venda... já tem outras opções que vão de encontro").
- **Opções:** (a) a Upp marca os dois como rascunho na tela do catálogo, sem mexer em código; (b) o `perfisDeProducao()` deixa de levar os perfis de demonstração.
- **Sugestão:** (a) agora e (b) na fase 2. Os testes ponta a ponta usam o "Atendimento geral" (`criarAgenteRascunho`), então ele continua no seed de desenvolvimento.
- **Quem decide:** João e Upp.
- **Decisão:**

**G16. Textos para o cliente**
- **O que é:** cartões, ajudas, avisos e exemplos da esteira foram escritos pelo Ruda.
- **Por que importa:** são a voz da Upp no produto.
- **Sugestão:** Luciano ou quem cuida da comunicação revisa uma vez, antes de ir para o catálogo.
- **Quem decide:** Upp.
- **Decisão:**

---

## 3. Pendências por agente

### SDR

**SDR-1. Tirar o SDR consultivo do seed e do servidor**
- **O que é:** decidido em 18/12; falta fazer.
- **Opções:** migração nova (como a 0003), mais a mudança no `seed-dados.mjs`.
- **Quem decide:** João (como fazer). Avisar o Wesley.
- **Decisão:**

**SDR-2. Card "O que perguntar ao interessado" vira pergunta**
- **O que é:** sai o card e entra a pergunta obrigatória "O que o SDR descobre antes de passar para o vendedor?", com botões, de 1 a 3, e "Outro".
- **Quem decide:** João (vem de G3).
- **Decisão:**

**SDR-3. "Quais regiões ou unidades a empresa atende?" sai das perguntas**
- **O que é:** a informação fica só no card "Regiões atendidas".
- **Quem decide:** João (vem de G3).
- **Decisão:**

**SDR-4. Perguntas novas do SDR**
- **O que é:**
  - "O SDR pode passar preço?" (pedida pelo João);
  - "E quem é de fora da área?", com 3 opções, que deixa o Site obrigatório quando a resposta é "indicar o site";
  - "Quem vale a pena passar para o vendedor?", opcional com aviso.
- **Quem decide:** João.
- **Decisão:**

**SDR-5. Passar o contato para a unidade certa**
- **O que é:** o card "Regiões atendidas" diz quem cuida de cada região, mas o destino da transferência é da Upp.
- **A CONFERIR:** como a Upp liga cada região a uma equipe hoje (comentário no `seed-dados.mjs`).
- **Quem decide:** João.
- **Decisão:**

### Vendedor

**VEN-1. "Envia o link de compra?" vira "Como o cliente compra?"**
- **O que é:** as opções passam a ser "Pelo link de compra", "Com alguém da equipe" e "Os dois, depende do produto".
- **Quem decide:** João.
- **Decisão:**

**VEN-2. Pergunta nova "O que ele pergunta antes de oferecer?"**
- **O que é:** recomendada, com aviso. A ficha 004 exige entender o cliente antes de oferecer.
- **Quem decide:** João.
- **Decisão:**

**VEN-3. Conferir o link de cada produto**
- **O que é:** quando o cliente compra pelo link, todo produto da base precisa ter link.
- **Opções:** (a) pendência que trava a publicação; (b) aviso no passo 6; (c) não conferir.
- **Sugestão:** (b).
- **Quem decide:** João.
- **Decisão:**

**VEN-4. Habilidade de enviar imagem**
- **O que é:** a referência mandava foto do produto e depoimentos. A habilidade não existe; as fotos ficam guardadas na base, mas não são enviadas.
- **Opções:** (a) criar na v2; (b) fase 2.
- **Quem decide:** João.
- **Decisão:**

**VEN-5. "Encerrar a conversa" no Vendedor**
- **O que é:** a referência usava; o catálogo não tem.
- **Opções:** (a) recomendado, ligado; (b) não ter.
- **Sugestão:** (a). Encerra quando a compra foi feita e o cliente se despede.
- **Quem decide:** João e Luciano.
- **Decisão:**

**VEN-6. Cards do Vendedor**
- **O que é:**
  - "Objeções e respostas aprovadas" deixa de ser obrigatório e vira recomendado;
  - "Condições e limites de negociação" passa a se chamar "Condições de compra";
  - entra o card novo "Depoimentos de clientes".
- **Quem decide:** João.
- **Decisão:**

**VEN-7. Follow-up (mensagem a quem parou de responder)**
- **O que é:** a referência tinha cadência de follow-up.
- **Sugestão:** fase 2.
- **Quem decide:** João.
- **Decisão:**

**VEN-8. Validação do modelo**
- **O que é:** a ficha 004 vem de um agente cancelado, sem retorno de desempenho.
- **Sugestão:** manter em rascunho até a Upp testar com um cliente piloto.
- **Quem decide:** Upp.
- **Decisão:**

### Recepcionista / Triagem

**REC-1. A lista de setores vem das equipes do Uppchannel**
- **O que é:** o cliente vê, só para leitura, as equipes já configuradas e escolhe o setor padrão entre elas.
- **A CONFERIR:** se dá para usar a rota de equipes que o painel já conhece (`GET /core/v2/department`, `EQUIPES_FONTE`).
- **Opções:** (a) equipes do Uppchannel; (b) a Upp cadastra os setores por empresa.
- **Sugestão:** (a).
- **Quem decide:** João.
- **Decisão:**

**REC-2. Setor padrão obrigatório; "O que conta como urgente?" sai**
- **O que é:** os casos urgentes viram linhas fixas (G12), e o cliente pode somar outros.
- **Quem decide:** João.
- **Decisão:**

**REC-3. "Encerrar a conversa" na Recepcionista**
- **O que é:** a referência usa (só quando a pessoa encerra e não há transferência pendente); o catálogo não tem.
- **Sugestão:** recomendado, ligado.
- **Quem decide:** João.
- **Decisão:**

**REC-4. Horário diferente por setor**
- **O que é:** hoje vale um horário só para todos os setores.
- **Sugestão:** fase 2.
- **Quem decide:** João.
- **Decisão:**

### Financeiro

**FIN-1. Integração com o sistema financeiro da empresa (a maior pendência)**
- **O que é:** sem integração, o agente não busca título, não envia segunda via e não registra comprovante. Só orienta e passa o pedido organizado.
- **Opções:** (a) a v2 entrega só orientação e transferência, deixando isso claro para o cliente no passo 2 (como está na esteira); (b) segurar o Financeiro até existir integração.
- **Sugestão:** (a).
- **Quem decide:** João e Luciano.
- **Decisão:**

**FIN-2. "Quais pedidos ele atende?" com vários botões**
- **O que é:** os pedidos viram os objetivos `segunda-via` e `comprovantes`, e o cliente pode marcar os dois.
- **Por que importa:** hoje o objetivo é um só (`objetivo.id`).
- **Opções:** (a) aceitar mais de um objetivo; (b) um objetivo "financeiro" único, com os pedidos como resposta da pergunta.
- **Sugestão:** (b). Mexe menos no modelo de dados.
- **Quem decide:** João.
- **Decisão:**

**FIN-3. Card "Identificação e sigilo" sai**
- **O que é:** o comportamento vai para as regras da Upp. O que o cliente decide virou a pergunta "O que ele pede antes de passar para a equipe?".
- **Quem decide:** João (vem de G3).
- **Decisão:**

**FIN-4. Card "Regras de juros, multa e parcelamento" condicional**
- **O que é:** obrigatório só se a resposta for "Sim" no passo 2.
- **Quem decide:** João (vem de G13).
- **Decisão:**

**FIN-5. Perguntas que saem e entram**
- **O que é:**
  - "Quais documentos o contato costuma pedir?" e "Onde ficam as orientações oficiais de pagamento?" saem e vão para o card "Como atender cada pedido";
  - "Quem confere os comprovantes?" sai e entra "Em quanto tempo a equipe dá retorno?" (G10).
- **Quem decide:** João.
- **Decisão:**

### Suporte

**SUP-1. Card "O que perguntar antes de orientar" vira pergunta**
- **O que é:** a pergunta obrigatória do passo 2, com botões.
- **Quem decide:** João (vem de G3).
- **Decisão:**

**SUP-2. Perguntas novas do Suporte**
- **O que é:**
  - tentativas antes de chamar um técnico (1, 2 ou 3, já vem 2);
  - link da página de status, opcional com aviso;
  - prazo de retorno (G10).
- **Quem decide:** João.
- **Decisão:**

**SUP-3. Abrir chamado em sistema de chamados**
- **O que é:** a ficha 007 prevê; a habilidade não existe.
- **Sugestão:** fase 2. Na v2, ele passa para a equipe com o resumo.
- **Quem decide:** João.
- **Decisão:**

**SUP-4. Plantão para urgência fora do horário**
- **O que é:** hoje, fora do horário, ele só avisa quando a equipe volta.
- **Sugestão:** fase 2.
- **Quem decide:** João e Upp.
- **Decisão:**

**SUP-5. Prioridade e prazo de atendimento**
- **O que é:** a ficha 007 diz que são da Upp, mas não há matriz definida.
- **Sugestão:** fora da v2. O agente não fala em prioridade nem em prazo de solução.
- **Quem decide:** Upp.
- **Decisão:**

### Customer Success

**CS-1. Implantação condicional**
- **O que é:** entra a pergunta "Seus clientes passam por uma implantação?". O card Implantação só é obrigatório se a resposta for "Sim".
- **Quem decide:** João (vem de G13).
- **Decisão:**

**CS-2. Pergunta sobre cancelamento**
- **O que é:** "Passar na hora para a equipe" ou "Perguntar o motivo e passar". Em nenhum caso ele tenta segurar o cliente com oferta.
- **Quem decide:** João e Luciano.
- **Decisão:**

**CS-3. Card novo "Jeito da empresa e cultura"**
- **O que é:** pedido do Luciano (item 4). Recomendado, com aviso.
- **Quem decide:** João.
- **Decisão:**

**CS-4. "Pedir a opinião do cliente no fim" depende de "Anotar no card"**
- **O que é:** a opinião é guardada como anotação no CRM.
- **A CONFERIR:** o que acontece se a empresa não usa o CRM do Uppchannel.
- **Sugestão:** se "Anotar no card" estiver desligado, a opção de pedir a opinião fica cinza, com o motivo.
- **Quem decide:** João.
- **Decisão:**

**CS-5. Contato ativo**
- **O que é:** check-in, acompanhamento da implantação e dados de uso. Hoje o CS só responde a quem chama.
- **Sugestão:** fase 2.
- **Quem decide:** João e Luciano.
- **Decisão:**

**CS-6. Transferir para várias equipes**
- **O que é:** o CS passa para a equipe de Sucesso do Cliente, Suporte, Comercial ou Financeiro, conforme o assunto.
- **A CONFERIR:** se `transferir_para_equipe` aceita vários destinos por agente e como a Upp configura.
- **Quem decide:** João.
- **Decisão:**

**CS-7. "Encerrar a conversa" travado e ligado**
- **O que é:** decidido pelo Luciano (item 6); falta aplicar no catálogo.
- **Quem decide:** João.
- **Decisão:**

### Gestor de Atendimento

**GA-1. Por onde o gestor conversa com o agente**
- **O que é:** a escolha entre WhatsApp e o painel define o formato do campo "Quem pode conversar com o Gestor?": telefone ou usuário do Uppchannel.
- **Por que importa:** sem controle de acesso, qualquer pessoa que chegar ao canal recebe números da operação.
- **Opções:** (a) WhatsApp, com lista de telefones autorizados; (b) dentro do painel, com permissão de login; (c) os dois.
- **Quem decide:** João e Luciano. Vale também para o Gestor de Relatórios.
- **Decisão:**

**GA-2. Números por atendente**
- **O que é:** o item 88 decidiu mostrar sempre.
- **Sugestão [PROPOSTA]:** deixar o gestor escolher com Sim/Não, porque nem toda empresa quer expor a equipe. Em nenhum caso há ranking ou julgamento.
- **Quem decide:** João.
- **Decisão:**

**GA-3. Horário obrigatório**
- **O que é:** o horário entra no cálculo de "atendimento parado"; sem ele, uma conversa da madrugada conta como parada.
- **Sugestão:** manter obrigatório. Isso fecha a pendência antiga do horário dos gestores.
- **Quem decide:** João.
- **Decisão:**

**GA-4. "Critérios de qualidade" sai**
- **O que é:** avaliar amostras exige ler o texto das conversas, e a regra do Gestor é ver só números.
- **Sugestão:** sair agora; volta se um dia houver leitura de amostras com regra de privacidade.
- **Quem decide:** João.
- **Decisão:**

**GA-5. Mínimo de 3 cards para publicar o modelo (item 92)**
- **O que é:** o Gestor de Atendimento fica com 2 cards, e o de Relatórios também.
- **Opções:** (a) exceção para os dois Gestores; (b) criar um terceiro card.
- **Sugestão:** (a). Os números vêm das fontes, não da base.
- **Quem decide:** João.
- **Decisão:**

**GA-6. Habilidade nova de leitura dos números (item 86)**
- **O que falta definir:**
  - o nome (dono: Frente A);
  - se busca na hora da pergunta ou de tempos em tempos;
  - quanto tempo guardar os números.
- **Quem decide:** João.
- **Decisão:**

**GA-7. Alertas ativos**
- **O que é:** o agente avisar sem o gestor perguntar. "Quem recebe os alertas?" saiu da tela por isso.
- **Sugestão:** fase 2.
- **Quem decide:** João e Luciano.
- **Decisão:**

**GA-8. Dados que o Uppchannel ainda não entrega**
- **O que é:** tempo de primeira resposta, satisfação (CSAT), transferências e reaberturas. As perguntas abertas estão na seção 6 de `docs/especificacoes/gestor-de-atendimento-dados.md`.
- **Sugestão:** nova sondagem só de leitura na homologação. Enquanto isso, o agente diz que o dado não existe.
- **Quem decide:** João.
- **Decisão:**

**GA-9. Ficha 008 aponta para a 009**
- **O que é:** ajustar a ficha 008 nas seções 3 ("Gerar relatórios operacionais") e 12 ("Formatos de entrega") para apontar para o Gestor de Relatórios.
- **Quem decide:** Ruda (só documentação).
- **Decisão:**

### Gestor de Relatórios

**GR-1. Habilidade nova "Ler o que os agentes de IA fizeram"**
- **O que é:** só de leitura. Usa o registro de ações, o resumo das conversas, as conversas encerradas e a auditoria de consumo, filtrando pela empresa.
- **Quem decide:** João.
- **Decisão:**

**GR-2. Custo em reais**
- **O que é:** o painel não guarda o preço de cada modelo. Por enquanto, o agente mostra o consumo e diz que o valor não está disponível.
- **Ligado a:** G5 (custo por conversa).
- **Quem decide:** João.
- **Decisão:**

**GR-3. Taxa de resolução sem pessoa**
- **O que é:** conversas atendidas menos as transferidas. A definição é da Upp.
- **Quem decide:** Upp.
- **Decisão:**

**GR-4. Relatório só de "Agentes de IA"**
- **O que é:** nesse caso, não há card obrigatório e o passo de horário é pulado. Hoje o catálogo exige `conhecimento.bases`.
- **Opções:** (a) exceção para esse caso; (b) card "Como vocês leem os números" vira obrigatório.
- **Sugestão:** (a).
- **Quem decide:** João.
- **Decisão:** (a). Card: feito na migração 0011. Horário: João, 21/12/2026, 19h43, publica sem o horário da equipe e o passo é pulado (`dev-364-horarios.md`, seção 1).

**GR-5. Retenção do resumo das conversas (A CONFERIR)**
- **O que é:** o período máximo do relatório segue a retenção (ações e consumo, 365 dias; rastro, 90 dias). Falta confirmar a do `ConversationTraceSummary`.
- **Quem decide:** João.
- **Decisão:**

**GR-6. Relatório agendado e arquivo**
- **O que é:** relatório que chega sozinho (ex.: toda segunda) e envio em PDF ou planilha.
- **Sugestão:** fase 2.
- **Quem decide:** João e Luciano.
- **Decisão:**

**GR-7. Entrar no catálogo**
- **O que é:** o Gestor de Relatórios ainda não está no `seed-dados.mjs`.
- **Sugestão:** entrar como RASCUNHO, com o anexo da ficha 009.
- **Quem decide:** João. Avisar o Wesley.
- **Decisão:**

---

## 4. Mudanças de comportamento para avisar o Wesley antes de começar

O Wesley pediu a lista antes de qualquer mudança de comportamento. Todas dependem das decisões acima.

1. Trava do "Continuar" a cada passo na criação (G1).
2. Aviso "Estou ciente" e registro de quem clicou (G2).
3. Nova ordem e telas novas: nome no passo 1, perguntas do agente em tela própria, identidade e tom juntos, empresa no passo 4 (G4).
4. Etapa "Modelo de IA" vira 3 faixas e esconde modelo, raciocínio e configurações técnicas (G5).
5. Publicação da empresa com nota automática (G6).
6. Criar base dentro da esteira (G7).
7. Nota da publicação já preenchida (G8).
8. Itens fixos com cadeado na tela de regras (G12).
9. Níveis "Obrigatório se" e "Recomendado", com texto de aviso no catálogo (G13).
10. Catálogo:
    - SDR consultivo sai (SDR-1);
    - Gestor de Relatórios entra (GR-7);
    - cards saem, entram ou mudam: SDR-2, VEN-6, FIN-3, SUP-1, CS-3, GA-4;
    - perguntas novas por agente.
11. "Encerrar a conversa" na Recepcionista (REC-3) e travado ligado no CS (CS-7).
12. Lista de setores da Recepcionista vinda das equipes do Uppchannel (REC-1).
13. Campo "Quem pode conversar" nos dois Gestores (GA-1).

---

## 5. Fase 1 já feita na tela (20/12)

Sem mexer na API nem no banco, só no `painel/web`:
- Nova ordem das etapas: Quem é, Identidade, Tom, Produtos, Regras, Conhecimento, Habilidades, Modelo de IA (G4, parte da ordem).
- Criando um agente (nunca publicado): o "Próxima etapa" só avança sem pendência que trava na etapa, e as etapas seguintes ficam com cadeado (G1).
- Aviso "Estou ciente" por agente nas etapas Produtos (dados da empresa), Conhecimento (cards recomendados) e Habilidades (ações recomendadas desligadas). A ciência fica guardada no navegador; o registro no servidor é da fase 2 (G2).
- "Você seguiu sem" no modal de publicar.
- Ficou para a fase 2: identidade e tom na mesma tela (muda o texto do guia rápido aprovado pelo João), perguntas do passo 2, faixas de inteligência, textos do catálogo e mudanças nos cards.

## 6. Ordem sugerida para a conversa com o João

| Bloco | O que decide | Itens | Por que nessa ordem |
|---|---|---|---|
| A. Estrutura | como a esteira funciona para todos | G1, G2, G4, G5, G13, G17 | muda o desenho de todas as telas e o modelo de dados do catálogo |
| B. Catálogo e telas | o que cada agente pergunta e pede | G3, G6, G7, G10, G12, SDR-1 a SDR-4, VEN-1, VEN-2, VEN-5, VEN-6, REC-2, REC-3, FIN-2 a FIN-5, SUP-1, SUP-2, CS-1 a CS-3, CS-7, GA-2 a GA-5, GR-4, GR-7 | depende do bloco A; com ele fechado, a esteira pode ir para o código |
| C. Dados e integrações | o que depende de API ou de definição da Upp | G9, G11, G15, SDR-5, VEN-3, REC-1, FIN-1, CS-4, CS-6, GA-1, GA-6, GA-8, GR-1 a GR-3, GR-5 | precisa olhar código ou API; alguns são A CONFERIR |
| D. Fase 2 (só confirmar) | o que fica para depois | VEN-4, VEN-7, REC-4, SUP-3 a SUP-5, CS-5, GA-7, GR-6 | basta confirmar que não entra na v2 |
| E. Textos e documentação | revisão final | G8, G14, G16, VEN-8, GA-9 | depois que o resto estiver decidido |

## 7. Fase 2 feita (21/12): catálogo como a esteira

Decisões do Ruda (21/12), já no código e na migração `0008_catalogo_da_esteira_por_agente`:
- **Catálogo do cliente:** publicados Financeiro, SDR, Recepcionista / Triagem, Vendedor, Customer Success, Suporte, Gestor de Atendimento e Gestor de Relatórios (novo, ficha 009). Em rascunho: SDR consultivo (SDR-1, decisão do Ruda). Atendimento geral e Pré-vendas saem do catálogo do cliente no servidor (G17); no banco de desenvolvimento continuam publicados, porque os testes e2e usam esses perfis.
- **Perguntas do passo 2:** as da esteira, com os textos da esteira. Tipo novo **"Várias opções"** (`multipla`, com máximo de marcações). Pergunta **obrigatória** (`obrigatoria`): sem resposta, a criação não passa da etapa do objetivo (passo 2, a tela própria das perguntas, G4) e o agente não publica (pendência `PERGUNTA_OBRIGATORIA`). Pergunta opcional com **risco** (`aviso`): entra no aviso "Estou ciente" (G2: o texto agora vem do catálogo e a Upp edita na aba Catálogo). Parte de G13 feita.
- **Cards:** os da esteira, dentro do limite do catálogo (até 4, pelo menos 3 para publicar).
- **Customer Success:** "Encerrar o atendimento" travada e ligada; "Anotar no card" já vem ligada.

O que ficou diferente da esteira (limite do que existe hoje):
1. ~~"Obrigatório se" virou **recomendado com aviso**~~. Feito no PR T2 (G13, opção (a)): Financeiro, card de juros obrigatório se "Pode informar as regras de juros, multa e parcelamento?" = Sim; Customer Success, card Implantação obrigatório se há implantação; Gestor de Relatórios, card "Equipes e o que cada uma atende" obrigatório nos relatórios do atendimento e no completo, e a base deixa de ser exigida no relatório dos agentes (GR-4); SDR, Site da empresa obrigatório se quem é de fora da área recebe o site, e "Criar card no CRM" obrigatória no objetivo "registrar no CRM". Migração 0011.
2. Recepcionista "Para qual setor vai quando o assunto não fica claro?": **texto curto** (até 60), não botão entre os setores (precisa da lista de equipes do Uppchannel na tela).
3. A opção **"Outro (texto)"** das perguntas de várias opções não entrou.
4. Customer Success tem 4 cards (sem "Perguntas frequentes"): o catálogo aceita no máximo 4.
5. Gestor de Relatórios ganhou o card "Para que vocês usam os relatórios" para chegar a 3 cards (mínimo para publicar).
6. Perguntas que na esteira vêm "já prontas" (Suporte: 2 tentativas; CS e Gestor de Relatórios: interruptor ligado) entram **sem resposta**; a obrigatória pede a escolha.
7. Gestores: as ações de ler os números do Uppchannel e dos agentes ainda **não existem** (GA-1, GR-1 a GR-3). Por ora eles só consultam a base.

Agentes que já existiam: nada muda no que está publicado. Resposta de pergunta que saiu fica sem uso; pergunta obrigatória nova é pedida só na próxima publicação.
