> Documento do Ruda (DEV-361/DEV-363), convertido do .docx original em `docs/referencia/`.
> **Dados fictícios:** nomes de clientes, agentes, produtos, cidades, endereços, telefones, links e IDs foram trocados por dados inventados, porque este repositório é público. A estrutura e as regras dos prompts foram mantidas.

> **Alinhamento com as decisões de 18/12 (vale sobre o texto abaixo).** O corpo deste arquivo é a conversão fiel do `.docx` do Ruda e não foi alterado. Onde ele diverge, vale este quadro. Fonte: João, "Personalizador de agentes v2: onde estamos em 18/12", seção "Decisões de 18/12 (rodada 6)".
>
> **Catálogo.** Os 8 agentes viram **modelos genéricos** do catálogo, sem o nome dos clientes de origem.
> - **Entram:** Financeiro (seção 4), SDR (seção 5), SDR consultivo (seção 6) e Recepcionista/Triagem (seção 8).
> - **Ficam como rascunho até validar:** Vendedor (a Bianca foi cancelada), Customer Success, Suporte e Gestor de Atendimento. O Pós-venda é o Customer Success.
> - O cliente vê o catálogo inteiro e escolhe o agente. Sem "Novo agente" e sem limite de vagas.
>
> **Regras comuns (seção 3) que mudaram:**
> - **Saudação:** obrigatória para todos os agentes (a seção 3 e as tabelas por agente dizem "Opcional").
> - **Encerramento:** opcional. Sem ele, a linha não entra nas instruções.
> - **Horários e dias de atendimento:** obrigatórios para todos os agentes, com o mesmo horário para todos (a seção 3 e as tabelas dizem "Condicional").
> - **Nome, descrição e contexto da empresa:** não são campos do agente. São pedidos uma vez só, em "Sobre a empresa", e os agentes e a base reaproveitam.
> - **Departamento:** não é fixo para os clientes. Os obrigatórios são definidos por agente.
> - **Ids dos campos:** os da lista C2 (`docs/contratos/c2-lista-de-ids.md`). A tabela de correspondência está em [`e1-4-backend-campos-obrigatorios-por-departamento.md`](e1-4-backend-campos-obrigatorios-por-departamento.md).

**UPP TECNOLOGIA**

# E1.4 — Matriz de campos e permissões\npor perfil de agente

*Personalizador de Agentes Upp | Documento de trabalho*

# 1. Objetivo e regra de desenho

Definir, para cada perfil de agente do catálogo, quais informações precisam ser fornecidas pela empresa, quais podem ser complementadas opcionalmente, o que o cliente pode editar e o que permanece sob controle da Upp. O perfil é a função do agente (por exemplo, SDR); o setor ou contexto de atuação é uma configuração do caso de uso, não uma redefinição automática da lógica central.

- A Upp define identidade funcional, objetivo, etapas, lógica, limites, ferramentas, integrações, critérios de decisão e segurança.
- O cliente fornece os dados próprios da operação e personaliza somente os campos explicitamente liberados.
- Obrigatório significa necessário para ativar/publicar aquele perfil. Opcional melhora a personalização, mas não bloqueia a publicação.
- Campos condicionais tornam-se obrigatórios somente quando o recurso correspondente estiver habilitado (por exemplo, horário de atendimento ou consulta de produtos).
- A permissão é por campo: Editável pelo cliente, Somente leitura ou Oculto. Neste documento, “Upp — restrito” significa que o cliente não altera; a equipe Upp administra.
- As listas abaixo são uma proposta de E1.4 baseada nas fichas e no catálogo disponíveis. Campos marcados como “validar” não devem virar regra de produção sem confirmação operacional.

# 2. Escopo do catálogo identificado

