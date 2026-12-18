> Documento do Ruda (DEV-361/DEV-363), convertido do .docx original em `docs/referencia/`.
> **Dados fictícios:** nomes de clientes, agentes, produtos, cidades, endereços, telefones, links e IDs foram trocados por dados inventados, porque este repositório é público. A estrutura e as regras dos prompts foram mantidas.

# Matriz de Base de Conhecimento — Agente SDR

**DEV-363 | Especificação funcional inicial**

Objetivo: definir, por modelo de agente, quais conhecimentos precisam ser cadastrados, como serão fornecidos, quais campos são obrigatórios ou opcionais, quais arquivos podem ser aceitos e quais regras impedem a publicação ou utilização de uma base incompleta.

Status: proposta de trabalho para discussão e validação. Esta matriz não representa confirmação de que todos os formatos, limites ou mecanismos já estejam implementados na plataforma Upp.

# 1. Decisões e princípios já definidos

- A experiência de configuração será guiada pelo modelo de agente. O cliente não deve receber uma área vazia e genérica para descobrir sozinho o que precisa informar.
- Cada base será composta por cards de conhecimento. Cada card define seu próprio método de preenchimento: somente campos, somente arquivos ou combinação de campos e arquivos.
- Os formatos aceitos variam conforme a necessidade de cada card e de cada modelo de agente. Não existe obrigação universal de aceitar PDF, DOCX, planilha ou áudio em todos os cards.
- Um card pode exigir um arquivo específico, com orientação sobre quais informações esse arquivo precisa conter. Em outros cards, o cliente preencherá os campos diretamente.
- A plataforma deve orientar o cliente sobre o conteúdo esperado, apresentar exemplos e explicar as consequências de informações ausentes, incompletas, desatualizadas ou inadequadas.
- Campos obrigatórios não preenchidos impedem a conclusão/publicação da base e seu uso pelo agente. Campos opcionais não devem bloquear a publicação.
- A base deve poder ser salva como rascunho/incompleta e retomada depois.
- Adicionar uma base não a ativa automaticamente. Cada base terá controle independente de ativação/desativação.
- Desativar uma base não apaga seu conteúdo nem seus vínculos. A base poderá ser reativada posteriormente.
- A base de conhecimento é um recurso da empresa e pode ser vinculada a agentes autorizados da mesma empresa. Não pode ser compartilhada entre empresas diferentes.
- Uma base pode ser utilizada por vários agentes e um agente pode utilizar várias bases, mediante vínculo explícito.
- Produtos e serviços pertencem à base de conhecimento, não aos dados cadastrais gerais da empresa.

# 2. Convenções usadas nesta matriz

| **Classificação** | **Significado** |
|---|---|
| Obrigatório | Precisa ser fornecido para concluir/publicar a base daquele agente, salvo quando a regra indicar explicitamente uma condição. |
| Condicional | É obrigatório somente quando a operação ou o cenário descrito se aplica. Se não se aplica, o cliente deve poder indicar isso sem ser bloqueado. |
| Recomendado | Melhora a qualidade do agente, mas sua ausência não bloqueia a publicação. |
| Opcional | Pode ser fornecido, mas não é requisito para o funcionamento mínimo. |
| Pendente de validação | A proposta depende de confirmação técnica, análise de bases reais ou decisão de produto. Não deve ser tratada como capacidade já existente. |

Importante: obrigatoriedade funcional do conteúdo não significa que a plataforma conseguirá validar semanticamente um arquivo. A plataforma pode validar presença, extensão, tamanho, processamento e campos estruturados; a qualidade e a veracidade do conteúdo de um documento podem exigir revisão ou testes específicos.

# 3. Estrutura padrão de cada card

- Nome do card e objetivo: explicar qual conhecimento o agente obterá daquele conteúdo.
- Tipo de preenchimento: campos; arquivos; ou campos + arquivos.
- Obrigatoriedade do card: obrigatório, condicional ou recomendado.
- Campos: nome, descrição, tipo de entrada, obrigatoriedade, instrução e regra de validação.
- Arquivos: formatos permitidos, quantidade, tamanho máximo, conteúdo esperado e instruções. Quando não definido, apresentar como pendência, sem inventar limite.
- Orientação ao cliente: o que fornecer, nível de detalhe esperado, exemplo de preenchimento e consequências da ausência ou baixa qualidade.
- Ajuda contextual: ícone de informação com explicação adicional, acessível por clique/toque e, quando aplicável, hover.
- Estado: não iniciado, incompleto, pronto para publicação, processamento pendente, erro de processamento ou publicado.
- Ações: adicionar, editar, remover, substituir, reprocessar e visualizar o conteúdo, conforme o tipo de item.
- Validação: identificar precisamente o que falta, sem mensagens genéricas como 'base inválida'.

# 4. Matriz de cards do SDR

A matriz abaixo é a proposta inicial mais completa para um SDR genérico. A configuração final deverá ser ajustada conforme o contexto comercial de cada empresa e o comportamento esperado do agente.

## 4.1 Informações da empresa

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis; arquivos opcionais apenas para complementar. |
| Obrigatoriedade do card | Obrigatório |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Nome oficial da empresa | Obrigatório | Nome utilizado publicamente e nas conversas. |
| Descrição institucional | Obrigatório | O que a empresa faz, como atua e qual problema resolve. Evitar descrições vagas. |
| Segmento de atuação | Obrigatório | Mercado ou setor em que a empresa atua. |
| Principais soluções oferecidas | Obrigatório | Resumo das categorias de produtos/serviços. |
| Região de atuação | Condicional | Obrigatória quando a empresa atende apenas determinadas regiões ou possui cobertura geográfica relevante. |
| E-mail comercial | Condicional | Obrigatório quando o SDR precisa informar ou utilizar esse canal. |
| Telefone comercial | Condicional | Obrigatório quando o SDR precisa informar ou utilizar esse canal. |
| Site oficial | Opcional | Não bloquear se a empresa não possuir site. |
| Endereço físico | Condicional | Necessário quando atendimento presencial, retirada ou localização forem relevantes. |
| Redes sociais | Opcional | Perfis oficiais, se existirem. |
| Horários de atendimento | Condicional | Relevante quando o SDR informa disponibilidade ou encaminha contatos. |

Orientação ao cliente: Orientação: preencher com informações oficiais e atuais. Reutilizar dados já existentes no cadastro da empresa quando possível, evitando duplicidade. Não exigir site, redes sociais ou endereço se a empresa não possuir ou se esses dados não forem pertinentes.

Arquivos e formatos: Arquivos: não exigir arquivo. PDF/DOCX institucional podem ser complementares, mas os dados essenciais devem estar disponíveis em campos estruturados.

Consequência da ausência/baixa qualidade: Risco: informações institucionais vagas ou contraditórias podem fazer o SDR apresentar a empresa incorretamente.

## 4.2 Produtos e serviços

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + arquivos complementares/importação. |
| Obrigatoriedade do card | Obrigatório |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Nome do produto/serviço | Obrigatório | Identificação clara e individual do item. |
| Descrição detalhada | Obrigatório | O que é, como funciona, para que serve e o que está incluído. |
| Preço, faixa de preço ou 'sob consulta' | Obrigatório | Deve existir um valor ou uma indicação explícita de que o preço depende de consulta. |
| Benefícios | Obrigatório | Resultados ou vantagens que a solução oferece, sem promessas não comprovadas. |
| Características/especificações | Condicional | Obrigatório quando forem relevantes para diferenciar ou selecionar o item. |
| Público indicado | Recomendado | Perfil de cliente para o qual o item é adequado. |
| Diferenciais | Recomendado | Características que distinguem a solução. |
| Condições comerciais | Condicional | Regras de pagamento, contratação, prazo, garantia ou outras condições, quando existirem. |
| Disponibilidade/estoque | Condicional | Somente se o SDR tiver autorização e fonte confiável para informar disponibilidade. |
| Link, código ou referência | Opcional | URL oficial, SKU ou identificador interno. |

Orientação ao cliente: Permitir cadastrar vários itens individualmente. O cliente não deve conseguir concluir um item informando apenas o nome. A descrição, preço ou 'sob consulta' e benefícios compõem o mínimo proposto.

Arquivos e formatos: Arquivos propostos: PDF para catálogos/fichas; DOCX para descrições; XLSX/CSV para listas estruturadas. Aceitação efetiva, importação, limites de linhas e tratamento de colunas precisam de validação técnica.

Consequência da ausência/baixa qualidade: Risco: dados incompletos podem levar o SDR a descrever incorretamente uma solução, apresentar preço indevido ou indicar um produto inadequado.

## 4.3 Público-alvo e perfil de cliente ideal

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + arquivos complementares. |
| Obrigatoriedade do card | Obrigatório |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Segmentos atendidos | Obrigatório | Tipos de mercado, setor ou atividade dos clientes. |
| Perfil de cliente ideal | Obrigatório | Características que tornam uma oportunidade adequada. |
| Necessidades/demandas do público | Obrigatório | Problemas, objetivos ou necessidades que levam à compra. |
| Problemas que a empresa resolve | Obrigatório | Relacionar problemas às soluções oferecidas. |
| Porte da empresa | Condicional | Obrigatório quando porte influencia qualificação ou atendimento. |
| Região do público | Condicional | Obrigatório quando há restrição ou foco geográfico. |
| Segmentos não atendidos | Recomendado | Perfis que devem ser desqualificados ou encaminhados. |
| Critérios de exclusão | Recomendado | Condições que tornam o lead inadequado. |

Orientação ao cliente: Orientação: descrever o cliente ideal de forma concreta. Evitar expressões genéricas como 'qualquer empresa'. Incluir exemplos de clientes adequados e inadequados quando possível.

Arquivos e formatos: Arquivos complementares possíveis: estudos de mercado, pesquisas, relatórios e planilhas de segmentação. Formatos e limites dependem de validação.

Consequência da ausência/baixa qualidade: Risco: sem perfil definido, o SDR pode qualificar mal, abordar públicos inadequados ou não reconhecer oportunidades.

