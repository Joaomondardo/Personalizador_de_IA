// Conteudo do guia por tarefa (DEV-368).
//
// CLIENTE: "Guia funcional · Personalizador de Agentes" do Mateus (21/12/2026), copia do documento em
// docs/referencia/guia-funcional-cliente-2026-12-21.pdf. Fiel ao documento (decisao do Ruda, 21/12): cada pagina e uma tarefa, na mesma
// ordem, com o mesmo texto, as mesmas capturas, tabelas e quadros. O negrito (`**`) segue o do documento. Adaptacoes para a tela:
//   1. "pagina N" vira link para a tarefa ("tarefa N"); a coluna "Pagina" do sumario vira o link da linha.
//   2. Sumario: "Clique em uma linha para abrir a pagina. Para voltar, use o link no rodape." vira o texto de `sumario.texto` abaixo
//      (cada tarefa termina com "Voltar ao sumario").
//   3. Tarefa 3, quadro "O seu editor tem menos etapas?": saiu "Em Atendimento geral, a proxima etapa pode ser Identidade." O modelo
//      Atendimento geral esta em RASCUNHO desde a migracao 0008 (esteira por agente) e nao aparece para o cliente.
//   4. Capa: o subtitulo virou a descricao da pagina Guias (textos.ts). Data, publico e rodape ("Abrir Uppchannel") ficaram de fora.
// Texto de tela citado (botoes, campos, etapas) conferido com o painel em 21/12.
//
// UPP: PROPOSTA (textos aguardam a aprovacao do Joao), escrita em 21/12 com as telas desse dia e conferida na tela por
// e2e/guia-upp-passos.spec.ts. Faltam UPP-11 (consumo), UPP-12 (auditoria), UPP-13 (diagnostico) e UPP-14 (publicacao e recuperacao):
// dependem de telas que ainda vao mudar.
import type { Tarefa } from './tipos';