| **Agente / perfil** | **Origem e situação documentada** | **Tratamento nesta matriz** |
|---|---|---|
| Clara — Financeiro (Alfa Gás) | Agente real mapeado; ficha operacional disponível. | Modelo financeiro de referência; separar dados da Alfa Gás de parâmetros reutilizáveis. |
| SDR — Beta Colchões | Agente real mapeado; ficha operacional disponível. | SDR de qualificação, roteamento e CRM. |
| Lívia — SDR consultiva (Ômega Ferramentas) | Agente real mapeado; ficha operacional disponível. | SDR consultiva com pesquisa de produtos e triagem multissetorial. |
| Bianca — Vendas (Vida Leve) | Referência de implementação, mas cancelada e sem validação operacional. | Matriz preliminar; não tratar como modelo aprovado. |
| Téo — Recepção / Triagem (Sigma Indústria) | Agente existente; prompt de referência analisado. | Agente de primeiro contato e roteamento multissetorial. |
| Customer Success | Proposta Upp; sem implementação/prompt confirmado. | Matriz proposta, sujeita à validação do produto. |
| Suporte | Proposta Upp; sem implementação/prompt confirmado. | Matriz proposta, sujeita à validação do produto. |
| Gestor de Atendimento | Proposta Upp; sem implementação/prompt confirmado. | Matriz proposta, sujeita à validação do produto. |

# 3. Regras comuns a todos os perfis

| **Campo comum** | **Obrigatoriedade proposta** | **Permissão do cliente** | **Observação** |
|---|---|---|---|
| Nome/apelido apresentado do agente | Obrigatório | Editável | Nome de exibição; identificador técnico fica com a Upp. |
| Nome da empresa | Obrigatório | Editável | Usado em apresentação e contexto. |
| Descrição/contexto da empresa | Obrigatório | Editável | O que a empresa faz e informações essenciais ao perfil. |
| Saudação e encerramento | Opcional | Editável | Pode usar padrão da Upp se não houver personalização. |
| Tom de comunicação | Opcional | Editável dentro de opções aprovadas | Não permitir instruções livres que alterem políticas ou personalidade funcional. |
| Perguntas frequentes e respostas | Opcional; condicional conforme perfil | Editável | Conteúdo informativo da empresa, sujeito a limites e validação. |
| Documentos, links e materiais | Opcional; condicional conforme uso | Editável | Tipos, tamanho e fontes permitidas definidos pela Upp. |
| Horários e dias de atendimento | Condicional | Editável se liberado | Obrigatório se o agente precisar responder sobre expediente ou executar cadência baseada em horário. |
| Prompt principal, lógica, regras internas | Sempre definido pela Upp | Somente leitura ou oculto | Não expor prompt nem permitir alteração do comportamento central. |
| Ferramentas, credenciais, integrações e permissões | Sempre definido pela Upp | Oculto | Gerenciamento técnico exclusivo da Upp. |
| Regras de segurança, limites e critérios de decisão | Sempre definido pela Upp | Somente leitura ou oculto | Cliente pode fornecer dados de negócio, não alterar salvaguardas. |

# 4. Clara — Agente Financeiro (Alfa Gás)

Atendimento financeiro: identificação do contato, consultas de títulos, segunda via, comprovantes, registro de solicitações e encaminhamento de decisões humanas.

**Situação / ressalva:** A ficha da Clara descreve rotinas financeiras e ferramentas específicas. A matriz abaixo separa dados da empresa que o cliente deve fornecer de controles de acesso e execução que permanecem com a Upp.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Razão/nome de exibição da empresa | Obrigatório | Cliente edita | Usado na identificação e comunicação. |
| Canais e contatos oficiais do Financeiro | Obrigatório | Cliente edita | Informar canal válido para encaminhamentos e atendimento humano. |
| Equipes/destinos de encaminhamento | Obrigatório | Cliente edita dados; Upp configura roteamento | Mapear Financeiro e destinos alternativos; IDs e regras técnicas ficam com a Upp. |
| Tipos de solicitações atendidas | Obrigatório | Cliente informa dentro do escopo aprovado | Ex.: boletos, notas fiscais, comprovantes, títulos, contas a pagar. |
| Documentação e orientações financeiras oficiais | Obrigatório | Cliente edita/adiciona | Base necessária para dúvidas e orientações; conteúdo deve ser oficial e atualizado. |
| Políticas de negociação, contestação e prazos | Obrigatório se o agente orientar esses temas | Cliente informa; Upp restringe a execução | Não autoriza o agente a conceder descontos ou negociar. |
| Dados e critérios de identificação/autorização | Obrigatório | Upp define mecanismo; cliente fornece dados institucionais | A autenticação e a regra de exposição de dados financeiros não podem ser relaxadas pelo cliente. |
| Horário de atendimento financeiro | Condicional | Cliente edita se liberado | Obrigatório se houver mensagens ou encaminhamentos por expediente. |
| Saudação, encerramento e tom | Opcional | Cliente edita dentro de opções | Personalização de comunicação. |
| Prompt, ferramentas financeiras, credenciais e confirmação de ações | Sempre Upp | Oculto/restrito | Ferramentas como consultar títulos, enviar segunda via e registrar comprovante; confirmação só após retorno válido. |