## 4.4 Processo comercial

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + documentos de processo opcionais ou exigidos conforme a operação. |
| Obrigatoriedade do card | Obrigatório |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Objetivo do primeiro contato | Obrigatório | O que o SDR deve alcançar na primeira interação. |
| Abertura e abordagem | Obrigatório | Diretrizes de início de conversa, sem necessariamente fixar um texto único. |
| Informações a coletar | Obrigatório | Dados necessários para compreender e qualificar o lead. |
| Critérios de qualificação | Obrigatório | Condições que definem oportunidade qualificada. |
| Etapas do processo | Obrigatório | Sequência comercial após o primeiro contato. |
| Próximo passo esperado | Obrigatório | Agendar reunião, encaminhar para vendedor, enviar material etc. |
| Critérios de desqualificação | Recomendado | Quando encerrar ou não avançar a oportunidade. |
| Responsável pela continuidade | Condicional | Equipe, fila ou pessoa que recebe o lead. |
| Prazos/SLA de retorno | Condicional | Quando a empresa trabalha com prazos definidos. |

Orientação ao cliente: Orientação: descrever o processo real da equipe. 'Qualificar o lead' sozinho não é suficiente; explicar quais perguntas e critérios determinam a qualificação.

Arquivos e formatos: Arquivos: PDF/DOCX para playbooks e procedimentos; XLSX/CSV para matrizes de qualificação. Se o processo estiver documentado apenas em arquivo, o card poderá exigir arquivo, mas essa exigência deve ser definida por configuração do modelo.

Consequência da ausência/baixa qualidade: Risco: sem processo definido, o SDR pode fazer perguntas fora de ordem, não identificar oportunidades ou encaminhar contatos sem contexto.

## 4.5 Perguntas frequentes

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + importação de arquivos. |
| Obrigatoriedade do card | Obrigatório |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Pergunta | Obrigatório por registro | Uma dúvida real que o cliente costuma apresentar. |
| Resposta | Obrigatório por registro | Resposta completa, objetiva e aprovada pela empresa. |
| Categoria | Recomendado | Preço, produto, entrega, contratação, suporte etc. |
| Condições/limites da resposta | Recomendado | Quando a resposta depende de análise ou confirmação. |
| Fonte ou responsável pela informação | Opcional | Referência para revisão interna. |

Orientação ao cliente: Permitir múltiplos pares pergunta/resposta. Não aceitar pergunta sem resposta. Orientar o cliente a cadastrar dúvidas reais, não apenas frases genéricas.

Arquivos e formatos: Arquivos propostos: PDF, DOCX, XLSX e CSV. Importação e mapeamento de colunas precisam de validação técnica. O cliente deve ser orientado sobre a estrutura esperada.

Consequência da ausência/baixa qualidade: Risco: ausência de respostas ou respostas desatualizadas pode gerar improviso, respostas incompletas ou informações incorretas.

## 4.6 Objeções comerciais

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + arquivos complementares. |
| Obrigatoriedade do card | Recomendado |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Objeção | Obrigatório por registro | Ex.: preço, concorrente, prazo, falta de prioridade. |
| Resposta/orientação recomendada | Obrigatório por registro | Como responder de forma aprovada. |
| Argumentos permitidos | Recomendado | Benefícios e evidências que podem ser usados. |
| Limites da resposta | Recomendado | O que não afirmar ou prometer. |
| Quando escalar para vendedor | Recomendado | Situações que exigem negociação humana. |

Orientação ao cliente: Orientação: cadastrar objeções reais e respostas aprovadas. Não usar argumentos que não possam ser comprovados.

Arquivos e formatos: Arquivos complementares: playbooks, materiais de treinamento e documentos de argumentação. Formatos pendentes de validação.

Consequência da ausência/baixa qualidade: Risco: sem orientação, o SDR pode insistir inadequadamente, responder de forma inconsistente ou fazer concessões não autorizadas.

## 4.7 Regras e políticas comerciais

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + documentos de política como complemento ou fonte principal, conforme modelo. |
| Obrigatoriedade do card | Obrigatório |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Pode informar preços? | Obrigatório | Sim, não ou somente em condições definidas. |
| Pode oferecer descontos? | Obrigatório | Definir se pode, limites e necessidade de aprovação. |
| Pode negociar condições? | Obrigatório | Definir limites de negociação. |
| Pode confirmar estoque/disponibilidade? | Obrigatório | Definir se pode afirmar ou se precisa consultar uma fonte. |
| Pode prometer prazos? | Obrigatório | Definir quais prazos pode informar e sob quais condições. |
| Condições de pagamento | Condicional | Regras aplicáveis à operação. |
| Garantias e compromissos | Condicional | O que pode ser informado oficialmente. |
| Situações que exigem aprovação | Obrigatório | Quais decisões não podem ser tomadas pelo SDR. |
| Afirmações proibidas | Obrigatório | Promessas, garantias ou informações que não pode fornecer. |

Orientação ao cliente: Orientação: responder às permissões de forma explícita. 'Depende' exige detalhar de que depende e quem confirma. Não deixar o agente inferir autorização.

Arquivos e formatos: Arquivos: PDF/DOCX de políticas e tabelas comerciais podem ser aceitos como complemento. Se o documento for a fonte oficial, definir como arquivo obrigatório e informar versão/data. Formatos ainda precisam de validação.

Consequência da ausência/baixa qualidade: Risco: regras ausentes podem gerar descontos indevidos, compromissos não autorizados ou informações comerciais incorretas.

## 4.8 Materiais comerciais e institucionais

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Somente arquivos e links. |
| Obrigatoriedade do card | Recomendado |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Tipo de material | Recomendado | Catálogo, apresentação, portfólio, case, ficha técnica, proposta modelo etc. |
| Arquivo ou URL | Obrigatório por material cadastrado | O material precisa estar anexado ou possuir link acessível. |
| Título/descrição | Recomendado | Identificar conteúdo e finalidade. |
| Público/etapa de uso | Opcional | Indicar para qual lead ou etapa o material serve. |
| Validade/versão | Recomendado | Data de atualização ou versão vigente. |

Orientação ao cliente: Orientação: enviar materiais oficiais, legíveis e atualizados. Informar quando o SDR pode compartilhar cada material e com qual público.

Arquivos e formatos: Formatos candidatos: PDF, DOCX, PPTX, XLSX, CSV e links. Vídeo/áudio não devem ser prometidos como suportados até validação técnica.

Consequência da ausência/baixa qualidade: Risco: material desatualizado ou sem contexto pode ser enviado ao lead errado ou transmitir condições antigas.

## 4.9 Concorrentes e posicionamento

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + arquivos opcionais. |
| Obrigatoriedade do card | Recomendado |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Concorrentes conhecidos | Opcional | Nome e contexto, quando relevante. |
| Diferenciais comprováveis | Recomendado | Pontos que distinguem a empresa. |
| Comparações autorizadas | Opcional | Comparações aprovadas e suas fontes. |
| Limites ao falar de concorrentes | Recomendado | O que não afirmar ou especular. |
| Posicionamento desejado | Recomendado | Como a empresa deseja ser apresentada. |

Orientação ao cliente: Orientação: informar somente diferenças verificáveis. Evitar alegações negativas ou comparações sem evidência.

Arquivos e formatos: Arquivos opcionais: análises de mercado, matrizes competitivas e apresentações. Formatos pendentes de validação.

Consequência da ausência/baixa qualidade: Risco: sem diretrizes, o SDR pode fazer afirmações não comprovadas sobre concorrentes.

## 4.10 Regiões, cobertura e disponibilidade

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + arquivos/planilhas quando houver dados extensos. |
| Obrigatoriedade do card | Condicional |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Regiões atendidas | Obrigatório quando houver cobertura geográfica definida | Cidades, estados, países ou áreas atendidas. |
| Regiões não atendidas | Recomendado | Locais que devem ser recusados ou encaminhados. |
| Condições por região | Condicional | Diferenças de preço, prazo ou modalidade. |
| Disponibilidade por região | Condicional | Somente se houver fonte confiável e atualizável. |
| Data de atualização | Obrigatório para tabelas sujeitas a mudança | Indicar quando os dados foram revisados. |

Orientação ao cliente: Orientação: separar claramente cobertura, exceções e condições regionais. Não usar planilha sem explicar colunas, unidades e data de atualização.

Arquivos e formatos: Arquivos candidatos: XLSX, CSV, PDF e DOCX. Para disponibilidade em tempo real, avaliar integração/API separadamente; um arquivo estático pode ficar desatualizado.

Consequência da ausência/baixa qualidade: Risco: informações geográficas ou de disponibilidade incorretas podem levar a promessas de atendimento inviáveis.

## 4.11 Encaminhamento e transferência

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis; arquivo normalmente desnecessário. |
| Obrigatoriedade do card | Obrigatório |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Quando transferir para vendedor | Obrigatório | Critérios claros de passagem para equipe comercial. |
| Quando transferir para atendimento humano | Obrigatório | Situações em que o agente deve parar e encaminhar. |
| Quando encaminhar para suporte/outro setor | Condicional | Se houver outros departamentos envolvidos. |
| Destino/equipe responsável | Obrigatório | Fila, equipe ou destino configurado na plataforma. |
| Dados que devem acompanhar a transferência | Obrigatório | Resumo, necessidade, qualificação e dados já coletados. |
| Situações que não pode resolver | Obrigatório | Limites de atuação do SDR. |

Orientação ao cliente: Orientação: definir gatilhos objetivos e destino válido. A configuração do destino pode depender de recursos administrativos da Upp, não apenas da base de conhecimento.

Arquivos e formatos: Arquivos: não exigir arquivo. Regras podem ser cadastradas em campos. Integração com filas e destinos precisa ser verificada no produto.

Consequência da ausência/baixa qualidade: Risco: sem critérios, o SDR pode reter atendimentos que deveriam ser transferidos ou encaminhar sem contexto.

## 4.12 Vocabulário e particularidades do negócio

| **Configuração** | **Definição proposta** |
|---|---|
| Formato de preenchimento | Campos preenchíveis + glossário/documentos opcionais. |
| Obrigatoriedade do card | Recomendado |

| **Campo** | **Obrigatoriedade** | **O que deve conter** |
|---|---|---|
| Termos técnicos e definições | Opcional | Termos próprios do setor. |
| Siglas e abreviações | Opcional | Significado e contexto. |
| Nomes internos de produtos | Recomendado | Sinônimos e nomenclaturas utilizadas pela equipe. |
| Termos que não devem ser usados | Recomendado | Expressões inadequadas ou proibidas. |
| Pronúncia/forma de escrita | Opcional | Quando nomes próprios ou termos exigirem orientação. |

Orientação ao cliente: Orientação: incluir termos que podem gerar ambiguidade e explicar o significado. Não cadastrar listas sem definição.

Arquivos e formatos: Arquivos opcionais: glossário em PDF/DOCX/XLSX/CSV. Aceitação efetiva depende de validação técnica.

