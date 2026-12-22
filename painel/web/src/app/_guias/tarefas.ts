// Conteudo do guia do cliente, por tarefa (DEV-368).
//
// CLIENTE: "Guia funcional · Personalizador de Agentes" do Mateus (21/12/2026), copia do documento em
// docs/referencia/guia-funcional-cliente-2026-12-21.pdf. Fiel ao documento (decisao do Ruda, 21/12), menos o item 5: cada pagina e uma tarefa, na mesma
// ordem, com o mesmo texto, as mesmas capturas, tabelas e quadros. O negrito (`**`) segue o do documento. Adaptacoes para a tela:
//   1. "pagina N" vira link para a tarefa ("tarefa N"); a coluna "Pagina" do sumario vira o link da linha.
//   2. Sumario: "Clique em uma linha para abrir a pagina. Para voltar, use o link no rodape." vira o texto de `sumario.texto` abaixo
//      (cada tarefa termina com "Voltar ao sumario").
//   3. Tarefa 3, quadro "O seu editor tem menos etapas?": saiu "Em Atendimento geral, a proxima etapa pode ser Identidade." O modelo
//      Atendimento geral esta em RASCUNHO desde a migracao 0008 (esteira por agente) e nao aparece para o cliente.
//   4. Capa: o subtitulo virou a descricao da pagina Guias (textos.ts). Data, publico e rodape ("Abrir Uppchannel") ficaram de fora.
//   5. Trechos que nao batiam com a tela, corrigidos em 22/12 (o Joao liberou em 21/12 e aprovou os textos em 21/12): lista em docs/mapeamentos/formato-guia.md.
//   6. Pedido do Joao de 22/12 (E8.1): tarefa propria "Como definir o horario da equipe" (nao existe no documento); saiu a instrucao de abrir
//      "Habilidades" no menu lateral; textos do cartao, do historico e do Uppchannel ajustados as telas novas. "Webhook" e "token" so entre
//      parenteses, porque a pessoa pode ve-los no Uppchannel; seguem nos sinonimos, para a busca achar. Aprovado pelo Joao em 22/12: textos-para-aprovar.md, secao 34.
// Texto de tela citado (botoes, campos, etapas) conferido com o painel em 22/12.
//
// O guia da equipe Upp nao fica no painel: o que esta aqui vai para o navegador de qualquer pessoa. O texto dele mora na API
// (painel/api/src/modulos/guias) e so sai para uma conta da Upp. Nao o traga para ca (conferido por e2e/guia-separado.spec.ts).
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
          { quero: 'Ajustar a saudação e o tom das respostas', onde: 'Tom e identidade', tarefa: 'identidade-tom' },
          { quero: 'Atualizar informações da empresa', onde: 'Produtos e Sobre a empresa', tarefa: 'dados-empresa' },
          { quero: 'Configurar regras, transferências e CRM', onde: 'Regras e Habilidades', tarefa: 'regras-transferencia' },
          { quero: 'Definir o horário da equipe', onde: 'Horário da equipe', tarefa: 'horario-equipe' },
          { quero: 'Criar uma base e adicionar conteúdo', onde: 'Base de conhecimento', tarefa: 'criar-base' },
          { quero: 'Vincular a base e corrigir pendências', onde: 'Conhecimento', tarefa: 'vincular-base' },
          { quero: 'Escolher o modelo e simular uma conversa', onde: 'Modelo de IA e Testar', tarefa: 'modelo-teste' },
          { quero: 'Publicar ou recuperar uma versão', onde: 'Publicar e Mais ações', tarefa: 'publicar-versao' },
          { quero: 'Verificar por que as respostas não chegam', onde: 'Agentes e Integração', tarefa: 'integracao' },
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
          'Abra **Agentes** e pesquise pelo nome. Confira o nome e o modelo no cartão antes de editar. Dois agentes podem ter nomes parecidos e atender a demandas diferentes.',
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
          'Para começar do zero, vá até **Escolher no catálogo** e siga a [tarefa 3](criar-agente). Se você já tem um agente, clique no nome dele para abrir o editor. O cartão mostra só o que pede ação, como alterações não publicadas.',
      },
      {
        tipo: 'tabela',
        titulo: 'Como interpretar o cartão',
        colunas: ['Situação', 'O que conferir'],
        linhas: [
          ['Rascunho', 'Ainda não há uma versão publicada. Você pode preparar o atendimento e abrir a prévia.'],
          ['Publicado', 'O agente tem uma versão em uso. O número e a data ficam em Histórico de versões, no menu de três pontos.'],
          ['Falta ligar ao Uppchannel', 'O agente ainda não recebe mensagens. Veja como ligar na [tarefa 13](integracao).'],
          ['Falta a chave de acesso do Uppchannel', 'As respostas do agente não chegam ao cliente. O gestor da conta guarda a chave em Integração.'],
          ['Publicado com alterações pendentes', 'A versão publicada continua em uso. Confira as edições pendentes com sua equipe antes de publicar uma nova versão.'],
          ['Arquivados', 'Se o agente sumiu da lista, procure neste filtro ou em Todos. Limpe o campo de busca e confirme a empresa.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Como editar a mensagem de abertura',
        passos: [
          'Clique no **nome do agente** e confirme o perfil e a situação no cabeçalho.',
          'Em **Tom e identidade**, edite o campo **Saudação**. Use {{nome}} e {{empresa}} para inserir os nomes cadastrados. Aguarde a indicação **Salvo às**.',
          'Reabra o agente e confira o texto. Use o teste para revisar a primeira resposta antes de publicar. Se ele não estiver aberto ao lado do editor, clique em **Testar**.',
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
        texto: 'O menu de três pontos do cartão reúne Histórico de versões, Ligar ao Uppchannel, Duplicar e Arquivar. Dentro do editor, Mais ações reúne as opções disponíveis para aquela versão.',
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
    capitulo: 'Agentes de IA / Tom e identidade',
    titulo: 'Como ajustar a apresentação e a linguagem',
    sinonimos: ['tom de voz', 'jeito de falar', 'saudação', 'despedida', 'encerramento', 'assinatura', 'estilo das respostas'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'Na etapa **Tom e identidade**, escolha o estilo das respostas e defina como o agente abre e encerra a conversa. Confira tudo junto na prévia para manter a mesma linguagem do início ao fim.',
      },
      {
        tipo: 'imagem',
        arquivo: 'identidade-saudacao',
        descricao: 'Campo Saudação da etapa Tom e identidade, com o texto de exemplo, os campos {{nome}} e {{empresa}} e os botões para inserir cada um.',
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
          'Em **Tom e identidade**, escolha um estilo e leia o **Exemplo de resposta**. Um exemplo de resposta no estilo Natural e Próximo é “Oi! Claro que sim. Me conta qual é a sua dúvida que eu te ajudo.”',
          'Revise **Saudação** e **Encerramento**, com até 150 caracteres cada. Os botões **+ nome do agente** e **+ nome da empresa** põem o nome onde está o cursor.',
          'Escolha se o agente deve assinar a conversa. Os Gestores não têm essa opção.',
          'Leia a **Prévia das mensagens**. Confira se a abertura apresenta o agente uma única vez e se o encerramento combina com o atendimento. O agente usa os textos como base e pode variar as palavras.',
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
          ['Horário da equipe', 'Na etapa Horário do editor, indique quando sua equipe pode assumir a conversa. Esse horário vale só para aquele agente. Veja a [tarefa 8](horario-equipe).'],
          ['Procedimento específico', 'Na base de conhecimento, registre o procedimento e vincule a revisão ao agente que deve consultá-la.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Exemplo de alteração de horário',
        passos: [
          'Abra **Sobre a empresa**. Se sua empresa abre das 8h às 12h e das 13h às 17h, confira os dois períodos e os dias de funcionamento.',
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
          'A habilidade libera uma ação. A regra explica em que situação o agente deve usá-la. Para encaminhar um atendimento, confira a habilidade, o destino, a instrução do agente e o horário da equipe.',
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
          'No editor do agente, abra a etapa **Habilidades**. Ligue **Transferir para equipe** e confira quais equipes podem receber a conversa. Para uma pessoa específica, confira **Transferir para atendente**.',
          'Em **Regras**, revise as regras de conduta. Em **Outras regras ou restrições**, clique em **Adicionar regra** e descreva a situação e o destino. As regras fixas da Upp continuam valendo.',
          'Em **Horário da equipe**, cadastre os dias e horários em que sua equipe pode assumir a conversa. O passo a passo está na [tarefa 8](horario-equipe).',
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
          ['Criar card no CRM, Mover card no CRM, Anotar no card do CRM e Marcar card como ganho ou perdido', 'Para mover, anotar ou marcar como ganho ou perdido, o agente precisa ter criado o card nessa conversa. Confira painel e etapas.'],
          ['Concluir atendimento', 'Defina quando o assunto está resolvido e qual despedida será usada.'],
        ],
      },
    ],
    etapa: 'regras',
    etapasRelacionadas: ['habilidades', 'horarios'],
    publico: 'cliente',
    irParaEtapa: 'regras',
  },
  {
    id: 'horario-equipe',
    capitulo: 'Agentes de IA / Horário da equipe',
    titulo: 'Como definir o horário da equipe',
    sinonimos: ['expediente', 'fora do horário', 'plantão', 'dias de atendimento', 'atendimento humano', 'copiar horário'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'O **horário da equipe** diz quando as pessoas da sua empresa podem assumir uma conversa. O agente responde a qualquer hora. Fora desse horário, ele avisa o cliente antes de transferir.',
      },
      {
        tipo: 'passos',
        titulo: 'Como cadastrar os dias e as horas',
        passos: [
          'No editor do agente, abra a etapa **Horário da equipe**.',
          'Se ainda não houver horário, use **Usar segunda a sexta, das 08:00 às 18:00**. Ou use **Adicionar faixa** no dia que você quer.',
          'Clique na hora para mudar o início ou o fim. Se a equipe para no almoço, use **Adicionar faixa** e deixe uma faixa antes e outra depois.',
          'Para repetir o horário, use **Copiar para outros dias**, marque os dias e clique em **Copiar**. O horário que eles tinham é trocado.',
          'Em **Orientação para fora do horário**, diga o que o agente deve explicar quando a equipe não está. **Usar o texto sugerido** preenche o campo para você.',
        ],
      },
      {
        tipo: 'tabela',
        titulo: 'Qual é a diferença entre os dois horários?',
        colunas: ['Horário', 'Para que serve'],
        linhas: [
          ['Horário da equipe', 'Fica no editor e vale só para aquele agente. Diz quando ele pode passar a conversa para uma pessoa.'],
          ['Horário de funcionamento', 'Fica em Sobre a empresa e vale para todos os agentes. Serve para responder quando a empresa abre. Veja a [tarefa 6](dados-empresa).'],
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Quando o novo horário começa a valer?',
        texto: 'O painel salva sozinho no rascunho. O agente em atendimento só usa o novo horário depois que você clicar em **Publicar**.',
      },
    ],
    etapa: 'horarios',
    publico: 'cliente',
    irParaEtapa: 'horarios',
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
          'A base reúne fontes que o agente consulta para responder. Em **Base de conhecimento**, pesquise pelo nome antes de criar outra. Se já houver uma base sobre o mesmo assunto, abra a base e confira a lista **Agentes que usam esta base** antes de editar.',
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
          'Espere o processamento terminar. Uma base vazia ou com item em erro pode ficar indisponível para vínculo. Veja como conferir na [tarefa 10](vincular-base).',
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
        texto: 'Imagens e documentos digitalizados são lidos por IA. Remova dados pessoais sensíveis e confira se o arquivo está atualizado.',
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
    sinonimos: ['bases do agente', 'cards', 'cartões', 'revisão da base', 'informação antiga', 'botão adicionar desativado', 'processando'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'Criar a base deixa o conteúdo disponível para a empresa. Em **Conhecimento**, escolha quais fontes o agente pode consultar e confira os assuntos obrigatórios do perfil.',
      },
      {
        tipo: 'imagem',
        arquivo: 'conhecimento-pendencias',
        descricao: 'Etapa Conhecimento com o aviso "Faltam 3 itens" e o quadro "O que o agente precisa saber".',
        legenda: 'O painel indica o que falta para publicar. Os cards obrigatórios variam conforme o perfil do agente.',
      },
      {
        tipo: 'passos',
        titulo: 'Como liberar os itens obrigatórios',
        passos: [
          'Em **Adicionar uma base**, localize a fonte correta e clique em **Adicionar**. Confira se ela aparece em **Bases do agente**.',
          'Se houver cards obrigatórios, abra **Como preencher** em cada um. Use **Adicionar resposta** para registrar a pergunta e a orientação correspondente, ou **Adicionar conteúdo** para enviar texto, PDF, imagem ou link. Se o agente ainda não tiver uma base, o painel cria uma. Se o card mostrar **Erro no conteúdo**, clique em **Abrir base** e leia o motivo. Se aparecer **Usar a revisão**, clique para o agente usar o que mudou na base. Em alguns perfis, o card de produtos e serviços é preenchido na etapa **Produtos e serviços**.',
          'Confira as pendências. No teste, faça uma pergunta sobre o conteúdo da base. Compare a resposta com a informação cadastrada.',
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
        texto: 'Cada mudança cria uma revisão da base. A resposta dada por **Adicionar resposta** já vale no rascunho do agente aberto. Para o que mudou na tela da base, escolha **Usar a revisão** com o número novo em Conhecimento. Depois, confira as respostas e publique o agente novamente.',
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
        legenda: 'O selo Recomendado varia conforme o perfil do agente. Neste exemplo, ele está em Equilibrada e a faixa escolhida é Avançada.',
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
          'Se o teste não estiver aberto ao lado do editor, clique em **Testar**. Use **Simular situação** para definir um nome e um telefone fictícios.',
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
        legenda: 'Use Testar para conferir as respostas e Mais ações para consultar o histórico. Com o teste aberto, o botão muda para Ocultar teste.',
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
          'Valide o rascunho no teste. Quando estiver tudo certo e o botão estiver disponível, selecione **Publicar**.',
          'Em **Revise antes de publicar**, confira o resumo de cada etapa e use **Editar** se precisar corrigir. Preencha a **Nota da publicação** com o que mudou e clique em **Publicar**.',
          'Em **Mais ações**, abra **Histórico de versões** e confira o número e a data da versão nova. Se o agente ainda não receber mensagens, verifique a integração na [tarefa 13](integracao).',
        ],
      },
      {
        tipo: 'tabela',
        titulo: 'Como recuperar uma configuração anterior',
        colunas: ['Ação', 'Resultado'],
        linhas: [
          ['Mais ações › Histórico de versões', 'Localize a versão pela data e identifique qual está vigente. Cada versão diz o que mudou. O rascunho com alterações aparece no topo, com o selo Não publicado.'],
          ['Ver o que mudou', 'Compara a versão com a anterior e mostra como cada campo era e como ficou.'],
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
    sinonimos: ['webhook', 'token', 'integração', 'não recebe mensagens', 'resposta não chega', 'suporte da Upp', 'conexão', 'chave de acesso', 'ligar ao Uppchannel'],
    blocos: [
      {
        tipo: 'texto',
        texto:
          'O agente precisa de duas ligações. O **endereço de ligação (webhook)** é por onde o Uppchannel entrega as mensagens. A **chave de acesso do Uppchannel (token)** permite que as respostas voltem ao cliente. Confira o sentido da falha antes de alterar a integração.',
      },
      {
        tipo: 'imagem',
        arquivo: 'integracao-webhook',
        descricao: 'Aviso da tela Integração sobre quem gera o endereço de cada agente.',
        legenda: 'O gestor da sua empresa ou a Upp pode gerar o endereço de ligação do agente.',
      },
      {
        tipo: 'tabela',
        titulo: 'Como identificar onde está a falha',
        colunas: ['Sintoma', 'O que verificar'],
        linhas: [
          [
            'O agente não recebe mensagens',
            'Confira se há uma versão publicada. Se o cartão do agente mostrar Falta ligar ao Uppchannel, o gestor da conta abre os três pontos, escolhe Ligar ao Uppchannel, gera o endereço de ligação (webhook) e o cadastra no canal, no Uppchannel. Quando o aviso some, o agente está pronto para receber mensagens.',
          ],
          ['A resposta não chega ao cliente', 'Em Integração, confira se a chave de acesso (token) está guardada. Depois, clique em Testar ligação para saber se ela vale.'],
          ['A resposta usa informação antiga', 'Confira a versão publicada e a revisão vinculada em Conhecimento. Uma revisão nova da base não atualiza sozinha a versão em uso.'],
          ['A transferência não acontece', 'No editor do agente, confira a etapa Habilidades, a equipe permitida e a instrução em Regras.'],
        ],
      },
      {
        tipo: 'passos',
        titulo: 'Como pedir ajuda ao suporte da Upp',
        passos: [
          'Informe o nome da sua empresa, o agente, a versão e o horário. Diga se o problema ocorreu no teste ou no atendimento real.',
          'Inclua o aviso exibido e o resultado esperado. Nas capturas, esconda os dados de contatos, a chave de acesso (token) e o endereço de ligação (webhook).',
        ],
      },
      {
        tipo: 'destaque',
        titulo: 'Proteja a conexão da sua empresa',
        texto: 'A chave de acesso do Uppchannel (token) permite o envio das respostas. Se precisar trocá-la, procure o gestor da sua conta. Não envie a chave ao suporte nem a remova para testar a conexão.',
      },
    ],
    publico: 'cliente',
  },
];