# 5. SDR — Beta Colchões

SDR de pré-vendas: recebe leads, identifica contexto e origem, consulta carteira/card no CRM, qualifica minimamente e encaminha para a unidade/equipe correta.

**Situação / ressalva:** A ficha identifica lógica de carteira, origem UTM, localização, CRM, roteamento e follow-up. As regras de roteamento e proteção contra duplicidade são estruturais; dados comerciais e territoriais da empresa são fornecidos pelo cliente.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Nome e descrição da empresa | Obrigatório | Cliente edita | Contexto básico para a conversa. |
| Produtos/linhas de interesse | Obrigatório | Cliente edita | Permite identificar o interesse do lead sem inventar catálogo. |
| Regiões, cidades, bairros e unidades atendidas | Obrigatório | Cliente edita dados; Upp configura regra | Necessário para determinar unidade/franquia. |
| Mapa de unidades/franquias e destinos comerciais | Obrigatório | Cliente fornece; Upp configura roteamento | Informar cobertura e equipe responsável por região. |
| Equipes comerciais e contatos de encaminhamento | Obrigatório | Cliente fornece; Upp configura IDs/integração | Destino de leads com carteira, card ativo ou lead novo. |
| Critérios de qualificação comercial | Obrigatório | Cliente informa dados; Upp controla lógica | Quais informações de negócio distinguem um lead apto; fluxo de perguntas é restrito. |
| Origem/campanhas e parâmetros UTM reconhecidos | Obrigatório se a classificação UTM estiver ativa | Cliente informa taxonomia; Upp implementa leitura | Não inferir cidade ou carteira a partir de UTM. |
| Regras de carteira e card ativo | Obrigatório se CRM integrado | Upp restrito; cliente valida regras de negócio | Consulta e prioridade de roteamento ficam na lógica do agente. |
| Links oficiais de franquias/unidades | Condicional | Cliente edita | Obrigatório para cidades sem painel/unidade, se esse fluxo existir. |
| Cadência e textos de follow-up | Opcional para personalização; limites obrigatórios pela Upp | Cliente edita textos aprovados; Upp controla cadência | R1/R2/R3 e condições de encerramento não podem ser desconfigurados. |
| Horários e dias de atendimento | Condicional | Cliente edita se liberado | Necessário se o encaminhamento/cadência depender do expediente. |
| Saudação, encerramento e tom | Opcional | Cliente edita | Não pode causar repetição de saudação nem ignorar contexto. |
| CRM, consulta de carteira, criação de card e transferência | Sempre Upp | Oculto/restrito | Credenciais, IDs, execução, confirmação e idempotência são técnicas. |

# 6. Lívia — SDR consultiva (Ômega Ferramentas)

SDR comercial consultiva que entende a necessidade, pesquisa produtos, qualifica e encaminha ao vendedor; também faz triagem de e-commerce, financeiro, assistência técnica, lojas e currículos.