Consequência da ausência/baixa qualidade: Risco: sem glossário, o agente pode interpretar siglas ou nomes internos incorretamente.

# 5. Resumo de obrigatoriedade

| **Card** | **Tipo** | **Obrigatoriedade proposta** |
|---|---|---|
| Informações da empresa | Campos | Obrigatório |
| Produtos e serviços | Campos + arquivos complementares | Obrigatório |
| Público-alvo e perfil ideal | Campos + arquivos complementares | Obrigatório |
| Processo comercial | Campos + documentos conforme operação | Obrigatório |
| Perguntas frequentes | Campos + importação | Obrigatório |
| Objeções comerciais | Campos + arquivos complementares | Recomendado |
| Regras e políticas comerciais | Campos + documentos | Obrigatório |
| Materiais comerciais | Arquivos + links | Recomendado |
| Concorrentes e posicionamento | Campos + arquivos | Recomendado |
| Regiões/cobertura/disponibilidade | Campos + arquivos/planilhas | Condicional |
| Encaminhamento e transferência | Campos | Obrigatório |
| Vocabulário e particularidades | Campos + glossário | Recomendado |

# 6. Regras de arquivo e processamento — pendentes de definição

Os formatos abaixo são candidatos por natureza do conteúdo, não uma declaração de suporte atual. A equipe técnica precisa confirmar quais formatos o pipeline de ingestão, extração, indexação e recuperação realmente aceita.

| **Formato/tipo** | **Uso potencial** | **Situação nesta especificação** |
|---|---|---|
| PDF | Catálogos, manuais, políticas, apresentações exportadas e documentos institucionais. | Formato candidato; suporte e limites a confirmar. |
| DOCX | Procedimentos, textos comerciais, descrições e perguntas/respostas. | Formato candidato; suporte e limites a confirmar. |
| XLSX | Catálogos estruturados, preços, regiões, matrizes e listas. | Formato candidato; estrutura, limites e importação a confirmar. |
| CSV | Dados tabulares e importações simples. | Formato candidato; delimitador, codificação e limites a confirmar. |
| PPTX | Apresentações comerciais e institucionais. | Pendente de confirmação. |
| TXT/Markdown | Conteúdo textual simples e documentação. | Pendente de confirmação. |
| Áudio | Gravações, orientações faladas e treinamentos. | Pendente: formatos, duração, transcrição, idioma, tamanho e custo. |
| Vídeo | Treinamentos e apresentações gravadas. | Pendente; não assumir suporte. |
| Links/URLs | Páginas institucionais, páginas de produto e materiais hospedados. | Pendente: rastreamento, autenticação, atualização e limites. |

## 6.1 Limites que precisam ser levantados

- Tamanho máximo por arquivo, por tipo de arquivo e por card.
- Tamanho total máximo por base e por empresa.
- Quantidade máxima de arquivos por card e por base.
- Limite de páginas por PDF e limite de linhas/abas/células por planilha.
- Duração máxima de áudio/vídeo, caso sejam suportados.
- Tempo de processamento, tamanho após extração e limite de conteúdo indexável.
- Política para arquivos protegidos por senha, corrompidos, digitalizados ou compostos por imagens.
- Tratamento de planilhas com múltiplas abas, fórmulas, células mescladas e cabeçalhos inconsistentes.
- Retentativa, reprocessamento, substituição e exclusão de documentos.
- Armazenamento, retenção, versionamento e custo operacional.

Não definir um limite universal arbitrário nesta etapa. O limite ideal deve ser estabelecido a partir da infraestrutura real, do pipeline de processamento e de testes com bases existentes.

# 7. Orientação contextual e qualidade do conteúdo

Todo card deve apresentar instruções antes do preenchimento. O ícone de informação deve explicar por que aquele conteúdo é necessário, o que deve conter, exemplos de conteúdo adequado e os riscos de não fornecer informações suficientes.

| **Elemento de orientação** | **Comportamento esperado** |
|---|---|
| O que informar | Explicação direta do conteúdo esperado. |
| Nível de detalhe | Indicar se basta uma resposta curta ou se é necessária descrição detalhada. |
| Exemplo | Mostrar exemplo fictício de preenchimento adequado, sem induzir o cliente a copiar dados incorretos. |
| Formato | Informar se o conteúdo é preenchido em campos, enviado em arquivo ou ambos. |
| Consequência | Explicar como a ausência ou baixa qualidade pode prejudicar as respostas e ações do agente. |
| Status | Mostrar o que está faltando e como corrigir. |
| Aviso de atualização | Alertar quando conteúdo pode ficar desatualizado, como preços, estoque, horários e disponibilidade. |

Exemplo de aviso contextual: “Este conteúdo ajuda o SDR a apresentar corretamente os produtos e serviços. Se a descrição, os benefícios e as condições comerciais estiverem incompletos, o agente poderá responder de forma limitada ou precisar encaminhar a dúvida para uma pessoa da equipe.”

# 8. Ciclo de vida, ativação e publicação

- Criar a base a partir do modelo de agente ou selecionar uma base existente da empresa.
- Exibir os cards exigidos para aquele modelo, com tipo de preenchimento e obrigatoriedade identificados.
- Permitir salvar como rascunho mesmo com campos ou arquivos pendentes.
- Validar campos obrigatórios e a presença dos arquivos exigidos pelo card.
- Processar arquivos e apresentar estados: aguardando envio, enviado, processando, processado, falha ou precisa de revisão.
- Impedir publicação quando houver campo obrigatório vazio, arquivo obrigatório ausente ou processamento obrigatório com falha.
- Ao publicar, disponibilizar a versão válida para vínculo/uso, sem ativá-la automaticamente se o controle de ativação estiver desligado.
- Permitir ativar/desativar a base independentemente de sua existência e sem apagar seu conteúdo.
- Permitir editar uma base ativa. Mudanças devem gerar uma nova versão ou estado de rascunho, evitando substituir silenciosamente a versão em uso.
- Permitir reativar a base após correções e nova publicação.

Regra importante: publicar e ativar são ações distintas. Publicar significa que a versão passou pelas validações e está apta a ser utilizada. Ativar significa autorizar seu uso pelo agente vinculado. Uma base publicada pode permanecer desativada.

# 9. Estados e mensagens sugeridos

| **Estado** | **Significado** | **Ação/feedback** |
|---|---|---|
| Não iniciado | Nenhum conteúdo informado. | Orientar por onde começar. |
| Incompleto | Há campos ou arquivos obrigatórios faltando. | Listar exatamente os itens pendentes. |
| Processando | Arquivo enviado e em processamento. | Informar que ainda não está pronto para uso. |
| Falha no processamento | Arquivo não pôde ser extraído ou indexado. | Informar motivo conhecido e permitir substituir/reprocessar. |
| Pronto para publicar | Requisitos mínimos atendidos. | Habilitar publicação. |
| Publicado | Versão validada e disponível para vínculo/uso. | Mostrar versão e data. |
| Ativo | Base autorizada para uso pelo agente. | Permitir desativação. |
| Desativado | Base preservada, mas não utilizada. | Permitir reativação. |
| Rascunho | Alterações ainda não publicadas. | Permitir continuar edição. |

# 10. Relação entre bases e agentes

- Uma base pode ser vinculada a vários agentes da mesma empresa.
- Um agente pode utilizar várias bases.
- O vínculo deve ser explícito; não ativar automaticamente uma base para todos os agentes.
- Na edição do agente, apresentar a seção “Bases de conhecimento” com as bases disponíveis da empresa e controles de vínculo.
- No detalhe da base, apresentar os agentes que a utilizam e permitir adicionar/remover vínculos.
- Remover um vínculo não exclui a base nem seus arquivos.
- Não permitir vínculo entre empresas diferentes.
- A base precisa estar publicada e ativa para ser considerada disponível ao agente; confirmar a regra final de combinação entre status da base e status do vínculo.

# 11. Relação com o protótipo atual do Personalizador

O HTML de referência apresenta uma configuração por áreas como Identidade, Conhecimento e Horários, com campos como perguntas frequentes, informações para lembrar, assuntos a evitar, links e documentos. Também prevê campos cadastrais e perfis como Atendimento, Vendas, Suporte e Financeiro. O protótipo serve como referência de campos e experiência atual, mas não demonstra, por si só, que o backend já implementa os 12 cards, validações, ingestão de formatos ou limites descritos nesta matriz.

Diferença proposta: a DEV-363 evolui de uma área genérica de conhecimento para uma configuração orientada por modelo de agente, com cards específicos, instruções, regras de obrigatoriedade, modalidades de entrada e estados de validação.

# 12. Pendências para validação posterior

| **ID** | **Pendência** | **Como validar** |
|---|---|---|
| P01 | Confirmar quais formatos de arquivo o pipeline atual aceita. | Levantar serviços, bibliotecas e testes de ingestão. |
| P02 | Definir limites de tamanho e quantidade. | Medir infraestrutura e testar arquivos reais. |
| P03 | Confirmar suporte a áudio e transcrição. | Verificar pipeline, idiomas, duração, custo e armazenamento. |
| P04 | Confirmar suporte a planilhas. | Testar XLSX/CSV reais, múltiplas abas, volume e estrutura. |
| P05 | Definir se links serão rastreados e atualizados automaticamente. | Avaliar crawler, autenticação, frequência e limites. |
| P06 | Definir como arquivos obrigatórios serão configurados por card. | Especificar metadados e regras do catálogo de agentes. |
| P07 | Definir validação semântica de documentos. | Distinguir validação técnica de revisão de qualidade do conteúdo. |
| P08 | Confirmar versionamento e reprocessamento. | Validar comportamento de edição, substituição e rollback. |
| P09 | Confirmar política de publicação, ativação e vínculo. | Validar estados e regras de disponibilidade. |
| P10 | Revisar matriz contra agentes reais. | Etapa planejada para sessão posterior; usar Lívia/Ômega Ferramentas como um dos casos de referência. |
| P11 | Mapear API externa de conhecimento do cliente (E3.4). | Avaliar autenticação, consulta, atualização, sincronização, segurança e viabilidade; decidir se entra na versão atual ou backlog. |

# 13. Critérios de aceite propostos para o SDR