export const TAREFAS_CLIENTE: readonly Tarefa[] = [
  {
    id: 'visao-geral',
    capitulo: 'Agentes de IA / Visão geral',
    titulo: 'O que você precisa fazer?',
    sinonimos: ['sumário', 'por onde começar', 'acesso', 'link de acesso', 'visão geral', 'primeiros passos'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'No **Uppchannel**, abra o Personalizador e confira o nome da sua empresa no menu da conta. Se aparecer “Acesso indisponível”, abra o painel novamente pelo Uppchannel. Cada link de acesso é temporário e vale uma única vez.',
      },
      {
        tipo: 'sumario',
        titulo: 'Sumário por tarefa',
        texto: 'Clique em uma tarefa para abrir. Para voltar, use **Voltar ao sumário** no fim de cada tarefa.',
        colunas: ['Quero...', 'Onde começar'],
        itens: [
          { quero: 'Localizar ou editar um agente', onde: 'Agentes', tarefa: 'localizar-agente' },
          { quero: 'Criar um agente pelo catálogo', onde: 'Escolher no catálogo', tarefa: 'criar-agente' },
          { quero: 'Definir o objetivo do atendimento', onde: 'Objetivo', tarefa: 'definir-objetivo' },
          { quero: 'Ajustar a saudação e o tom das respostas', onde: 'Identidade e Tom', tarefa: 'identidade-tom' },
          { quero: 'Atualizar informações da empresa', onde: 'Produtos e Sobre a empresa', tarefa: 'dados-empresa' },
          { quero: 'Configurar regras, transferências e CRM', onde: 'Regras e Habilidades', tarefa: 'regras-transferencia' },
          { quero: 'Criar uma base e adicionar conteúdo', onde: 'Base de conhecimento', tarefa: 'criar-base' },
          { quero: 'Vincular a base e corrigir pendências', onde: 'Conhecimento', tarefa: 'vincular-base' },
          { quero: 'Escolher o modelo e simular uma conversa', onde: 'Modelo de IA e Testar', tarefa: 'modelo-teste' },
          { quero: 'Publicar ou recuperar uma versão', onde: 'Publicar e Mais ações', tarefa: 'publicar-versao' },
          { quero: 'Verificar por que as respostas não chegam', onde: 'Webhook e Integração', tarefa: 'integracao' },
        ],
      },
      {
        tipo: 'tabela',
        titulo: 'O que muda quando você edita?',
        colunas: ['Onde você está', 'O que muda'],
        linhas: [
          ['Editor do agente', 'O painel salva suas edições no rascunho do agente. A versão publicada continua em uso até uma nova publicação.'],
          ['Produtos e serviços', 'O texto é compartilhado. Uma edição já afeta as próximas conversas de todos os agentes da empresa.'],
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Uma opção não aparece na sua tela?',
        texto:
          'As etapas variam conforme o perfil do agente. Consulte Guia rápido no editor ou Guias no menu lateral. Se ainda tiver dúvidas sobre seu acesso, fale com o gestor da conta ou com o suporte da Upp.',
      },
    ],
    publico: 'cliente',
  },
  {
    id: 'localizar-agente',
    capitulo: 'Agentes de IA / Agentes',
    titulo: 'Como localizar e editar o agente certo',
    sinonimos: ['encontrar agente', 'buscar agente', 'filtros', 'arquivados', 'duplicar', 'arquivar', 'mensagem de abertura', 'cartão do agente'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'Abra **Agentes** e pesquise pelo nome. Confira o perfil e o objetivo no cartão antes de editar. Dois agentes podem ter nomes parecidos e atender a demandas diferentes.',
      },
      {
        tipo: 'imagem',
        arquivo: 'agentes-busca',
        descricao: 'Barra da lista de agentes: campo "Buscar agentes pelo nome" e os filtros Ativos, Rascunhos, Publicados, Arquivados e Todos.',
        legenda: 'Use a busca junto com os filtros. Para começar de novo, limpe a busca e selecione Todos.',
      },
      {
        tipo: 'texto',
        texto:
          'Para começar do zero, vá até **Escolher no catálogo** e siga a [tarefa 3](criar-agente). Se você já tem um agente, abra o cartão dele para conferir a versão e as alterações pendentes.',
      },
      {
        tipo: 'tabela',
        titulo: 'Como interpretar o cartão',
        colunas: ['Situação', 'O que conferir'],
        linhas: [
          ['Rascunho', 'Ainda não há uma versão publicada. Você pode preparar o atendimento e abrir a prévia.'],
          ['Publicado', 'Confira a versão e a data. Para receber mensagens, o agente também precisa de uma conexão ativa com o Uppchannel. Veja a [tarefa 12](integracao).'],
          ['Publicado com alterações pendentes', 'A versão publicada continua em uso. Confira as edições pendentes com sua equipe antes de publicar uma nova versão.'],
          ['Arquivados', 'Se o agente sumiu da lista, procure neste filtro ou em Todos. Limpe o campo de busca e confirme a empresa.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Como editar a mensagem de abertura',
        passos: [
          'Clique no **nome do agente** e confirme o perfil e a situação no cabeçalho.',
          'Em **Identidade**, edite o campo **Saudação**. Use {{nome}} e {{empresa}} para inserir os nomes cadastrados. Aguarde a indicação **Salvo às**.',
          'Reabra o agente e confira o texto. Use **Testar** para revisar a primeira resposta antes de publicar.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Quando usar Duplicar?',
        texto:
          'Use Duplicar quando precisar preparar outro agente a partir de uma configuração existente. Para corrigir o agente atual, abra o próprio cadastro. Confira nome, regras e bases da cópia antes de usá-la.',
      },
      {
        tipo: 'texto',
        texto: 'O menu de três pontos do cartão reúne Webhook, Duplicar e Arquivar. Dentro do editor, Mais ações reúne as opções disponíveis para aquela versão.',
      },
    ],
    publico: 'cliente',
  },
  {
    id: 'criar-agente',
    capitulo: 'Agentes de IA / Criação',
    titulo: 'Como escolher o perfil e criar um agente',
    sinonimos: ['novo agente', 'catálogo', 'modelo da Upp', 'perfil do agente', 'começar do zero', 'nome do agente'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'O perfil define a função do agente e as perguntas de configuração. Em **Agentes**, clique em **Escolher no catálogo**. Escolha o modelo pelo resultado esperado na conversa.',
      },
      {
        tipo: 'tabela',
        titulo: 'Qual é a função de cada perfil?',
        colunas: ['Perfil', 'Quando escolher'],
        linhas: [
          ['Recepcionista / Triagem', 'Identificar o motivo do contato e encaminhar a pessoa ao setor responsável.'],
          ['SDR', 'Identificar o interesse de quem entrou em contato e encaminhar as oportunidades à equipe de vendas.'],
          ['Vendedor', 'Apresentar produtos e condições comerciais conforme a necessidade do cliente.'],
          ['Customer Success', 'Acompanhar a implantação, orientar o uso de um serviço e identificar dificuldades após a contratação.'],
          ['Suporte', 'Orientar o cliente com os procedimentos da empresa e encaminhar problemas que exigem ajuda técnica.'],
          ['Financeiro', 'Responder a dúvidas sobre cobranças e pagamentos.'],
          ['Gestor de Atendimento', 'Apoiar a equipe na gestão dos atendimentos.'],
          ['Gestor de Relatórios', 'Consultar resultados por período e comparar indicadores.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Como iniciar o rascunho',
        passos: [
          'Marque o perfil e preencha **Nome do agente**. Escolha um nome que o cliente reconheça no WhatsApp. O limite é de 60 caracteres.',
          'Clique em **Criar agente**. Na etapa **Quem é**, confira o nome e o perfil antes de avançar.',
          'Selecione **Próxima etapa** e siga a ordem indicada pelo painel. As alterações são salvas no rascunho. Você pode voltar à lista para continuar depois.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'O seu editor tem menos etapas?',
        texto: 'No perfil Suporte, configure o Objetivo antes de seguir. Siga os nomes que aparecem no seu editor.',
      },
    ],
    etapa: 'quem',
    publico: 'cliente',
    irParaEtapa: 'quem',
  },
  {
    id: 'definir-objetivo',
    capitulo: 'Agentes de IA / Objetivo',
    titulo: 'Como definir o objetivo do atendimento',
    sinonimos: ['perguntas do perfil', 'o que perguntar', 'meta do agente', 'tentativas de solução', 'estou ciente', 'prazo de retorno'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'O objetivo orienta o que o agente precisa descobrir e qual deve ser o próximo passo da conversa. Se o perfil escolhido incluir a etapa **Objetivo**, responda às perguntas marcadas com asterisco.',
      },
      {
        tipo: 'tabela',
        titulo: 'Quais informações o agente precisa coletar?',
        colunas: ['Tipo de atendimento', 'O que vale definir'],
        linhas: [
          ['Triagem', 'Que informação permite identificar a equipe certa para atender o pedido?'],
          ['Vendas', 'O que a equipe precisa saber sobre o interesse do cliente antes de apresentar uma oferta?'],
          ['Suporte', 'Quais dados ajudam a identificar o problema e em que momento um técnico deve assumir?'],
        ],
      },
      { tipo: 'subtitulo', texto: 'Como preencher as opções do seu perfil' },
      {
        tipo: 'texto',
        texto: 'Leia as opções disponíveis e escolha apenas o que ajuda a conduzir o atendimento. Se a pessoa já forneceu uma informação, evite pedir que ela a repita.',
      },
      {
        tipo: 'imagem',
        arquivo: 'objetivo-suporte',
        descricao: 'Etapa Objetivo do perfil Suporte, com as perguntas que o agente faz e o número de tentativas de solução.',
        legenda: 'No perfil Suporte, é possível selecionar até três perguntas e definir de uma a três tentativas de solução.',
      },
      {
        tipo: 'passos',
        passos: [
          'Selecione o objetivo que corresponde à função do agente. Confira os campos obrigatórios e os limites indicados na tela.',
          'Se houver um limite de tentativas, ajuste-o ao procedimento da sua equipe. Para encaminhar a conversa, confira também **Regras** e **Habilidades** na [tarefa 7](regras-transferencia).',
          'Preencha os dados opcionais que sua empresa já confirmou. Clique em **Próxima etapa**.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'O painel pediu confirmação?',
        texto:
          'Leia o aviso. Sem prazo de retorno, o agente não tem como informar quando a equipe responderá. Se a informação não estiver disponível, use Estou ciente e avance sem inventar um prazo.',
      },
    ],
    etapa: 'objetivo',
    publico: 'cliente',
    irParaEtapa: 'objetivo',
  },
  {
    id: 'identidade-tom',
    capitulo: 'Agentes de IA / Identidade e Tom',
    titulo: 'Como ajustar a apresentação e a linguagem',
    sinonimos: ['tom de voz', 'jeito de falar', 'saudação', 'despedida', 'encerramento', 'assinatura', 'estilo das respostas'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'Use **Identidade** para definir como o agente abre e encerra a conversa. Em **Tom**, escolha o estilo das respostas. Confira os dois juntos para manter a mesma linguagem do início ao fim.',
      },
      {
        tipo: 'imagem',
        arquivo: 'identidade-saudacao',
        descricao: 'Campo Saudação da etapa Identidade, com o texto de exemplo e os campos {{nome}} e {{empresa}}.',
        legenda: 'O campo {{nome}} usa o nome cadastrado do agente. O campo {{empresa}} usa o nome da sua empresa.',
      },
      {
        tipo: 'tabela',
        titulo: 'Qual tom combina com o atendimento?',
        colunas: ['Estilo', 'Quando usar'],
        linhas: [
          ['Profissional e Acolhedor', 'Quando a pessoa precisa de uma orientação cuidadosa.'],
          ['Natural e Próximo', 'Para uma conversa simples, com perguntas curtas.'],
          ['Formal e Objetivo', 'Para respostas diretas, sem gírias.'],
          ['Consultivo e Persuasivo', 'Para entender uma necessidade e apresentar benefícios.'],
          ['Técnico e Didático', 'Para explicar procedimentos em etapas.'],
          ['Descontraído e Humanizado', 'Quando a empresa usa linguagem leve e informal.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Como conferir o resultado',
        passos: [
          'Em **Identidade**, escolha se o agente deve assinar a conversa. Revise **Saudação** e **Encerramento**. O contador do exemplo permite até 119 caracteres por campo.',
          'Em **Tom**, escolha um estilo e leia o **Exemplo de resposta**. Um exemplo de resposta no estilo Natural e Próximo é “Oi! Claro que sim. Me conta qual é a sua dúvida que eu te ajudo.”',
          'Volte a **Identidade**. Confira se a abertura ainda apresenta o agente uma única vez e se o encerramento combina com o atendimento.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Confira o texto depois de mudar o tom',
        texto:
          'Ao mudar o estilo, o painel pode atualizar a saudação e o encerramento padrão. Se você quer manter uma frase específica, confira se ela continua no texto antes de publicar.',
      },
    ],
    etapa: 'identidade',
    etapasRelacionadas: ['tom'],
    publico: 'cliente',
    irParaEtapa: 'identidade',
  },
  {
    id: 'dados-empresa',
    capitulo: 'Agentes de IA / Dados da empresa',
    titulo: 'Como atualizar produtos, contatos e horários',
    sinonimos: ['sobre a empresa', 'produtos e serviços', 'horário de funcionamento', 'telefone', 'endereço', 'CNPJ', 'redes sociais'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'Cadastre em **Sobre a empresa** os dados que todos os agentes devem conhecer. Para uma orientação específica de um setor, use uma base de conhecimento vinculada aos agentes desse setor.',
      },
      {
        tipo: 'imagem',
        arquivo: 'produtos-servicos',
        descricao: 'Etapa Produtos e serviços, com o aviso de que o texto vale para todos os agentes da empresa.',
        legenda: 'A tela Produtos informa que o conteúdo é compartilhado e salvo automaticamente.',
      },
      {
        tipo: 'tabela',
        titulo: 'Onde registrar cada informação',
        colunas: ['Informação', 'Local e finalidade'],
        linhas: [
          ['Produtos e serviços', 'Em Produtos, descreva o que a empresa oferece. O campo comporta até 5.000 caracteres.'],
          ['Dados cadastrais', 'Em Sobre a empresa, confira razão social, nome fantasia, CNPJ, setor, diferenciais e público-alvo.'],
          ['Canais de contato', 'Registre telefone, WhatsApp, e-mail, site, endereço e redes sociais para orientar quem pede outra forma de contato.'],
          ['Horário de funcionamento', 'Use Informar horário para indicar quando a empresa abre. Fora desse período, o agente continua atendendo.'],
          ['Procedimento específico', 'Na base de conhecimento, registre o procedimento e vincule a revisão ao agente que deve consultá-la.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Exemplo de alteração de horário',
        passos: [
          'Abra **Sobre a empresa**. Se sua equipe atende das 8h às 12h e das 13h às 17h, confira os dois períodos e os dias de atendimento.',
          'Em **Horário de funcionamento**, use **Informar horário**. Revise os demais campos antes de selecionar **Salvar alterações**.',
          'Confira a versão vigente e as mudanças pendentes. Use **Publicar** nessa tela quando os novos dados da empresa estiverem aprovados.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Quando a alteração entra em vigor?',
        texto:
          'Mesmo dentro de um agente em rascunho, editar Produtos e serviços afeta todos os agentes da empresa nas próximas conversas. Digite apenas informações que já podem ser usadas no atendimento.',
      },
    ],
    etapa: 'empresa',
    publico: 'cliente',
    irParaEtapa: 'empresa',
  },
  {
    id: 'regras-transferencia',
    capitulo: 'Agentes de IA / Regras e Habilidades',
    titulo: 'Como orientar uma transferência para a equipe',
    sinonimos: ['transferir para equipe', 'atendimento humano', 'passar para atendente', 'encaminhar', 'CRM', 'regras', 'habilidades'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'A habilidade libera uma ação. A regra explica em que situação o agente deve usá-la. Para encaminhar um atendimento, confira a permissão da empresa, o destino e a instrução do agente.',
      },
      {
        tipo: 'imagem',
        arquivo: 'regras-transferir',
        descricao: 'Etapa Regras com o aviso "Diga aqui quando transferir" e o campo Outras regras ou restrições.',
        legenda: 'O aviso indica que a transferência está habilitada, mas ainda falta dizer quando ela deve ocorrer.',
      },
      {
        tipo: 'passos',
        titulo: 'Como configurar o encaminhamento',
        passos: [
          'No menu lateral, abra **Habilidades**. Confira se a empresa permite **Transferir para equipe**.',
          'No editor do agente, abra **Habilidades**. Confira se a ação está ligada e quais equipes podem receber a conversa. Para uma pessoa específica, confira **Transferir para atendente**.',
          'Em **Regras**, revise as regras de conduta. Em **Outras regras ou restrições**, clique em **Adicionar regra** e descreva a situação e o destino. As regras fixas da Upp continuam valendo.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Como escrever a regra de transferência',
        texto:
          'Indique quando transferir, o que dizer ao cliente e qual equipe deve receber a conversa. Confira se o nome da equipe corresponde ao cadastro no Uppchannel.',
      },
      {
        tipo: 'tabela',
        titulo: 'Outras ações que exigem atenção',
        colunas: ['Ação', 'O que conferir'],
        linhas: [
          ['Atualizar contato', 'Limite os campos que o agente pode gravar, como e-mail e etiquetas.'],
          ['Trabalhar no CRM', 'Para mover, anotar ou marcar como ganho ou perdido, o agente precisa ter criado o card nessa conversa. Confira painel e etapas.'],
          ['Concluir atendimento', 'Defina quando o assunto está resolvido e qual despedida será usada.'],
        ],
      },
    ],
    etapa: 'regras',
    etapasRelacionadas: ['habilidades'],
    publico: 'cliente',
    irParaEtapa: 'regras',
  },
  {
    id: 'criar-base',
    capitulo: 'Agentes de IA / Base de conhecimento',
    titulo: 'Como criar uma base e inserir conteúdo',
    sinonimos: ['nova base', 'enviar documento', 'subir arquivo', 'PDF', 'adicionar link', 'pergunta e resposta', 'FAQ'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'A base reúne fontes que o agente consulta para responder. Em **Base de conhecimento**, pesquise pelo nome antes de criar outra. Se já houver uma base sobre o mesmo assunto, confira quais agentes a utilizam antes de editar.',
      },
      {
        tipo: 'imagem',
        arquivo: 'base-tipo-conteudo',
        descricao: 'Janela Nova base com a escolha do tipo de conteúdo; a opção Mista está marcada.',
        legenda: 'Use Mista quando precisar combinar arquivos, páginas públicas e respostas curtas.',
      },
      {
        tipo: 'passos',
        titulo: 'Como incluir a primeira informação',
        passos: [
          'Clique em **Nova base**, informe um nome que identifique o assunto, escolha o tipo de conteúdo e clique em **Criar base**.',
          'Abra a base e escolha o formato abaixo. Confira a coluna **Status** depois de adicionar o conteúdo.',
          'Espere o processamento terminar. Uma base vazia ou com item em erro pode ficar indisponível para vínculo. Veja como conferir na [tarefa 9](vincular-base).',
        ],
      },
      {
        tipo: 'tabela',
        colunas: ['Opção', 'Como preencher'],
        linhas: [
          ['Enviar documento', 'Selecione um PDF, Word, PowerPoint, planilha, texto, PNG ou JPG de até 20 MB por arquivo. Confira o nome antes de clicar em Enviar.'],
          ['Adicionar link', 'Informe uma página pública que abra sem login. O título é opcional. Páginas restritas à rede interna não funcionam.'],
          ['Adicionar pergunta e resposta', 'Escreva a pergunta em até 500 caracteres e a resposta em até 5.000, como o cliente deve recebê-la. Clique em Adicionar.'],
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Antes de enviar uma imagem ou um PDF escaneado',
        texto: 'A leitura de imagens e documentos digitalizados usa a chave da OpenAI da sua empresa. Remova dados pessoais sensíveis e confira se o arquivo está atualizado.',
      },
    ],
    // A base se cria na tela Base de conhecimento (fora do editor); no editor, a tarefa aparece no Guia rapido da etapa Conhecimento.
    etapasRelacionadas: ['conhecimento'],
    publico: 'cliente',
    irParaEtapa: 'conhecimento',
  },
  {
    id: 'vincular-base',
    capitulo: 'Agentes de IA / Conhecimento',
    titulo: 'Como vincular a base e resolver pendências',
    sinonimos: ['bases do agente', 'cartões obrigatórios', 'revisão da base', 'informação antiga', 'botão adicionar desativado', 'processando'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'Criar a base deixa o conteúdo disponível para a empresa. Em **Conhecimento**, escolha quais fontes o agente pode consultar e confira os assuntos obrigatórios do perfil.',
      },
      {
        tipo: 'imagem',
        arquivo: 'conhecimento-pendencias',
        descricao: 'Etapa Conhecimento com o aviso "Faltam 3 itens" e o cartão "O que o agente precisa saber".',
        legenda: 'O painel indica o que falta para publicar. Os cartões obrigatórios variam conforme o perfil do agente.',
      },
      {
        tipo: 'passos',
        titulo: 'Como liberar os itens obrigatórios',
        passos: [
          'Em **Adicionar uma base**, localize a fonte correta e clique em **Adicionar**. Confira se ela aparece em **Bases do agente**.',
          'Se houver cartões obrigatórios, abra **Como preencher** em cada um. Use **Adicionar resposta** para registrar a pergunta e a orientação correspondente.',
          'Confira as pendências. Abra **Testar** e faça uma pergunta sobre o conteúdo da base. Compare a resposta com a informação cadastrada.',
        ],
      },
      {
        tipo: 'tabela',
        colunas: ['Tipo de conteúdo', 'O que incluir na base'],
        linhas: [
          ['Produtos e serviços', 'Descreva o que sua empresa oferece e as condições de cada serviço.'],
          ['Procedimentos', 'Registre os passos na ordem correta e indique quando a equipe precisa assumir o atendimento.'],
          ['Perguntas frequentes', 'Use a linguagem dos seus clientes e inclua respostas curtas com informações atualizadas.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'O botão Adicionar está desativado?',
        passos: [
          'Se a base estiver vazia, inclua pelo menos um item. Se o status for **Processando**, aguarde a conclusão.',
          'Se aparecer um erro, clique em **Abrir base** e leia o aviso na coluna **Status**. Se precisar de ajuda, informe ao suporte da Upp o nome da base e o horário do erro.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'O agente ainda usa informações antigas?',
        texto: 'Cada mudança cria uma revisão da base. Em Conhecimento, escolha **Usar a revisão mais recente**, confira as respostas e publique o agente novamente.',
      },
    ],
    etapa: 'conhecimento',
    publico: 'cliente',
    irParaEtapa: 'conhecimento',
  },
  {
    id: 'modelo-teste',
    capitulo: 'Agentes de IA / Modelo e teste',
    titulo: 'Como escolher o modelo e conferir o rascunho',
    sinonimos: ['modelo de IA', 'faixa', 'custo', 'testar', 'simular conversa', 'prévia', 'mensagem de erro'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'Em **Modelo de IA**, escolha a faixa que combina com a complexidade e o volume de conversas da sua empresa. Confira o custo indicado no painel.',
      },
      {
        tipo: 'imagem',
        arquivo: 'modelo-faixas',
        descricao: 'Etapa Modelo de IA com as faixas Econômica, Equilibrada e Avançada; a Avançada está marcada.',
        legenda: 'O painel recomenda Equilibrada. Neste exemplo, a faixa escolhida é Avançada.',
      },
      {
        tipo: 'texto',
        texto:
          'Em **Mensagem quando há um problema**, informe um próximo passo em até 300 caracteres. Se o campo ficar vazio, o agente usará a mensagem padrão do modelo.',
      },
      { tipo: 'subtitulo', texto: 'Como simular uma conversa' },
      {
        tipo: 'imagem',
        arquivo: 'testar-simular',
        descricao: 'Janela Testar o agente, com o botão Simular situação.',
        legenda: 'O teste usa o rascunho e não envia mensagens aos seus clientes.',
      },
      {
        tipo: 'passos',
        passos: [
          'Abra **Testar** e use **Simular situação** para definir um nome e um telefone fictícios.',
          'Envie uma pergunta por vez. Compare a resposta com as orientações da sua empresa. Use **Reiniciar conversa** para começar outro cenário.',
        ],
      },
      {
        tipo: 'tabela',
        titulo: 'Como avaliar as respostas',
        colunas: ['O que testar', 'O que conferir'],
        linhas: [
          ['Início da conversa', 'O agente se apresenta uma vez e mantém o tom escolhido.'],
          ['Dúvida frequente', 'A resposta corresponde à base de conhecimento atual.'],
          ['Pedido de atendimento humano', 'O agente segue a regra de transferência configurada pela empresa.'],
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'O que a prévia confirma?',
        texto: 'As ações são simuladas. Você pode conferir como o agente reage a um pedido de transferência sem enviar a conversa para a fila da sua equipe.',
      },
    ],
    etapa: 'respostas',
    publico: 'cliente',
    irParaEtapa: 'respostas',
  },
  {
    id: 'publicar-versao',
    capitulo: 'Agentes de IA / Publicação',
    titulo: 'Como publicar e recuperar uma versão',
    sinonimos: ['publicar', 'histórico de versões', 'restaurar', 'voltar versão', 'versão anterior', 'desfazer'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'O salvamento automático guarda a edição. A publicação cria uma versão para o atendimento. Antes de publicar, confira se outras pessoas já tinham deixado mudanças no mesmo rascunho.',
      },
      {
        tipo: 'imagem',
        arquivo: 'editor-acoes',
        descricao: 'Barra do editor com os botões Guia rápido, Testar, Mais ações e Publicar.',
        legenda: 'Use Testar para conferir as respostas e Mais ações para consultar o histórico.',
      },
      {
        tipo: 'imagem',
        arquivo: 'editor-pendencia-publicar',
        descricao: 'Aviso de pendência com o botão "Ir para Conhecimento" e o botão Publicar desativado.',
        legenda: 'Se Publicar estiver desativado, clique na etapa indicada. Neste exemplo, falta revisar Conhecimento.',
      },
      {
        tipo: 'passos',
        titulo: 'O que conferir antes de publicar',
        passos: [
          'Confirme a empresa, o nome do agente e a versão vigente. Confira todas as alterações que sua equipe salvou no editor.',
          'Resolva as pendências indicadas. Confira também a revisão da base, as regras de transferência, a faixa de IA e a mensagem para falhas.',
          'Valide o rascunho em **Testar**. Quando estiver tudo certo e o botão estiver disponível, selecione **Publicar**.',
          'Volte à lista e confira o número e a data da versão publicada. Se o agente ainda não receber mensagens, verifique a integração na [tarefa 12](integracao).',
        ],
      },
      {
        tipo: 'tabela',
        titulo: 'Como recuperar uma configuração anterior',
        colunas: ['Ação', 'Resultado'],
        linhas: [
          ['Mais ações › Histórico de versões', 'Localize a versão pela data e identifique qual está vigente.'],
          ['Ver', 'Confira a versão antes de substituir o conteúdo do rascunho.'],
          ['Restaurar para o rascunho', 'Copia a versão escolhida para edição. A versão em atendimento continua a mesma até outra publicação.'],
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Exemplo de correção',
        texto:
          'Uma saudação antiga precisa voltar, mas as novas regras devem permanecer. Consulte a versão anterior e ajuste apenas a saudação no editor. Restaurar a versão inteira pode substituir outras alterações do rascunho.',
      },
      {
        tipo: 'texto',
        texto: 'Se uma habilidade for desligada na empresa, os agentes já publicados continuam como estavam. O painel impede testar e publicar um agente que ainda dependa dela.',
      },
    ],
    publico: 'cliente',
  },
  {
    id: 'integracao',
    capitulo: 'Agentes de IA / Integração',
    titulo: 'Por que o agente não responde no Uppchannel?',
    sinonimos: ['webhook', 'token', 'integração', 'não recebe mensagens', 'resposta não chega', 'suporte da Upp', 'conexão'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'O **webhook** é o endereço que o Uppchannel usa para entregar mensagens ao agente. O **token** permite que a empresa envie as respostas de volta. Confira o sentido da falha antes de alterar a integração.',
      },
      {
        tipo: 'imagem',
        arquivo: 'integracao-webhook',
        descricao: 'Aviso da janela Webhook do agente, quando o endereço ainda não foi gerado.',
        legenda: 'O gestor da sua empresa ou a Upp pode gerar o endereço do agente.',
      },
      {
        tipo: 'tabela',
        titulo: 'Como identificar onde está a falha',
        colunas: ['Sintoma', 'O que verificar'],
        linhas: [
          [
            'O agente não recebe mensagens',
            'Confira se há uma versão publicada. Em Agentes, abra os três pontos do cartão e escolha Webhook. Se o endereço ainda não existir, peça ao gestor da conta ou à Upp que confira a configuração.',
          ],
          ['A resposta não chega ao cliente', 'Em Integração, confira a situação do token. Token guardado confirma o armazenamento. A validade só é verificada quando o agente tenta responder.'],
          ['A resposta usa informação antiga', 'Confira a versão publicada e a revisão vinculada em Conhecimento. Uma revisão nova da base não atualiza sozinha a versão em uso.'],
          ['A transferência não acontece', 'Confira a habilidade na empresa e no agente, a equipe permitida e a instrução em Regras.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Como pedir ajuda ao suporte da Upp',
        passos: [
          'Informe o nome da sua empresa, o agente, a versão e o horário. Diga se o problema ocorreu no teste ou no atendimento real.',
          'Inclua o aviso exibido e o resultado esperado. Oculte dados de contatos, tokens e endereços de webhook nas capturas.',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Proteja a conexão da sua empresa',
        texto: 'O token permite o envio de respostas pelo Uppchannel. Se precisar trocá-lo, procure o gestor da sua conta. Não envie o token ao suporte nem o remova para testar a conexão.',
      },
    ],
    publico: 'cliente',
  },
];

/**
 * As tarefas da Upp sao gerais (sem etapa do editor) e tem um bloco so, de passos. A pagina as mostra nesta ordem (UPP-01 a UPP-10 e
 * UPP-15).
 */
const daUpp = ({ passos, ...t }: Pick<Tarefa, 'id' | 'titulo' | 'sinonimos'> & { passos: string[] }): Tarefa => ({ ...t, blocos: [{ tipo: 'passos', passos }], publico: 'upp' });

export const TAREFAS_UPP: readonly Tarefa[] = [
  // UPP-01: estrutura e funcionamento da UppIA
  daUpp({
    id: 'upp-caminho-da-mensagem',
    titulo: 'Qual é o caminho de uma mensagem até a resposta do agente?',
    sinonimos: ['como funciona', 'arquitetura', 'motor', 'fluxo', 'UppIA'],
    passos: [
      'O contato escreve, e o Uppchannel entrega a mensagem no endereço do agente. Esse endereço aparece em "Empresas", na aba "Agentes e webhooks" da empresa.',
      'O painel espera alguns segundos, para juntar mensagens seguidas do mesmo contato.',
      'O motor escreve a resposta com a versão publicada do agente e as bases ligadas a ela. O rascunho não vale para clientes.',
      'O painel envia a resposta pelo Uppchannel com o token da empresa. Sem o token, a resposta não chega ao contato.',
    ],
  }),
  // UPP-02: perfis de acesso e permissões
  daUpp({
    id: 'upp-quem-pode-o-que',
    titulo: 'Quem pode fazer o quê no painel?',
    sinonimos: ['MASTER', 'gestor', 'papel', 'acesso', 'permissão'],
    passos: [
      'Administrador da Upp (MASTER): vê e altera tudo na Área da Upp. Veja quem é em "Administradores".',
      'Pessoa da Upp que ainda não é administradora: entra, mas só vê a tela "Sem acesso administrativo".',
      'Pessoas da empresa cliente: entram como gestoras e criam, testam e publicam os agentes da própria empresa. Hoje não há outro papel para elas.',
      'Para limitar o que o cliente vê ou edita em um agente, abra "Perfis", escolha o perfil e use a aba "Permissões".',
    ],
  }),
  daUpp({
    id: 'upp-dar-acesso-de-administrador',
    titulo: 'Como dar acesso de administrador a uma pessoa da Upp?',
    sinonimos: ['MASTER', 'conceder', 'liberar colega', 'revogar', 'novo administrador'],
    passos: [
      'Peça à pessoa o identificador que aparece para ela na tela "Sem acesso administrativo".',
      'Abra "Administradores" e clique em "Conceder acesso".',
      'Preencha "Identificador da pessoa", "Nome da pessoa" e "Motivo da concessão".',
      'Clique em "Conceder acesso" para confirmar.',
      'Confira se a pessoa aparece na lista. Para tirar o acesso depois, use "Revogar" na linha dela.',
    ],
  }),
  // UPP-03: implantação de uma nova empresa
  daUpp({
    id: 'upp-cadastrar-empresa',
    titulo: 'Como cadastrar uma empresa nova e liberar o acesso?',
    sinonimos: ['implantação', 'cliente novo', 'onboarding', 'conta', 'habilitar'],
    passos: [
      'Abra "Empresas" e clique em "Nova empresa".',
      'Cole o "Identificador da conta no Uppchannel" e escreva o "Nome da empresa". O identificador não muda depois.',
      'Clique em "Criar empresa". Ela nasce com o acesso desligado.',
      'Quando estiver tudo pronto, abra a aba "Acesso" da empresa e ligue "Acesso liberado".',
      'Confira o selo "Acesso liberado" no topo da página da empresa.',
    ],
  }),
  daUpp({
    id: 'upp-publicar-dados-da-empresa',
    titulo: 'Como fazer a primeira publicação dos dados da empresa?',
    sinonimos: ['CNPJ', 'razão social', 'horário', 'canais de contato', 'cadastro'],
    passos: [
      'Em "Empresas", abra a empresa e vá para a aba "Dados da empresa".',
      'Preencha pelo menos "Razão social", "Nome fantasia" e "CNPJ".',
      'Clique em "Salvar alterações". Isso guarda só o rascunho.',
      'Clique em "Publicar", escreva a "Nota da publicação" e confirme.',
      'Confira se a "Versão 1" aparece em "Histórico de versões" com o selo "Vigente". A partir daí, a empresa aparece nas listas pelo nome fantasia.',
    ],
  }),
  // UPP-04: configuração dos modelos de agentes
  daUpp({
    id: 'upp-criar-modelo',
    titulo: 'Como criar um modelo de agente?',
    sinonimos: ['perfil', 'template', 'copiar perfil', 'função', 'método'],
    passos: [
      'Abra "Perfis" e clique em "Novo perfil".',
      'Em "Copiar de", escolha o perfil mais parecido com o que você quer.',
      'Na aba "Geral", preencha o "Nome do perfil" e revise a "Função".',
      'Na aba "Permissões", escolha o que o cliente não vê, só lê ou edita.',
      'Clique em "Criar perfil". Ele nasce como rascunho e ainda não aparece para nenhum cliente.',
    ],
  }),
  daUpp({
    id: 'upp-objetivos-e-obrigatorios',
    titulo: 'Como definir os objetivos, as perguntas e o que é obrigatório em um modelo?',
    sinonimos: ['campo obrigatório', 'questionário', 'catálogo', 'pendência', 'opções'],
    passos: [
      'Em "Perfis", abra o perfil e vá para a aba "Catálogo".',
      'Em "Campos obrigatórios", marque o que o cliente precisa preencher para publicar.',
      'Em "Objetivos que o cliente pode escolher", clique em "Adicionar objetivo" e dê um título.',
      'Dentro do objetivo, clique em "Adicionar pergunta" e escolha o "Tipo de resposta".',
      'Marque "Obrigatória" se o agente não puder ser publicado sem a resposta.',
      'Clique em "Salvar perfil".',
    ],
  }),
  daUpp({
    id: 'upp-publicar-modelo',
    titulo: 'Como publicar um modelo no catálogo e liberar para uma empresa?',
    sinonimos: ['não aparece para o cliente', 'disponível', 'liberar perfil', 'escolher no catálogo'],
    passos: [
      'Em "Perfis", abra o perfil e vá para a aba "Catálogo".',
      'Ligue "Publicado no catálogo" e clique em "Salvar perfil".',
      'Vá para a aba "Empresas" do perfil.',
      'Marque as empresas que podem usar o modelo, ou ligue "Disponível para todas as empresas".',
      'Clique em "Salvar disponibilidade". Este botão é separado do "Salvar perfil".',
    ],
  }),
  // UPP-05: provedores e modelos de IA
  daUpp({
    id: 'upp-cadastrar-provedor',
    titulo: 'Como cadastrar um provedor de IA e os modelos?',
    sinonimos: ['OpenAI', 'ChatGPT', 'chave de API', 'faixa', 'credencial'],
    passos: [
      'Abra o menu da conta, no fim da barra lateral, e escolha "Provedores de IA (catálogo global)".',
      'Clique em "Novo provedor".',
      'Cole a chave em "Chave da API" e escreva o "Nome". Nunca envie a chave por mensagem nem em captura de tela.',
      'Em "Modelos disponíveis", marque os modelos que os agentes podem usar.',
      'Em "Faixas do Modelo de IA", ligue "Escolha por faixas" e diga o modelo de cada faixa.',
      'Clique em "Salvar". Na lista, a chave aparece só pelos 4 últimos caracteres.',
    ],
  }),
  daUpp({
    id: 'upp-testar-chave',
    titulo: 'Como saber se a chave do provedor está funcionando?',
    sinonimos: ['testar chave', 'chave inválida', 'agente não responde', 'trocar chave', 'erro 429'],
    passos: [
      'Entre no painel pela conta de uma empresa de teste no Uppchannel. A tela de provedores não testa a chave.',
      'Abra um agente que use o provedor e clique em "Testar".',
      'Envie uma mensagem. Se o agente responder, a chave funciona. Esta conversa gasta créditos do provedor.',
      'Se aparecer "O agente não conseguiu responder", volte a "Provedores de IA (catálogo global)" e edite o provedor.',
      'Preencha "Trocar chave da API", clique em "Salvar" e teste de novo.',
    ],
  }),
  // UPP-06: integração com o Uppchannel
  daUpp({
    id: 'upp-token-da-empresa',
    titulo: 'Como guardar o token do Uppchannel de uma empresa e conferir a conexão?',
    sinonimos: ['integração', 'sem token', 'resposta não chega', 'conectar', 'credencial'],
    passos: [
      'Entre no painel pela conta da empresa no Uppchannel. A Área da Upp mostra a situação do token, mas não o cadastra.',
      'Abra "Integração" e cole o token em "Token do Uppchannel".',
      'Clique em "Guardar token". Depois disso, só os 4 últimos caracteres aparecem.',
      'Na Área da Upp, em "Empresas", confira o selo "Uppchannel configurado" na coluna "Integração".',
      'Envie uma mensagem real para um agente publicado. O painel só descobre se o token vale quando o agente responde.',
    ],
  }),
  // UPP-07: webhooks
  daUpp({
    id: 'upp-gerar-webhook',
    titulo: 'Como gerar o webhook de um agente?',
    sinonimos: ['endereço', 'URL', 'receber conversas', 'ligar o canal', 'link do agente'],
    passos: [
      'Em "Empresas", abra a empresa e vá para a aba "Agentes e webhooks".',
      'Na linha do agente, clique em "Gerar webhook" e confirme.',
      'Copie o "Endereço do webhook" e cadastre no canal, no Uppchannel. Quem tem esse endereço consegue enviar conversas ao agente.',
      'Confira o selo "Configurado" na linha do agente.',
    ],
  }),
  daUpp({
    id: 'upp-trocar-ou-revogar-webhook',
    titulo: 'Como trocar ou revogar o webhook de um agente?',
    sinonimos: ['endereço vazou', 'desligar agente', 'parar de receber', 'novo endereço', 'cancelar webhook'],
    passos: [
      'Em "Empresas", abra a empresa e vá para a aba "Agentes e webhooks".',
      'Na linha do agente, abra o menu "..." do webhook.',
      'Para mudar o endereço, escolha "Trocar caminho". O endereço antigo para na hora.',
      'Para o agente deixar de receber conversas, escolha "Revogar webhook".',
      'Se houver mensagens esperando resposta, decida se quer cancelá-las e confirme.',
      'Se trocou, cadastre o endereço novo no canal logo em seguida.',
    ],
  }),
  // UPP-08: habilidades e ferramentas
  daUpp({
    id: 'upp-liberar-habilidade',
    titulo: 'Como liberar uma habilidade para as empresas?',
    sinonimos: ['ferramenta', 'transferir', 'CRM', 'bloquear habilidade', 'ação'],
    passos: [
      'Abra o menu da conta, no fim da barra lateral, e escolha "Habilidades (catálogo global)".',
      'Na coluna "Liberada para as empresas", ligue a habilidade. Só dá para ligar as que estão implementadas.',
      'Em "Perfis", abra o modelo de agente e vá para a aba "Habilidades".',
      'Escolha "Edição" para o cliente poder ligar e desligar a habilidade no agente dele.',
      'Clique em "Salvar perfil".',
    ],
  }),
  daUpp({
    id: 'upp-ligar-e-simular-habilidade',
    titulo: 'Como ligar a transferência em um agente, conferir o destino e simular?',
    sinonimos: ['equipe', 'atendente', 'passar para humano', 'encaminhar', 'testar ação'],
    passos: [
      'Entre no painel pela conta da empresa no Uppchannel e abra o agente na etapa "Habilidades".',
      'Ligue "Transferir para equipe".',
      'Para limitar os destinos, abra "Limitar o que o agente pode usar (opcional)" e adicione as equipes.',
      'Na etapa "Regras", escreva quando e para quem transferir. Sem isso, o agente não transfere.',
      'Clique em "Testar" e peça para falar com a equipe. No teste, a transferência é só simulada.',
    ],
  }),
  // UPP-09: bases de conhecimento
  daUpp({
    id: 'upp-conferir-processamento',
    titulo: 'Como conferir se o conteúdo de uma base foi processado?',
    sinonimos: ['documento com erro', 'processando', 'PDF', 'item', 'revisão'],
    passos: [
      'Entre no painel pela conta da empresa no Uppchannel e abra "Base de conhecimento".',
      'Abra a base e veja a coluna "Status" de cada item: "Processando", "Pronto" ou "Com erro".',
      'Em um item "Com erro", leia o motivo e use "Tentar de novo".',
      'Veja a aba "Histórico de revisões": cada mudança no conteúdo cria uma revisão nova.',
      'Na aba "Testar base", faça uma pergunta e confira os trechos encontrados.',
    ],
  }),
  daUpp({
    id: 'upp-revisao-usada-pelo-agente',
    titulo: 'Como saber qual revisão da base cada agente usa?',
    sinonimos: ['resposta desatualizada', 'base antiga', 'atualizar base', 'versão da base', 'conteúdo velho'],
    passos: [
      'Entre no painel pela conta da empresa no Uppchannel e abra o agente na etapa "Conhecimento".',
      'Em "Bases do agente", leia o número em "Usando a revisão".',
      'Se aparecer "Revisão nova disponível", clique em "Usar a revisão mais recente".',
      'Clique em "Testar" e faça uma pergunta sobre o que mudou.',
      'Publique o agente. Até publicar, os clientes continuam recebendo respostas da revisão antiga.',
    ],
  }),
  // UPP-10: validação do motor (fora do painel: terminal, num ambiente próprio)
  daUpp({
    id: 'upp-rodar-regua',
    titulo: 'Como rodar a régua do motor em modo demonstração?',
    sinonimos: ['validar motor', 'bateria de testes', 'qualidade', 'regressão', 'relatório'],
    passos: [
      'Peça a quem cuida do código uma cópia do projeto com o ambiente da régua. O passo a passo está em "regua/README.md". Nunca use o servidor.',
      'Nessa cópia, deixe a API e o motor ligados em modo demonstração, que não gasta créditos.',
      'No terminal, rode: npm run regua -- --rodada ensaio-demo --grade ensaio --repeticoes 1 --paralelo 1 --max-execucoes 50 --modo demonstracao',
      'Abra o arquivo "relatorio.md" na pasta "var/regua/ensaio-demo".',
      'Confira se há zero falhas de infraestrutura. Em demonstração as respostas são simuladas: o acerto não mede qualidade.',
    ],
  }),
  // UPP-15: checklist de entrada em produção
  daUpp({
    id: 'upp-checklist-producao',
    titulo: 'O que conferir antes de colocar uma empresa em produção?',
    sinonimos: ['checklist', 'go live', 'entrar no ar', 'antes de liberar', 'homologação'],
    passos: [
      'Em "Empresas", abra a empresa e confira os selos "Acesso liberado" e "Token Uppchannel configurado".',
      'Na aba "Dados da empresa", confira se há uma versão "Vigente" e nenhuma alteração por publicar.',
      'Na aba "Agentes e webhooks", confira se o agente está publicado e com o webhook "Configurado".',
      'Entre pela conta da empresa e teste no agente as perguntas mais comuns, uma pergunta sem resposta na base e um pedido de transferência.',
      'Com o endereço cadastrado no canal, envie uma mensagem real de um número da Upp e espere a resposta.',
      'Peça à empresa para confirmar os destinos de transferência e o horário da equipe.',
    ],
  }),
];