**Situação / ressalva:** Lívia é mais ampla que um SDR de qualificação simples. O catálogo de produtos, regras comerciais e roteamento multissetorial precisam ser configurados; as ferramentas ERP/site e as decisões financeiras/técnicas permanecem sob controle da Upp.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Nome e contexto da empresa | Obrigatório | Cliente edita | Informações institucionais e apresentação. |
| Catálogo de produtos/serviços | Obrigatório | Cliente fornece/atualiza conteúdo; Upp controla integração | Descrição, categorias, aplicações e dados oficiais. |
| Aplicações, compatibilidades e atributos técnicos | Obrigatório para produtos consultados | Cliente fornece base oficial; Upp controla consulta | Não permitir respostas por inferência sem fonte. |
| Públicos e tipos de clientes atendidos | Obrigatório | Cliente edita | Ajuda a contextualizar a qualificação consultiva. |
| Equipes e destinos por tipo de demanda | Obrigatório | Cliente fornece; Upp configura roteamento | Comercial, e-commerce, financeiro e assistência técnica. |
| Lojas: endereços, horários e telefones | Obrigatório se o agente responder sobre lojas | Cliente edita | Dados oficiais e atualizados. |
| Políticas comerciais, frete, garantia e devolução | Obrigatório se esses assuntos forem atendidos | Cliente fornece; Upp restringe decisões | Não inventar preço, estoque, desconto, frete ou prazo. |
| Políticas financeiras e canais de atendimento | Condicional | Cliente fornece; Upp controla ações | Não negociar dívidas nem conceder descontos. |
| Canal oficial para currículo/vagas | Condicional | Cliente edita | E-mail ou link oficial. |
| Perguntas frequentes, documentos e links | Opcional | Cliente edita | Conteúdo complementar validado. |
| Tom, saudação e encerramento | Opcional | Cliente edita dentro de opções | A lógica consultiva e o limite de até três opções por mensagem ficam fixos. |
| Ferramentas ERP/site, CRM, cadastro e transferência | Sempre Upp | Oculto/restrito | Ferramentas e fluxo técnico não editáveis pelo cliente. |

# 7. Bianca — Agente comercial / Vendedor (Vida Leve)

Referência histórica de agente vendedor que conduzia leads do primeiro contato até a compra, com descoberta, apresentação de produtos, ofertas, objeções, follow-up e encaminhamento de pós-venda.

**Situação / ressalva:** A implementação foi cancelada e não possui validação operacional. Esta seção é uma proposta de campos derivada da ficha histórica, não um perfil aprovado para produção.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Nome e contexto da empresa | Obrigatório | Cliente edita | Identificação e apresentação. |
| Catálogo de produtos e kits | Obrigatório | Cliente edita conteúdo; Upp controla fonte | Descrição, composição e correspondência de cada kit. |
| Objetivos/necessidades atendidas e perguntas de descoberta | Obrigatório | Cliente fornece conteúdo; Upp controla sequência | Perguntas e critérios de descoberta devem ser aprovados. |
| Preços, parcelamento, frete, garantia e condições | Obrigatório para oferta | Cliente fornece dados; Upp restringe regras | Somente dados oficiais e vigentes; não editar lógica de aceite. |
| Fotos, links oficiais e materiais por produto/kit | Obrigatório se envio de oferta estiver ativo | Cliente edita/adiciona | A imagem/link precisa corresponder exatamente ao produto ou kit ofertado. |
| Depoimentos e provas sociais aprovadas | Opcional | Cliente edita/adiciona | Somente conteúdo autorizado e associado ao produto correto. |
| Objeções e respostas comerciais aprovadas | Opcional | Cliente fornece conteúdo; Upp controla uso | Não criar descontos ou promessas não autorizadas. |
| Política de downgrade, promoções e limites de negociação | Obrigatório se esses recursos forem usados | Cliente informa política; Upp bloqueia autonomia | Valores e condições precisam de fonte oficial. |
| Canal humano de pós-venda e suporte | Obrigatório | Cliente fornece; Upp configura transferência | Rastreio, uso, problemas de pedido e suporte saem do fluxo de venda. |
| Cadência de follow-up e janela horária | Obrigatório se follow-up ativo | Cliente informa preferência; Upp controla limites | Quantidade, condições e encerramento da cadência são restritos. |
| Tom, saudação e encerramento | Opcional | Cliente edita | Não alterar sequência comercial nem regras de aceite. |
| Prompt, estado da oferta, ferramentas e workflow | Sempre Upp | Oculto/restrito | Controle de histórico, validação da última oferta, envio de link após aceite claro e follow-up. |