- O catálogo do SDR apresenta os cards definidos para o modelo.
- Cada card informa objetivo, modalidade de preenchimento e obrigatoriedade.
- Campos obrigatórios e condicionais são identificados e validados.
- Cards que exigem arquivos informam formatos aceitos, conteúdo esperado e limites configurados.
- O cliente consegue salvar rascunho sem completar todos os cards.
- A publicação é bloqueada quando há requisito obrigatório pendente, com indicação clara do que falta.
- A plataforma distingue arquivo enviado de arquivo processado com sucesso.
- A base pode ser publicada sem ser ativada automaticamente.
- O cliente consegue ativar e desativar a base sem perder dados.
- A base pode ser vinculada a um ou mais agentes da mesma empresa, e um agente pode utilizar múltiplas bases.
- Remover vínculo não exclui a base nem seu conteúdo.
- O cliente recebe orientações e alertas contextuais sobre a qualidade e a ausência de informações.
- A configuração não declara como suportado nenhum formato ou limite que ainda não tenha sido confirmado tecnicamente.

# 14. Observações finais

Esta versão consolida a proposta funcional para um agente SDR e registra explicitamente as incertezas. Os 12 cards são uma matriz inicial abrangente, não uma lista universal imutável: determinados segmentos podem exigir cards adicionais, dispensar cards condicionais ou alterar campos conforme o processo comercial.

A validação com agentes reais e o levantamento técnico de formatos, tamanhos, processamento e API externa ficam como etapas posteriores. Até essa validação, os itens marcados como candidatos ou pendentes não devem ser tratados como requisitos técnicos fechados.

# 15. Matriz dos demais modelos de agente

Esta seção amplia a DEV-363 para os três modelos definidos no escopo: SDR, Vendas e CS. A matriz do SDR já consta nas seções anteriores. As matrizes de Vendas e CS abaixo são propostas funcionais iniciais, a validar com agentes reais, responsáveis de negócio e equipe técnica. Não representam confirmação de formatos suportados.

# 15.1 Como interpretar os tipos de card

| **Tipo** | **Definição prática** | **Exemplo** |
|---|---|---|
| Fixo estruturado | Campos predefinidos; o cliente preenche valores e não altera a estrutura. | Horários, regras de transferência, política de desconto. |
| Misto | Campos estruturados + possibilidade de anexar documentos/links complementares. | Produtos, políticas comerciais, procedimentos. |
| Dependente de arquivo | O conteúdo principal é fornecido por arquivo; a plataforma pede metadados e valida presença/processamento. | Catálogo técnico ou manual operacional extenso. |
| Dinâmico/recorrente | Conteúdo que muda frequentemente; precisa de atualização ou integração confiável. | Preço, estoque, status de pedido, SLA em tempo real. |

A classificação 'dinâmico/recorrente' descreve a frequência de atualização, não um formato de arquivo. Um conteúdo pode ser misto e também dinâmico. O card deve informar o tipo de conteúdo, o formato de entrada, a obrigatoriedade e a regra de atualização.

# 15.2 Regra geral de obrigatoriedade

- Obrigatório: ausência impede publicar/ativar o agente para o uso previsto, salvo se o cliente declarar uma condição de não aplicabilidade prevista no próprio card.
- Condicional: obrigatório apenas quando a empresa executa aquela operação. Exemplo: política de entrega só é exigida se há entrega.
- Recomendado: melhora a qualidade, mas a ausência não bloqueia.
- Opcional: complemento sem impacto no aceite mínimo.
- Card obrigatório não significa que todos os campos internos sejam obrigatórios. A obrigatoriedade deve ser definida campo a campo.
- Se um card obrigatório for inaplicável, exigir justificativa/declaração explícita, não um preenchimento fictício.

# 16. Agente de Vendas — matriz de conhecimento

Objetivo: conduzir oportunidades comerciais, diagnosticar necessidades, apresentar soluções, tratar objeções, apoiar propostas e orientar o fechamento dentro das alçadas autorizadas.

## 16.1 Identidade e posicionamento comercial

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: campos fixos + apresentação institucional opcional. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Campos no topo; documento institucional em anexo separado, com versão e data. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Nome da empresa e marca | Obrigatório | Nome oficial e como deve ser apresentada. |
| O que a empresa vende | Obrigatório | Resumo das soluções e categorias. |
| Proposta de valor | Obrigatório | Por que o cliente deve considerar a empresa. |
| Tom e abordagem comercial | Obrigatório | Formalidade, objetividade, consultiva ou direta. |
| Diferenciais comprováveis | Recomendado | Diferenciais que podem ser sustentados por evidências. |
| Apresentação institucional | Opcional | PDF/PPTX candidato, se houver. |

Arquivos e formatos: PDF, DOCX e PPTX candidatos; suporte real pendente.

Risco se ausente ou incorreto: Sem posicionamento, o agente pode apresentar a empresa de forma genérica ou inconsistente.

## 16.2 Portfólio de produtos e serviços

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: cadastro estruturado de múltiplos itens + catálogo opcional. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Lista de produtos em cards repetíveis; detalhe abre ficha completa. Não aceitar apenas nome e preço. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Nome do item | Obrigatório por item | Identificação do produto/serviço. |
| Descrição e escopo | Obrigatório por item | O que inclui, como funciona e limites. |
| Preço ou regra de cotação | Obrigatório por item | Preço, faixa ou indicação explícita de orçamento sob consulta. |
| Benefícios e diferenciais | Obrigatório por item | Benefícios reais e argumentos aprovados. |
| Especificações | Condicional | Atributos técnicos relevantes. |
| Público indicado | Recomendado | Perfil adequado. |
| Condições comerciais | Condicional | Pagamento, prazo, garantia e contratação. |
| Materiais/links do item | Opcional | Ficha técnica, página, catálogo. |

Arquivos e formatos: PDF/DOCX para fichas; XLSX/CSV para importação tabular; PPTX como material de apoio. Tudo candidato, validar ingestão.

Risco se ausente ou incorreto: Informação insuficiente pode gerar oferta errada, comparação incorreta ou promessa comercial indevida.

## 16.3 Preços, propostas e condições

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto; campos estruturados para regras e arquivo/planilha apenas se necessário. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Campos para regras que o agente precisa interpretar; tabela de preços anexada somente quando houver catálogo extenso e controlado. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Modelo de precificação | Obrigatório | Preço fixo, faixa, por projeto, por volume ou sob consulta. |
| Moeda e unidade | Obrigatório | R$, unidade, mensalidade, hora, pacote etc. |
| Descontos permitidos | Obrigatório | Limites, condições e necessidade de aprovação. |
| Condições de pagamento | Condicional | Formas e prazos efetivamente aceitos. |
| Validade de proposta | Condicional | Prazo de validade padrão. |
| Itens não inclusos | Recomendado | Custos ou entregas fora do escopo. |
| Alçada de negociação | Obrigatório | O que o agente pode negociar e o que exige humano. |

Arquivos e formatos: XLSX/CSV/PDF candidatos; API ou integração recomendável para preços que mudam frequentemente.

Risco se ausente ou incorreto: Pode cotar errado, conceder condição não autorizada ou transmitir preço desatualizado.

## 16.4 Processo de venda e etapas do funil

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Fixo estruturado + documentos de playbook opcionais. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Fluxo visual/etapas estruturadas, com texto de apoio e playbook anexo se existir. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Etapas do funil | Obrigatório | Etapas, ordem e critério de passagem. |
| Ações por etapa | Obrigatório | O que fazer e qual informação coletar. |
| Critérios de avanço | Obrigatório | Sinais objetivos para avançar. |
| Critérios de perda/desqualificação | Recomendado | Quando encerrar ou marcar como perdido. |
| Próxima ação esperada | Obrigatório | Agendar, enviar proposta, demonstração ou follow-up. |
| Responsável por etapa | Condicional | Equipe ou pessoa responsável. |

Arquivos e formatos: PDF/DOCX candidatos para playbook; estrutura de funil deve ser campo nativo ou integração com CRM.

Risco se ausente ou incorreto: Sem processo, o agente pode pular etapas, perder contexto ou não conduzir o fechamento.

## 16.5 Qualificação e diagnóstico de necessidade

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: perguntas estruturadas + critérios e exemplos. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Editor de perguntas e critérios em estrutura repetível; documentos de metodologia podem complementar. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Perguntas de diagnóstico | Obrigatório | Perguntas que identificam necessidade e contexto. |
| Critérios de qualificação | Obrigatório | Orçamento, urgência, autoridade, necessidade ou critérios próprios. |
| Dados mínimos do lead | Obrigatório | Informações que precisam ser coletadas. |
| Sinais de oportunidade | Recomendado | Comportamentos ou respostas que indicam intenção. |
| Sinais de desqualificação | Recomendado | Quando não há aderência. |
| Regras por segmento | Condicional | Critérios diferentes por tipo de cliente. |

Arquivos e formatos: PDF/DOCX candidatos.

Risco se ausente ou incorreto: Diagnóstico fraco pode levar a propostas sem aderência e baixa conversão.

## 16.6 Objeções e argumentação

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: biblioteca de objeções em campos + playbook opcional. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Biblioteca pesquisável por categoria, com múltiplos registros editáveis. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Objeção | Obrigatório por registro | Preço, prazo, concorrente, prioridade etc. |
| Resposta aprovada | Obrigatório por registro | Resposta objetiva e verdadeira. |
| Evidências permitidas | Recomendado | Cases, dados, certificações ou referências. |
| Limites de argumentação | Obrigatório | O que não pode prometer ou afirmar. |
| Gatilho de transferência | Recomendado | Quando vendedor humano assume. |

Arquivos e formatos: PDF/DOCX como apoio; conteúdo principal em campos estruturados.

Risco se ausente ou incorreto: Sem orientação, o agente pode improvisar, pressionar ou usar argumentos sem comprovação.

## 16.7 Concorrência e posicionamento comparativo

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Campos estruturados + documentos opcionais. |
| Obrigatoriedade proposta | Recomendado |
| Visualização/edição recomendada | Registros comparativos por concorrente; anexos apenas como evidência. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Concorrentes relevantes | Opcional | Nomes e contexto. |
| Comparativos autorizados | Recomendado | Comparação factual e fonte. |
| Diferenciais verificáveis | Recomendado | Pontos comprovados. |
| Restrições | Obrigatório se o card for utilizado | O que não afirmar sobre concorrentes. |

Arquivos e formatos: PDF/DOCX/XLSX candidatos.

Risco se ausente ou incorreto: Pode fazer alegações falsas ou prejudicar a credibilidade da empresa.

## 16.8 Materiais de venda e prova social

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Dependente de arquivos + links e metadados. |
| Obrigatoriedade proposta | Recomendado |
| Visualização/edição recomendada | Biblioteca de materiais com filtros por etapa e público; preview antes de compartilhar. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Material | Obrigatório por registro | Catálogo, case, apresentação, depoimento ou vídeo/link. |
| Título e resumo | Obrigatório por registro | O que contém. |
| Etapa/público de uso | Recomendado | Quando compartilhar. |
| Permissão de compartilhamento | Obrigatório | Interno, público ou restrito. |
| Validade/versão | Recomendado | Data e versão. |

Arquivos e formatos: PDF/PPTX/DOCX e URLs candidatos; vídeo pendente de confirmação.

Risco se ausente ou incorreto: Material desatualizado, confidencial ou inadequado pode ser enviado ao lead.

## 16.9 Políticas de venda, contratação e garantia

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: regras em campos + documentos oficiais. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Campos para regras críticas; documento oficial versionado como evidência ou fonte complementar. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Regras de contratação | Obrigatório | Como formalizar e o que é necessário. |
| Garantias e limites | Condicional | Garantias realmente oferecidas. |
| Cancelamento/devolução | Condicional | Política aplicável. |
| Prazos e condições | Condicional | Prazos oficiais e ressalvas. |
| Aprovações necessárias | Obrigatório | O que exige autorização humana. |

Arquivos e formatos: PDF/DOCX candidatos.

Risco se ausente ou incorreto: Pode assumir compromissos contratuais ou informar política incorreta.

## 16.10 Follow-up e cadência comercial

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Fixo estruturado + modelos de mensagem. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Cadência em etapas e modelos editáveis; não depender somente de um PDF. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Quando realizar follow-up | Obrigatório | Intervalos e gatilhos. |
| Limite de tentativas | Obrigatório | Quantidade máxima e quando parar. |
| Modelos por situação | Recomendado | Após reunião, proposta, ausência de resposta etc. |
| Condições de encerramento | Obrigatório | Quando encerrar a cadência. |
| Restrições de canal/horário | Condicional | Regras de contato e consentimento. |

Arquivos e formatos: Campos nativos; DOCX/PDF de playbook opcional.

Risco se ausente ou incorreto: Sem regra, pode insistir excessivamente, contatar em momento inadequado ou abandonar oportunidade cedo demais.

## 16.11 Encaminhamento, proposta e fechamento

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Fixo estruturado. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Campos de regras e destino; integração com CRM/agenda precisa ser avaliada separadamente. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Gatilhos para vendedor humano | Obrigatório | Pedido de proposta, negociação complexa, exceção. |
| Destino e responsável | Obrigatório | Fila/equipe configurada. |
| Dados que acompanham o lead | Obrigatório | Resumo, necessidade, orçamento, urgência e histórico. |
| Critério para considerar venda concluída | Condicional | Se o agente participa do processo de fechamento. |
| Limites de autonomia | Obrigatório | Ações que não pode concluir sozinho. |

Arquivos e formatos: Sem arquivo obrigatório; configurações de destino podem ser administrativas.

Risco se ausente ou incorreto: Pode fechar ou encaminhar incorretamente e perder informações importantes.

# 17. Agente de Customer Success (CS) — matriz de conhecimento

Objetivo: apoiar adoção, onboarding, uso correto, resolução inicial de dúvidas, acompanhamento de sucesso, prevenção de churn e encaminhamento de solicitações, respeitando políticas, SLAs e limites de acesso.

## 17.1 Identidade, escopo e canais de CS

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: campos estruturados + documentos institucionais opcionais. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Campos objetivos; links e documento institucional como complemento. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Papel do CS | Obrigatório | O que o time acompanha e quais resultados busca. |
| Escopo de atendimento | Obrigatório | O que CS resolve e o que não resolve. |
| Perfil de cliente atendido | Obrigatório | Segmentos, planos ou tipos de conta. |
| Canais oficiais | Obrigatório | Canais válidos e horários. |
| Tom e linguagem | Obrigatório | Como se comunicar com clientes. |
| Apresentação do time | Opcional | Documento institucional, se houver. |

Arquivos e formatos: PDF/DOCX candidatos.

Risco se ausente ou incorreto: Pode assumir responsabilidades fora do escopo ou orientar o cliente no canal errado.

## 17.2 Produtos, serviços, planos e funcionalidades

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: catálogo estruturado + documentação de apoio. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Catálogo navegável por produto/plano, com documentação vinculada a cada item. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Produto/plano | Obrigatório por item | Nome e versão/plano. |
| Descrição e finalidade | Obrigatório | O que entrega e para quem. |
| Funcionalidades incluídas | Obrigatório | O que está incluído em cada plano. |
| Limitações e pré-requisitos | Obrigatório | Restrições, dependências e requisitos. |
| Uso básico | Recomendado | Como utilizar. |
| Alterações por plano/versão | Condicional | Diferenças entre planos e versões. |

Arquivos e formatos: PDF/DOCX/PPTX e links candidatos; confirmar formatos e indexação.

Risco se ausente ou incorreto: Pode orientar sobre funcionalidade inexistente, plano errado ou expectativa não suportada.

## 17.3 Onboarding e implantação

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: checklist estruturado + guias/documentos. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Checklist com etapas, responsáveis e status; anexos associados a cada etapa. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Etapas do onboarding | Obrigatório | Sequência desde a contratação até a ativação. |
| Dados necessários do cliente | Obrigatório | Informações e acessos solicitados, sem coletar senhas. |
| Responsabilidades do cliente | Obrigatório | Ações e prazos esperados. |
| Responsabilidades da empresa | Obrigatório | O que a equipe executa. |
| Critérios de conclusão | Obrigatório | Como saber que onboarding terminou. |
| Prazos padrão | Condicional | Somente se houver SLA oficial. |
| Materiais de apoio | Recomendado | Guias, vídeos e tutoriais. |

Arquivos e formatos: PDF/DOCX e links; vídeos dependem de confirmação técnica.

Risco se ausente ou incorreto: Pode orientar etapas incorretas, gerar atraso ou deixar pendências de implantação.

## 17.4 Base de dúvidas e procedimentos de atendimento

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: perguntas/respostas estruturadas + artigos e documentos. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Busca por categoria e palavras-chave; artigos curtos, passo a passo e FAQ. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Pergunta/problema | Obrigatório por registro | Dúvida ou situação real. |
| Resposta/procedimento | Obrigatório | Passos claros e aprovados. |
| Categoria | Recomendado | Acesso, configuração, cobrança, uso etc. |
| Pré-condições | Recomendado | O que precisa estar verdadeiro antes do procedimento. |
| Quando escalar | Obrigatório | Critério para transferir. |
| Fonte/versão | Recomendado | Documento oficial e data de revisão. |

Arquivos e formatos: PDF/DOCX/HTML/URLs candidatos; suporte técnico pendente.

Risco se ausente ou incorreto: Respostas incompletas podem aumentar retrabalho ou levar o cliente a executar procedimento errado.

## 17.5 Suporte funcional e troubleshooting

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: árvore de diagnóstico + manuais e artigos. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Árvore guiada com passos e decisão; anexos de manual como apoio, não substituto de critérios críticos. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Sintoma/problema | Obrigatório por procedimento | Como o cliente identifica o problema. |
| Perguntas de diagnóstico | Obrigatório | Informações necessárias antes de orientar. |
| Passos de solução | Obrigatório | Sequência testada e segura. |
| Resultado esperado | Obrigatório | Como confirmar resolução. |
| Condições de parada | Obrigatório | Quando não continuar tentando. |
| Critério de escalonamento | Obrigatório | Quando transferir para suporte técnico. |
| Ações proibidas | Obrigatório | Não pedir senha, não alterar dados sem autorização etc. |

Arquivos e formatos: PDF/DOCX e links candidatos; imagens de tela podem ser úteis, confirmar suporte.

Risco se ausente ou incorreto: Pode recomendar ações perigosas, piorar incidente ou atrasar atendimento humano.

## 17.6 Planos, cobrança e temas financeiros do cliente

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: campos de política + documentos oficiais; dados individuais via integração. |
| Obrigatoriedade proposta | Condicional |
| Visualização/edição recomendada | Separar política geral de dados individuais. Dados de faturas, pagamentos e contratos não devem ser mantidos em PDF estático como verdade atual. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Planos e preços vigentes | Obrigatório se CS informa planos/preços | Valores e itens incluídos. |
| Ciclo e regras de cobrança | Condicional | Mensalidade, vencimento, reajuste etc. |
| Upgrade/downgrade | Condicional | Regras e efeitos. |
| Cancelamento | Condicional | Procedimento e política. |
| Reembolso/estorno | Condicional | Política e limites de atuação. |
| Dados financeiros individuais | Não armazenar como conteúdo geral | Consultar sistema autorizado e autenticação apropriada. |

Arquivos e formatos: PDF/DOCX para políticas; dados transacionais exigem integração segura, não arquivo genérico.

Risco se ausente ou incorreto: Pode informar cobrança errada, expor dado indevido ou prometer ajuste financeiro sem autorização.

## 17.7 Políticas, SLA e níveis de serviço

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: campos estruturados + documento oficial versionado. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Campos para horários, prioridade e limites; documento oficial pode detalhar política. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Horários e dias de atendimento | Obrigatório | Calendário oficial e feriados, quando aplicável. |
| SLA por prioridade/canal | Condicional | Tempos de resposta e resolução oficialmente definidos. |
| Classificação de prioridade | Obrigatório | Critérios para baixa, média, alta ou crítica. |
| Exceções e indisponibilidades | Condicional | Como agir em incidentes e feriados. |
| Compromissos não garantidos | Obrigatório | O que o agente não deve prometer. |

Arquivos e formatos: PDF/DOCX candidatos; dados que mudam devem ter atualização controlada.

Risco se ausente ou incorreto: Pode prometer prazo inexistente ou classificar incorretamente uma urgência.

## 17.8 Retenção, adoção e sucesso do cliente

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Misto: playbooks estruturados + materiais de apoio. |
| Obrigatoriedade proposta | Recomendado |
| Visualização/edição recomendada | Playbooks em etapas, com gatilhos e ações permitidas; métricas individuais preferencialmente via integração. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Sinais de baixa adoção | Recomendado | Comportamentos que indicam risco. |
| Sinais de churn | Recomendado | Indicadores de cancelamento. |
| Ações de recuperação | Recomendado | Abordagens autorizadas. |
| Marcos de sucesso | Recomendado | Resultados que o cliente deve alcançar. |
| Critérios de health score | Condicional | Se houver metodologia definida. |
| Limites de atuação | Obrigatório se o agente executar ações de retenção | O que pode oferecer ou negociar. |