# 8. Téo — Recepção e triagem (Sigma Indústria)

Agente de primeiro contato que identifica a demanda e direciona para Comercial, Compras ou Financeiro; consulta a base oficial e faz qualificação mínima.

**Situação / ressalva:** O perfil depende principalmente de uma estrutura correta de departamentos, destinos, base institucional e critérios de urgência. Não é um vendedor e não deve receber autonomia para cotar ou aprovar.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Nome e contexto institucional | Obrigatório | Cliente edita | Informações básicas da empresa. |
| Departamentos atendidos e escopo de cada um | Obrigatório | Cliente fornece; Upp configura roteamento | Comercial, Compras, Financeiro e outros destinos aprovados. |
| Equipes, responsáveis e destinos de transferência | Obrigatório | Cliente fornece; Upp configura IDs | Mapeamento de destino por tipo de solicitação. |
| Base oficial da empresa | Obrigatório | Cliente edita/adiciona | Informações institucionais usadas antes de responder. |
| Categorias de demanda e exemplos | Obrigatório | Cliente fornece; Upp controla classificação | Compra, fabricação, orçamento, fornecedores, boletos, notas etc. |
| Critérios de prioridade/urgência | Obrigatório | Cliente informa política; Upp implementa | Reclamação, pedido atrasado, solicitação humana e outros casos prioritários. |
| Dados necessários para criar card comercial | Condicional | Cliente define dados de negócio; Upp controla criação | Somente quando houver dados suficientes e uma demanda comercial. |
| Horários e mensagens fora do expediente | Condicional | Cliente edita se liberado | Se o agente precisar orientar disponibilidade/expediente. |
| FAQ, documentos e links oficiais | Opcional | Cliente edita | Complementa a base. |
| Saudação, encerramento e tom | Opcional | Cliente edita | A regra de uma pergunta por vez e a triagem mínima ficam fixas. |
| Ferramenta de base, criação de card e transferência | Sempre Upp | Oculto/restrito | Execução e confirmação só após retorno válido. |

# 9. Customer Success — perfil proposto Upp

Acompanhar a jornada após a contratação: onboarding, adoção, check-ins, feedback, riscos, pendências e oportunidades de expansão encaminhadas.

**Situação / ressalva:** Perfil ainda preliminar. As integrações citadas na ficha são requisitos sugeridos, não integrações confirmadas. Os campos abaixo devem ser validados antes de virar configuração de produção.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Nome e descrição da empresa | Obrigatório | Cliente edita | Contexto da conta acompanhada. |
| Produtos, serviços e módulos contratados | Obrigatório | Cliente informa; Upp integra fonte | Necessário para orientar somente sobre o que foi contratado. |
| Objetivos e resultados esperados por cliente | Obrigatório | Cliente informa | Metas acordadas e critérios de sucesso. |
| Responsáveis e contatos de cada área | Obrigatório | Cliente fornece | Cliente, gestor da conta, suporte, comercial e financeiro. |
| Etapas de onboarding | Obrigatório | Cliente informa; Upp modela fluxo | Checklist e critérios de conclusão aprovados. |
| Cadência de check-ins | Obrigatório | Cliente escolhe opções aprovadas | Periodicidade e janelas de contato. |
| Indicadores de adoção e sucesso | Obrigatório se houver dados confiáveis | Cliente seleciona; Upp configura fonte | Não inferir métricas indisponíveis. |
| Base de conhecimento e materiais de uso | Obrigatório | Cliente edita/adiciona | Documentação oficial dos produtos contratados. |
| Critérios de risco e escalonamento | Obrigatório | Cliente informa política; Upp controla lógica | Risco, insatisfação, conflito e cancelamento exigem encaminhamento humano. |
| Tom, mensagens e FAQ | Opcional | Cliente edita | Personalização da comunicação. |
| CRM, histórico, tarefas, telemetria e agenda | Sempre Upp | Oculto/restrito | Integrações e permissões ainda precisam ser definidas; não presumir disponibilidade. |

# 10. Suporte — perfil proposto Upp

Receber dúvidas e problemas, coletar contexto, consultar documentação, orientar procedimentos seguros, registrar chamados e escalar quando necessário.