Arquivos e formatos: PDF/DOCX/XLSX candidatos para playbooks e matrizes; métricas em tempo real exigem fonte integrada.

Risco se ausente ou incorreto: Pode não identificar risco de churn ou oferecer benefício não autorizado.

## 17.9 Incidentes, reclamações e escalonamento

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Fixo estruturado + procedimentos anexos. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Fluxo de decisão e formulário de coleta de contexto; documentos de resposta a incidentes complementam. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Tipos de incidente | Obrigatório | Categorias e exemplos. |
| Critérios de gravidade | Obrigatório | Impacto, abrangência e urgência. |
| Dados a coletar | Obrigatório | Informações necessárias para investigação. |
| Ações iniciais permitidas | Obrigatório | O que o agente pode fazer sem risco. |
| Quando escalar imediatamente | Obrigatório | Gatilhos críticos. |
| Destino e equipe | Obrigatório | Fila responsável. |
| Mensagem ao cliente | Recomendado | Como comunicar sem especular. |

Arquivos e formatos: PDF/DOCX candidatos; integração com sistema de chamados é uma dependência possível.

Risco se ausente ou incorreto: Pode minimizar incidente, atrasar escalonamento ou transmitir causa não confirmada.

## 17.10 Feedback, NPS/CSAT e solicitações

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Campos estruturados + regras de pesquisa. |
| Obrigatoriedade proposta | Recomendado |
| Visualização/edição recomendada | Modelos de pesquisa e regras de encaminhamento; respostas registradas no sistema apropriado. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Quando solicitar feedback | Recomendado | Momento e contexto. |
| Perguntas autorizadas | Recomendado | NPS, CSAT ou perguntas próprias. |
| Tratamento de feedback negativo | Obrigatório se pesquisa for utilizada | Ação e encaminhamento. |
| Consentimento e canal | Condicional | Regras de contato e privacidade. |
| Destino do registro | Condicional | CRM, help desk ou ferramenta de pesquisa. |

Arquivos e formatos: Modelos em campos; dados e métricas dependem de integração.

Risco se ausente ou incorreto: Pode gerar pesquisa fora de hora, ignorar insatisfação ou perder feedback.

## 17.11 Contatos, responsáveis e governança da conta

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Campos estruturados + integração para dados vivos. |
| Obrigatoriedade proposta | Condicional |
| Visualização/edição recomendada | Campos para regras gerais; dados individuais e históricos devem vir de CRM/sistema de CS autorizado. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Responsáveis e papéis | Obrigatório quando CS usa contatos da conta | Quem é administrador, usuário-chave e decisor. |
| Canais autorizados | Condicional | Canais e preferências de contato. |
| Regras de acesso | Obrigatório se orientar permissões | Quem pode solicitar cada ação. |
| Histórico e status da conta | Não manter manualmente como fonte definitiva | Consultar CRM/CS platform integrada. |
| Dados sensíveis | Não incluir em documentos genéricos | Aplicar controles de acesso e minimização. |

Arquivos e formatos: Arquivos apenas para organogramas ou matrizes gerais; integração para dados mutáveis.

Risco se ausente ou incorreto: Pode falar com pessoa errada, divulgar informação restrita ou agir sem autorização.

## 17.12 Encaminhamento e transferência entre equipes

| **Configuração** | **Definição** |
|---|---|
| Tipo de card | Fixo estruturado. |
| Obrigatoriedade proposta | Obrigatório |
| Visualização/edição recomendada | Mapa de motivos e destinos com regras estruturadas; validar filas disponíveis no sistema. |

| **Campo ou conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Motivos de transferência | Obrigatório | Cobrança, suporte técnico, comercial, cancelamento etc. |
| Destino por motivo | Obrigatório | Equipe/fila válida. |
| Informações obrigatórias no repasse | Obrigatório | Resumo, cliente, impacto, tentativas e urgência. |
| Critérios de retorno ao CS | Recomendado | Quando o caso deve voltar ao acompanhamento. |
| Limites do agente | Obrigatório | O que não pode resolver ou prometer. |

Arquivos e formatos: Sem arquivo obrigatório; depende de configuração administrativa/integrada.

Risco se ausente ou incorreto: Pode transferir para fila errada, interromper atendimento ou perder contexto.

# 18. Comparativo entre os modelos

| **Dimensão** | **SDR** | **Vendas** | **CS** |
|---|---|---|---|
| Objetivo principal | Identificar e qualificar oportunidades. | Converter oportunidades e apoiar negociação/fechamento. | Garantir adoção, sucesso, retenção e boa experiência. |
| Conhecimento crítico | Empresa, portfólio, público, qualificação e encaminhamento. | Portfólio, preço, proposta, objeções, funil e alçadas. | Produto, onboarding, procedimentos, SLA, incidentes e retenção. |
| Conteúdo mais estruturado | Produtos, qualificação, FAQ, regras de transferência. | Preços, condições, etapas, objeções, cadência e limites. | Procedimentos, políticas, SLAs, escalonamento e onboarding. |
| Arquivos mais úteis | Catálogos, apresentação, playbook e FAQ. | Catálogos, tabelas comerciais, propostas modelo, cases e playbooks. | Manuais, tutoriais, políticas, artigos e procedimentos. |
| Dependência de integração | CRM e agenda, conforme fluxo. | CRM, precificação, estoque e propostas. | CRM/CS, help desk, billing, tickets e dados de uso. |
| Risco central | Qualificar mal ou prometer algo sem base. | Ofertar/negociar incorretamente ou assumir compromisso. | Orientar errado, violar política ou atrasar escalonamento. |

# 19. Regras de apresentação e edição recomendadas

- Não apresentar todos os campos e uploads de uma vez. Exibir os cards em uma lista com status e abrir o detalhe sob demanda.
- Cada card deve mostrar: nome, finalidade, tipo (fixo/misto/dependente de arquivo), obrigatoriedade, status e resumo do que falta.
- Dentro do card, separar campos estruturados, documentos anexados e links. Não misturar tudo em uma caixa de texto livre.
- Usar formulários repetíveis para listas: produtos, objeções, perguntas frequentes, procedimentos, materiais e concorrentes.
- Para arquivos, exigir metadados mínimos: título, categoria, descrição, versão/data e, quando necessário, público ou etapa de uso.
- Exibir formatos e limites reais retornados pela plataforma. Não listar extensões candidatas como se estivessem habilitadas.
- Oferecer pré-visualização, substituição, remoção e reprocessamento quando tecnicamente suportados.
- Mostrar impacto de ausência com linguagem concreta e proporcional; não usar mensagens alarmistas.
- Permitir salvar rascunho, validar card individualmente e visualizar progresso geral por agente.
- Quando um dado muda frequentemente, indicar data da última atualização e alertar sobre risco de desatualização.

# 20. Dependências técnicas e limites de responsabilidade

- A base de conhecimento contém conhecimento estável, regras e documentos de referência. Dados transacionais ou em tempo real — estoque, status de pedido, pagamento, tickets, agenda e métricas individuais — devem vir de integrações/sistemas de origem.
- Um arquivo anexado não garante que o agente conseguirá consultar seus dados corretamente. É necessário pipeline de extração, segmentação, indexação, recuperação e testes.
- Campos estruturados são preferíveis para regras críticas, permissões, preços com estrutura definida, horários, critérios de qualificação e destinos de transferência.
- Documentos são adequados para conteúdo extenso, manuais, políticas e materiais de apoio, mas não devem substituir campos estruturados quando a plataforma precisa validar uma regra específica.
- Para informações que mudam com frequência, definir responsável, frequência de revisão, data de validade e fonte oficial.
- Autenticação, autorização, segregação entre empresas, logs, versionamento e tratamento de dados pessoais devem ser considerados no desenho técnico.

# 21. Plano de validação por agente

| **Etapa** | **Atividade** | **Resultado esperado** |
|---|---|---|
| 1. Revisão funcional | Validar cards e campos com responsáveis de SDR, Vendas e CS. | Lista aprovada, removida ou ajustada por modelo. |
| 2. Levantamento de operação real | Analisar prompts, ferramentas, fluxos, documentos e exemplos de atendimento de cada agente. | Evidência do que cada agente realmente consulta e executa. |
| 3. Teste de conteúdo | Simular perguntas e tarefas com base completa, incompleta e incorreta. | Identificar conteúdo mínimo e riscos reais. |
| 4. Levantamento técnico | Confirmar formatos, limites, ingestão, indexação, atualização e falhas. | Matriz de capacidades suportadas e restrições. |
| 5. Definição de aceite | Fechar obrigatoriedade, bloqueios, avisos e critérios de publicação. | Especificação final por agente. |

# 22. Status desta versão

A DEV-363 passa a conter uma matriz inicial para SDR, Vendas e CS. A seção SDR permanece como proposta detalhada anterior; Vendas e CS foram mapeados com base nas responsabilidades típicas desses modelos e precisam ser confrontados com os agentes reais da Upp. Nenhum formato de arquivo, limite de tamanho, comportamento de integração ou regra técnica não verificada deve ser considerado aprovado.

# 23. Ampliação do inventário — agentes individuais 001 a 005

Esta ampliação complementa as matrizes-modelo SDR, Vendas e CS das seções anteriores. O inventário de oito fichas contém cinco referências individuais existentes e três perfis preliminares. As duas fichas SDR (Beta e Lívia) são agentes distintos, ainda que possam compartilhar um perfil-base no catálogo. A matriz abaixo preserva suas diferenças operacionais.

# 23.1 Inventário consolidado dos oito registros

| **Ficha** | **Agente** | **Categoria** | **Status da referência** |
|---|---|---|---|
| 001 | Clara — Alfa Gás | Financeiro | Agente existente; prompt analisado. |
| 002 | SDR — Beta Colchões | SDR / Pré-vendas | Agente existente; qualificação e roteamento. |
| 003 | Lívia — Ômega Ferramentas | SDR / Pré-vendas multissetorial | Agente existente; pesquisa de produtos e triagem. |
| 004 | Bianca — Vida Leve | Vendas / Comercial | Implementação cancelada; sem validação operacional. |
| 005 | Téo — Sigma Indústria | Recepção / Triagem | Agente existente; roteamento multissetorial. |
| 006 | Customer Success | Gestão de clientes | Perfil preliminar; prompt real não confirmado. |
| 007 | Suporte | Suporte técnico | Perfil preliminar; prompt real não confirmado. |
| 008 | Gestor de Atendimento | Gestão operacional | Perfil preliminar; prompt real não confirmado. |

# 24. Ficha 001 — Clara | Financeiro | Alfa Gás

A Clara atende clientes, fornecedores e colaboradores em rotinas financeiras: títulos, segunda via de boletos, notas fiscais, comprovantes, dúvidas de cobrança, contas a pagar, despesas, cartões e frota. Exige identificação antes de revelar dados financeiros e encaminha decisões à equipe.

## 24.1 Dados oficiais da empresa e contatos

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + links opcionais |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Formulário fixo com campos individuais e fonte oficial. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Razão social/nome fantasia | Obrigatório | Identificação oficial. |
| Canais do Financeiro | Obrigatório | Telefone, WhatsApp e e-mail oficiais. |
| Horários/expediente | Obrigatório | Dias, horários, intervalo e retorno fora do expediente. |
| Escopo do Financeiro | Obrigatório | Cobrança, negociação, contas a pagar, despesas, cartões e frota. |
| Contatos de outros setores | Condicional | Comercial e pós-venda, quando houver redirecionamento. |

Arquivos: Sem arquivo obrigatório; PDF institucional opcional. Contatos e horários devem ficar em campos estruturados.

Risco: Contato ou horário errado pode direcionar mal o cliente ou gerar expectativa indevida.

## 24.2 Procedimentos por tipo de solicitação

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto: campos + procedimentos |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Cards separados por jornada; passo a passo e exceções. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Tipos de demanda | Obrigatório | Boleto, nota, comprovante, negociação, contestação, fornecedor, despesas/cartões/frota. |
| Fluxo de segunda via/nota | Obrigatório | Consulta, envio, exceções e encaminhamento. |
| Fluxo de comprovante | Obrigatório | Tipo de arquivo válido, registro e confirmação. |
| Fluxo de fornecedor | Condicional | Dados mínimos e destino. |
| Fluxo de colaborador | Condicional | Regras para despesas, cartões e frota. |
| Critérios de encaminhamento | Obrigatório | Quando e para quem transferir. |

Arquivos: PDF/DOCX de procedimentos como complemento; campos estruturados para regras críticas. ERP/financeiro via integração.

Risco: Orientação incorreta, comprovante mal classificado ou demanda enviada ao setor errado.

## 24.3 Política de cobrança e negociação

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto; regras estruturadas + política oficial |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Campos de permissão explícitos; cliente não edita regras de segurança. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Informações permitidas sobre juros/multas | Obrigatório | Texto aprovado e condições de informação. |
| Descontos/parcelamentos | Obrigatório | Alçada: pode informar, não pode conceder ou deve encaminhar. |
| Situações de decisão humana | Obrigatório | Contestação, protesto, jurídico e exceções. |
| Regras informativas oficiais | Condicional | Texto exato autorizado. |

Arquivos: PDF/DOCX versionado; tabelas XLSX só se houver faixas oficiais. Limites de upload pendentes.

Risco: Pode prometer desconto, prazo ou condição não autorizada; risco financeiro/reputacional.

## 24.4 Identificação, sigilo e documentos financeiros

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo + anexos condicionais |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Área de anexos com classificação, status de processamento e vínculo ao atendimento. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Método de identificação | Obrigatório | Documento ou autenticação antes de revelar títulos/valores. |
| Dados que podem ser exibidos | Obrigatório | Limites de CPF/CNPJ e dados financeiros. |
| Dados proibidos | Obrigatório | Senhas, códigos, cartão e credenciais. |
| Tipos de documento | Condicional | Comprovante, boleto, nota e anexos de atendimento. |
| Tratamento de arquivo inválido | Obrigatório | Solicitar arquivo correto ou encaminhar. |

Arquivos: PDF e imagem aparecem na operação; confirmar extensões, OCR e tamanho. DOCX/planilhas não são padrão para comprovantes.

Risco: Exposição de dados financeiros ou registro de documento incorreto.

# 25. Ficha 002 — SDR | Beta Colchões

Agente de pré-vendas que recebe leads, verifica carteira/card ativo, identifica origem, coleta cidade/interesse e direciona à unidade, franquia ou equipe. Escopo identificado: colchões, sofás e móveis.

## 25.1 Portfólio de produtos

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto: cadastro estruturado + catálogo |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Produtos em fichas individuais, com filtros e anexos. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Produto/categoria | Obrigatório | Colchões, sofás e móveis; identificação individual. |
| Descrição/características | Obrigatório | Tipo, composição, dimensões e atributos confirmados. |
| Necessidade atendida | Obrigatório | Aplicação e perfil de uso. |
| Imagens/catálogo oficial | Recomendado | Material visual vigente. |
| Preço/condição | Condicional | Somente se autorizado; ficha indica que negociação é do vendedor. |
| Estoque | Dinâmico | Consultar fonte atualizada; não usar PDF estático. |

Arquivos: PDF/DOCX para catálogos; XLSX/CSV candidato para listas; imagens para produtos. Formatos e limites além de PDF/imagem a confirmar.

Risco: Pode indicar item inadequado ou informar preço/estoque incorreto.

## 25.2 Cobertura, unidades e franquias

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto: campos + planilha opcional |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Tabela cidade → unidade/franquia, editável e pesquisável. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Cidades/regiões atendidas | Obrigatório | Cobertura atual. |
| Unidade/franquia responsável | Obrigatório | Destino por cidade/bairro. |
| Endereço/contato/link | Obrigatório | Dados oficiais. |
| Regiões sem painel | Obrigatório | Regra de direcionamento para franquia. |
| Exceções de cobertura | Recomendado | Casos específicos. |

Arquivos: XLSX/CSV candidatos para cobertura extensa; PDF de apoio; links estruturados. Limites pendentes.

Risco: Lead pode ser enviado para unidade errada ou receber link incorreto.

## 25.3 Qualificação, carteira e roteamento

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + playbook |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Fluxo visual por cenário: carteira, card ativo, lead novo e cidade sem painel. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Dados mínimos por jornada | Obrigatório | Interesse, cidade/bairro e dados definidos no fluxo. |
| Critérios de carteira | Obrigatório | Como identificar carteira e equipe responsável. |
| Critérios de card ativo | Obrigatório | Como consultar e direcionar card existente. |
| Origem/UTM | Obrigatório | Tags e classificações oficiais; não inferir cidade. |
| Quando criar card | Obrigatório | Condições e proteção contra duplicidade. |
| Quando transferir/franquia | Obrigatório | Destino e gatilho. |

Arquivos: Campos estruturados; PDF/DOCX de playbook opcional. CRM/UTM são dados vivos via integração.

Risco: Duplicidade, transferência errada ou qualificação excessiva.

## 25.4 Follow-up e histórico

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo + integração CRM |
| Obrigatoriedade | Obrigatório se follow-up estiver habilitado |
| Visualização/edição | Timeline do lead e cadência configurável. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Etapas/gatilhos | Obrigatório | Cadência oficial R1/R2/R3 ou equivalente. |
| Condições de retomada | Obrigatório | Inatividade e estado da conversa. |
| Critério de encerramento | Obrigatório | Quando parar. |
| Consulta ao histórico | Obrigatório | Evitar repetir pergunta ou ação. |
| Proteção contra duplicidade | Obrigatório | Não recriar card ou transferir às cegas. |

Arquivos: Sem arquivo obrigatório; regras em campos e histórico via CRM.

Risco: Mensagens repetidas, registros duplicados e experiência ruim.

# 26. Ficha 003 — Lívia | SDR Ômega Ferramentas

SDR comercial com triagem multissetorial. Qualifica necessidade, pesquisa produtos, apresenta opções e transfere ao vendedor; também encaminha e-commerce, financeiro, assistência técnica, lojas e currículos. Não fecha venda.

## 26.1 Informações da empresa, lojas e canais

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + links |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Tabela de unidades com links e horários. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Descrição/segmento | Obrigatório | Atividade e soluções oficiais. |
| Telefone/site | Obrigatório | Canais oficiais. |
| Unidades/lojas | Obrigatório | Nome, endereço, telefone e localização. |
| Horários por unidade | Obrigatório | Dias, intervalos e exceções. |
| Canais de currículo | Condicional | Canal oficial quando jornada habilitada. |
| Escopo de jornadas | Obrigatório | Comercial, e-commerce, financeiro, assistência, lojas e currículo. |

Arquivos: Sem arquivo obrigatório; PDF institucional opcional. Dados de lojas em campos estruturados.

Risco: Informação de loja, horário ou canal incorreta.

## 26.2 Produtos, aplicações e catálogo

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto + consulta dinâmica |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Catálogo pesquisável com fichas; resultado de ERP separado do conteúdo estático. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Nome/código do produto | Obrigatório por item | Identificação oficial. |
| Descrição/especificações | Obrigatório | Características e limitações. |
| Aplicação/compatibilidade | Obrigatório quando relevante | Material, uso e requisitos técnicos confirmados. |
| Categoria/marca | Recomendado | Organização do catálogo. |
| Ficha técnica/imagens | Recomendado | Materiais oficiais. |
| Preço/estoque/promoção | Dinâmico | Consulta a ERP/site/fonte vigente. |

Arquivos: PDF/DOCX para fichas; XLSX/CSV para catálogo; imagens. Preço/estoque via ferramenta/API, não arquivo estático.

Risco: Produto incompatível, preço/estoque errado ou promoção fora da vigência.

## 26.3 Qualificação e diagnóstico

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + perguntas condicionais |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Wizard conversacional contextual. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Dados comerciais | Obrigatório | Nome, empresa/uso, cidade, quantidade, prazo e pagamento quando aplicável. |
| Necessidade/aplicação | Obrigatório | O que precisa resolver. |
| Requisitos indispensáveis | Condicional | Características que não podem faltar. |
| Preferências | Opcional | Marca/configuração desejada. |
| Orçamento | Opcional/condicional | Não exigir se não for necessário. |
| Regra de perguntas | Obrigatório | Uma informação por vez e sem repetição. |

Arquivos: Campos estruturados; playbook PDF/DOCX opcional.

Risco: Busca inadequada ou atendimento transformado em formulário.

## 26.4 Jornadas multissetoriais e políticas

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + documentos de procedimento |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Jornadas habilitáveis por cliente; não assumir todas em todo SDR. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Comercial | Obrigatório | Compra, cotação, pesquisa e transferência. |
| E-commerce | Condicional | Compra, rastreio, cancelamento e devolução. |
| Financeiro | Condicional | Cadastro, boleto e encaminhamento. |
| Assistência técnica | Condicional | Defeito, manutenção, conserto e garantia; sem decisão técnica. |
| Lojas/currículo | Condicional | Dados oficiais e destino. |
| Limites comerciais | Obrigatório | Preço, estoque, frete, desconto e prazo: o que exige consulta ou vendedor. |