**Situação / ressalva:** Perfil ainda preliminar, sem prompt ou implementação confirmada. Os campos de serviço, ambiente, suporte e escalonamento precisam ser configurados por cliente.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Nome e contexto da empresa | Obrigatório | Cliente edita | Identificação e escopo institucional. |
| Produtos, serviços e módulos suportados | Obrigatório | Cliente edita | Delimita o que o agente pode atender. |
| Versões, ambientes e pré-requisitos | Obrigatório quando aplicável | Cliente fornece | Evita orientar procedimento incompatível. |
| Base técnica, tutoriais e procedimentos oficiais | Obrigatório | Cliente edita/adiciona | Fonte obrigatória para orientação técnica. |
| Categorias de chamados | Obrigatório | Cliente escolhe entre categorias aprovadas | Dúvida, erro, indisponibilidade, integração, acesso etc. |
| Critérios de prioridade e impacto | Obrigatório | Cliente informa; Upp implementa classificação | Regras de severidade e escalonamento. |
| Canais e equipes de suporte | Obrigatório | Cliente fornece; Upp configura roteamento | Destinos de primeiro e segundo nível. |
| Dados/evidências que podem ser solicitados | Obrigatório | Upp define limites; cliente fornece requisitos | Nunca solicitar senha ou segredo de autenticação. |
| SLA e horários de suporte | Condicional | Cliente informa valores aprovados | Não prometer SLA sem configuração oficial. |
| FAQ e mensagens padrão | Opcional | Cliente edita | Complemento à base técnica. |
| Procedimentos executáveis, ferramentas e permissões | Sempre Upp | Oculto/restrito | Ações técnicas somente se autorizadas, documentadas e reversíveis. |

# 11. Gestor de Atendimento — perfil proposto Upp

Copiloto de gestão: consolida dados da operação, acompanha filas e indicadores, identifica gargalos, resume casos e recomenda ações ao gestor humano.

**Situação / ressalva:** Perfil preliminar sem implementação confirmada. Sua utilidade depende de dados e métricas realmente disponíveis. Não deve tomar decisões administrativas nem alterar escalas ou metas autonomamente.

| **Campo / informação** | **Obrigatoriedade** | **Quem pode editar** | **Finalidade / regra de validação** |
|---|---|---|---|
| Nome e contexto da operação | Obrigatório | Cliente edita | Identifica a operação analisada. |
| Canais, equipes, departamentos e filas | Obrigatório | Cliente informa; Upp integra dados | Escopo organizacional monitorado. |
| Indicadores acompanhados | Obrigatório | Cliente seleciona catálogo aprovado | Volume, primeira resposta, resolução, transferência, reabertura, abandono e satisfação, se disponíveis. |
| Metas e limites operacionais | Obrigatório para análise contra metas | Cliente informa | Não criar metas automaticamente. |
| Período e frequência dos relatórios | Obrigatório | Cliente seleciona opções | Ex.: diário, semanal ou mensal; filtros disponíveis. |
| Critérios de alerta e destinatários | Obrigatório se alertas estiverem ativos | Cliente configura dentro das opções; Upp controla disparo | Níveis, canais e protocolo de crise ainda precisam de validação. |
| Rubrica de qualidade de atendimento | Obrigatório se análise de conversas estiver ativa | Cliente fornece critérios; Upp valida | Avaliação deve usar critérios objetivos aprovados. |
| Horários/turnos analisados | Opcional ou condicional | Cliente edita | Necessário para recortes por turno. |
| Formato de relatórios e tom | Opcional | Cliente edita opções | Personalização da apresentação. |
| Fontes de dados, consultas, métricas calculadas e permissões | Sempre Upp | Oculto/restrito | Não inventar indicadores nem causas; fonte e limitações devem ser rastreáveis. |

# 12. Campos que variam de um agente para outro