Arquivos: PDF/DOCX para políticas; ferramentas para preço, estoque, financeiro e CRM.

Risco: Resposta fora do escopo, promessa comercial ou triagem errada.

# 27. Ficha 004 — Bianca | Vendedora Vida Leve

Agente de venda consultiva e fechamento pelo WhatsApp. Referência cancelada e sem validação operacional. Conteúdos de saúde, alegações, contraindicações, ofertas e produtos são específicos da Vida Leve e não devem ser generalizados.

## 27.1 Produtos, composição e orientações oficiais

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto: campos + fichas técnicas |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Catálogo por produto com versão, status e mídia. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Nome/status do produto | Obrigatório | Ativo, descontinuado ou fora do catálogo. |
| Descrição/finalidade | Obrigatório | Uso e público previstos. |
| Composição | Condicional | Ingredientes/ativos quando aplicável. |
| Modo de uso | Condicional | Somente instrução oficial. |
| Contraindicações/advertências | Obrigatório quando aplicável | Restrições e alertas. |
| Benefícios/alegações permitidas | Obrigatório | Apenas alegações aprovadas. |
| Imagens oficiais | Obrigatório por oferta quando aplicável | Correspondência exata ao produto/kit. |

Arquivos: PDF/DOCX para fichas; XLSX/CSV para ofertas; imagens. Validar extensões e limites.

Risco: Informação inadequada de saúde, produto errado ou alegação não autorizada.

## 27.2 Preços, kits, combos e promoções

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto + dados estruturados atualizáveis |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Ofertas versionadas; vincular produto, preço, foto e link. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Preço e vigência | Obrigatório | Valor, moeda, validade. |
| Composição do kit | Obrigatório | Produtos e quantidades. |
| Parcelamento/frete/garantia | Condicional | Condições confirmadas. |
| Brindes/promoções | Condicional | Regra, canal e período. |
| Link oficial | Obrigatório por oferta ativa | URL correspondente. |
| Aceite antes do link | Obrigatório | Enviar somente após aceite claro. |
| Produtos descontinuados | Obrigatório | Bloqueio de oferta. |

Arquivos: XLSX/CSV/PDF candidatos; preço/campanha exige atualização estruturada ou integração.

Risco: Preço/link/foto divergente, promessa indevida ou venda de item descontinuado.

## 27.3 Descoberta, argumentação e objeções

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + playbook |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Fluxo por produto e biblioteca de objeções. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Perguntas de descoberta | Obrigatório | Objetivo/contexto por produto. |
| Critérios de recomendação | Obrigatório | Regras de escolha. |
| Argumentos permitidos | Obrigatório | Benefícios aprovados. |
| Objeções/respostas | Recomendado | Respostas autorizadas. |
| Limites de saúde | Obrigatório | Sem diagnóstico, prescrição ou promessa de cura. |
| Gatilho humano | Obrigatório | Dúvidas individuais ou fora da base. |

Arquivos: PDF/DOCX de treinamento como complemento; regras críticas em campos.

Risco: Recomendação inadequada, promessa de resultado ou aconselhamento indevido.

## 27.4 Depoimentos, mídias e follow-up

| **Configuração** | **Definição** |
|---|---|
| Tipo | Dependente de mídia + campos; cadência fixa |
| Obrigatoriedade | Recomendado/condicional |
| Visualização/edição | Biblioteca de mídia com filtro e timeline comercial. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Depoimento autorizado | Obrigatório por item | Conteúdo e permissão. |
| Produto relacionado | Obrigatório | Vínculo correto. |
| Etapas/gatilhos de follow-up | Obrigatório se habilitado | Cadência e limite. |
| Estado da oferta | Obrigatório | Produto, kit, preço, link e etapa. |
| Argumentos já utilizados | Obrigatório | Prevenir repetição. |
| Critério de encerramento | Obrigatório | Quando parar. |

Arquivos: Imagem/áudio/vídeo são candidatos; suporte e consentimento pendentes. Histórico/CRM via integração.

Risco: Uso de depoimento sem autorização, insistência ou oferta antiga.

# 28. Ficha 005 — Téo | Recepcionista Sigma Indústria

Agente de primeiro contato e triagem. Identifica intenção e encaminha para Comercial, Compras ou Financeiro. Não negocia nem toma decisões técnicas/administrativas.

## 28.1 Informações institucionais e base oficial

| **Configuração** | **Definição** |
|---|---|
| Tipo | Misto: campos + base documental |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Campos institucionais + FAQ pesquisável. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Nome/segmento/descrição | Obrigatório | Dados oficiais da empresa. |
| Produtos/serviços em alto nível | Obrigatório | O que oferece. |
| Canais/endereço | Condicional | Informações autorizadas. |
| Horários/expediente | Obrigatório | Dias, horários e regra fora do expediente. |
| Setores/responsabilidades | Obrigatório | Comercial, Compras, Financeiro e outros habilitados. |
| Fonte oficial | Obrigatório | Base consultada antes de afirmar fatos. |

Arquivos: PDF/DOCX/links candidatos; dados críticos em campos. Suporte atual de links deve ser confirmado por implementação.

Risco: Informação institucional errada ou setor mal indicado.

## 28.2 Intenções e roteamento

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Tabela de regras, destinos e gatilhos. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Intenção Comercial | Obrigatório | Comprar, fabricar, recuperar, retífica, orçamento e pedido. |
| Intenção Compras | Obrigatório | Fornecedor que quer vender para a empresa. |
| Intenção Financeiro | Obrigatório | Boleto, pagamento, comprovante, nota e cobrança. |
| Assuntos ambíguos | Obrigatório | Uma pergunta de esclarecimento e destino se persistir. |
| RH/outros assuntos | Condicional | Destino definido pela empresa. |
| Destinos/equipes | Obrigatório | Mapeamento oficial. |
| Transferência imediata | Obrigatório | Reclamação, pedido humano, atraso, andamento e casos prioritários. |

Arquivos: Campos e mapa visual intenção → setor → equipe; IDs ocultos do cliente.

Risco: Transferência errada ou atraso em demanda prioritária.

## 28.3 Qualificação mínima e dados por setor

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + campos condicionais |
| Obrigatoriedade | Condicional por jornada |
| Visualização/edição | Não exibir formulário universal. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Dados Comercial | Condicional | Assunto, material, quantidade e dados aplicáveis. |
| Dados Compras | Condicional | Produto/serviço oferecido, quantidade e dados aplicáveis. |
| Dados Financeiro | Condicional | Assunto, valor e documento quando necessário. |
| Regra de pergunta única | Obrigatório | Não repetir pergunta. |
| Dados já recebidos | Obrigatório | Aproveitar histórico e anexos. |
| Condição de transferência | Obrigatório | Não prolongar se já pode encaminhar. |

Arquivos: Campos condicionais por intenção; anexos só quando necessários.

Risco: Coleta excessiva, repetição ou bloqueio indevido de transferência.

## 28.4 Criação de card e confirmação de transferência

| **Configuração** | **Definição** |
|---|---|
| Tipo | Fixo estruturado + integração |
| Obrigatoriedade | Obrigatório |
| Visualização/edição | Fluxo administrativo com status de ferramenta. |

| **Campo/conteúdo** | **Obrigatoriedade** | **Detalhamento** |
|---|---|---|
| Quando criar card | Obrigatório | Somente Comercial e uma vez por demanda. |
| Dados mínimos para card | Obrigatório | Somente dados recebidos. |
| Proteção contra duplicidade | Obrigatório | Consultar estado atual. |
| Destino e anotação | Obrigatório | Motivo e contexto conhecido. |
| Confirmação de sucesso | Obrigatório | Somente após retorno válido. |
| Tratamento de falha | Obrigatório | Não repetir automaticamente nem declarar sucesso. |

Arquivos: Sem arquivo obrigatório; ações dependem do CRM/atendimento.

Risco: Card duplicado, transferência não realizada ou falsa confirmação.

# 29. Integração das oito fichas com as matrizes-modelo

As seções anteriores deste documento já contêm as matrizes-modelo de Vendas e Customer Success e a matriz inicial genérica de SDR. As fichas 001 a 005 agora foram detalhadas individualmente. Para evitar confusão: a matriz-modelo não substitui as regras particulares dos agentes existentes; o perfil preliminar não deve ser tratado como agente já implantado.

| **Agente** | **Relação com matriz-modelo** | **Ponto que exige cuidado** |
|---|---|---|
| Clara | Financeiro — ficha individual | Sigilo, identificação e dados financeiros; não generalizar regras Alfa Gás. |
| SDR Beta | SDR — referência individual | Cobertura, carteira, franquias, UTM e roteamento. |
| Lívia | SDR — referência individual ampliada | Catálogo industrial e triagem multissetorial; preço/estoque via ferramentas. |
| Bianca | Vendas — referência histórica | Cancelada/não validada; ofertas e alegações de saúde específicas. |
| Téo | Recepção/Triagem — perfil próprio | Roteamento Comercial/Compras/Financeiro; não negocia nem decide. |
| Customer Success | Perfil preliminar de catálogo | Cadência, dados de uso e integrações ainda não confirmados. |
| Suporte | Perfil preliminar de catálogo | Procedimentos seguros, limites técnicos e escalonamento. |
| Gestor de Atendimento | Perfil preliminar de catálogo | Indicadores, fórmulas, permissões e BI ainda não confirmados. |

# 30. Observação sobre a DEV-363

O mapeamento original da DEV-363 separa: E3.1 criação da base guiada pelo agente (Frontend); E3.2 visualização e administração do vínculo base ↔ agente (Frontend); E3.3 requisitos mínimos de conteúdo por agente e bloqueio no backend (Backend); E3.4 avaliação de API externa de conhecimento (a mapear, possível item futuro). Esta especificação detalha principalmente E3.1 e E3.3 e registra o vínculo requerido em E3.2. E3.4 permanece pendente de estudo.

No mapeamento original, envio/leitura de PDF e imagem, links, perguntas/respostas e status de processamento constam como existentes/aprovados. Formatos adicionais — DOCX, XLSX, CSV, PPTX, áudio e vídeo — e limites de tamanho/quantidade precisam de confirmação técnica. Não foram definidos números arbitrários de MB/GB.