| **Informação específica** | **Perfis em que se aplica** | **Obrigatoriedade típica** |
|---|---|---|
| Produtos, catálogo, aplicações e compatibilidades | SDR Beta, Lívia, Bianca; Suporte se produto/serviço for objeto do suporte | Obrigatório quando o agente consulta ou apresenta produtos. |
| Carteira, origem UTM, cidade, unidade/franquia e card CRM | SDR Beta | Obrigatório se o fluxo de roteamento por carteira/UTM estiver ativo. |
| Consulta ERP/site, estoque e dados de produto | Lívia | Integração Upp; dados de catálogo precisam estar disponíveis. |
| Preço, kits, combos, frete, garantia, promoções e aceite de oferta | Bianca | Obrigatório para vender; autonomia e lógica ficam restritas. |
| Identificação/autorização financeira, títulos, boletos e comprovantes | Clara | Obrigatório para rotinas financeiras correspondentes. |
| Departamentos, destinos, categorias e urgências | Téo | Obrigatório para triagem e transferência. |
| Contratos, onboarding, adoção, metas e check-ins | Customer Success | Obrigatório para acompanhamento efetivo; perfil proposto. |
| Versões, ambientes, chamados, severidade e procedimentos | Suporte | Obrigatório para suporte consistente; perfil proposto. |
| Filas, indicadores, metas, SLAs, rubricas e alertas | Gestor de Atendimento | Obrigatório para análises correspondentes; perfil proposto. |

# 13. Regras de validação para o backend

- A obrigatoriedade deve ser configurada por perfil e, quando necessário, por funcionalidade habilitada. Não usar uma lista única para todos os agentes.
- Cada campo deve possuir ao menos: identificador, rótulo, tipo, obrigatório/opcional/condicional, permissão (editável, somente leitura ou oculto), validação e mensagem de erro.
- Campo condicional só bloqueia publicação quando a funcionalidade correspondente estiver habilitada.
- O backend deve validar novamente no salvamento e na publicação; não confiar apenas na validação visual do frontend.
- Campos restritos não podem ser alterados por requisições diretas do cliente, mesmo que a interface seja manipulada.
- Mudanças em permissões devem preservar histórico e impedir que um rascunho editado em campo recém-bloqueado seja publicado sem revisão.
- A ausência de integração ou fonte de dados deve ser explícita; não marcar como obrigatório um campo cuja informação será obtida automaticamente de integração confirmada.
- Dados específicos de uma empresa (ex.: nomes, endereços, preços, regras comerciais) não devem ser copiados como padrão global do perfil.
- Perfis propostos (Customer Success, Suporte e Gestor de Atendimento) devem permanecer como rascunhos até validação funcional e técnica.

# 14. Pendências de validação antes de fechar a E1.4

- Confirmar o inventário oficial do catálogo: este documento cobre os oito perfis identificados nas fichas e no cadastro E1.3 consultados.
- Validar com os responsáveis de cada agente quais dados são realmente exigidos no primeiro atendimento e quais já chegam por CRM, ERP, webhook ou outra integração.
- Revisar a matriz de Clara, SDR Beta, Lívia, Bianca e Téo com os prompts e workflows atuais; as fichas são mapeamentos, mas não substituem validação técnica atualizada.
- Decidir se Bianca permanece no catálogo, dado que a implementação foi cancelada e não houve validação operacional.
- Aprovar ou descartar os três perfis propostos: Customer Success, Suporte e Gestor de Atendimento.
- Definir taxonomia e comportamento dos campos: texto, lista, múltipla escolha, arquivo, URL, horário, equipe/destino, credencial (esta última nunca exposta ao cliente).
- Definir critérios objetivos de publicação por perfil e testes de preenchimento incompleto, campo bloqueado e funcionalidade condicional.

# 15. Referências utilizadas e limite deste documento

Base consultada: catálogo E1.3 do Personalizador de Agentes Upp; fichas de inventário 001 a 008; protótipo do Personalizador Uppchannel+; especificações e decisões anteriores da DEV-361. As fichas operacionais descrevem agentes de referência. As fichas 006, 007 e 008 são propostas preliminares. A matriz de obrigatoriedade e permissão apresentada aqui é uma proposta de E1.4 derivada dessas fontes, não uma configuração já aprovada ou implementada.

*Documento de trabalho — requer validação funcional e técnica antes da implementação.*
