import type { Guia } from './tipos';

/** Guias de quem usa o painel numa empresa cliente. Cada afirmacao confere com o que as telas e a API fazem hoje. */
export const GUIAS_CLIENTE: Guia[] = [
  {
    id: 'criar-e-publicar',
    titulo: 'Como criar e publicar um agente',
    resumo: 'Do primeiro rascunho até o agente atendendo clientes.',
    blocos: [
      { t: 'p', texto: 'Um agente nasce como rascunho. Enquanto não for publicado, ele não responde conversas reais. Você pode mexer à vontade: o que você escreve é salvo sozinho, inclusive os dados de "Sobre a empresa" (que valem para todos os agentes da empresa). O indicador no topo mostra "Salvo" ou o que ficou sem salvar.' },
      { t: 'titulo', texto: 'Passo a passo' },
      {
        t: 'passos',
        itens: [
          'Abra Agentes e use o botão para criar um agente. Escolha um perfil e dê um nome. O perfil define o que você pode ajustar.',
          'Percorra as etapas do editor: Sobre a empresa, Identidade, Tom de voz, Comportamento, Regras, Conhecimento, IA e formatação, Habilidades. Em Conhecimento, a lista "Adicionar uma base" mostra as bases da empresa: use Adicionar para ligar uma base ao agente (bases novas se criam em Bases). Você só vê as etapas que o seu perfil libera.',
          'As etapas com pendência aparecem marcadas na lista lateral, e o aviso embaixo do botão Publicar diz o que falta e leva à primeira delas. Com tudo certo, use Publicar. Se quiser, teste antes com o botão Testar.',
          'Se quiser ver o agente responder antes de publicar, use o botão Testar (veja o guia sobre testes).',
          'Quando não houver pendências, use Publicar. Escreva uma nota curta dizendo o que mudou: ela fica no histórico de versões.',
        ],
      },
      { t: 'titulo', texto: 'Assinatura e formato das respostas' },
      { t: 'p', texto: 'Na etapa Identidade, "Assinar a conversa" fica ao lado do Nome do agente. Se você ligar, cada mensagem enviada começa com o nome do agente em negrito, como *Beatriz:*, e o texto vem na linha de baixo; os caracteres * _ ~ e crase, as quebras de linha e os caracteres invisíveis do nome não aparecem na assinatura, e com a assinatura ligada o nome não pode ficar vazio. Na etapa Tom de voz, "Formato das respostas" define se o agente responde de forma curta e objetiva, longa e detalhada, ou automática, em que ele escolhe o tamanho conforme a pergunta. Os exemplos na tela são só ilustrativos.' },
      { t: 'titulo', texto: 'Modelo de IA, raciocínio e criatividade' },
      { t: 'p', texto: 'Na etapa IA e formatação, o bloco Modelo de IA vem primeiro: escolha o provedor e o modelo; o link "Comparar custos dos modelos" abre a tabela de preços do provedor em outra aba. Se o modelo tem raciocínio, você escolhe o esforço: Baixo (mais rápido e barato), Médio (equilíbrio) ou Alto (pensa mais, é mais lento e mais caro). Se o modelo não tem raciocínio, aparece o controle "Temperatura / nível de criatividade", de Restrito a Criativo: perto de Restrito o agente varia pouco e segue de perto o que você configurou; perto de Criativo ele varia mais as respostas. Enquanto você não mexer no controle, vale o padrão do modelo.' },
      { t: 'titulo', texto: 'Formatação da mensagem' },
      { t: 'p', texto: 'Ainda na etapa IA e formatação, logo abaixo do Modelo de IA, fica o bloco Formatação da mensagem: um segundo modelo de IA, do mesmo provedor do agente, divide a resposta em mensagens curtas, no estilo de uma conversa. Escolha o "Modelo de formatação" (obrigatório): os marcados como "Recomendado para formatar" aparecem primeiro, e o agente só pode ser testado e publicado depois dessa escolha. Se ainda não houver provedor, escolha-o antes, no bloco Modelo de IA da mesma etapa. Depois da formatação, a etapa traz as instruções adicionais de IA e o limite de consumo, quando o seu perfil libera.' },
      { t: 'p', texto: 'Com a chave "Alterar instruções de formatação" desligada, valem as instruções padrão do sistema (você pode lê-las na própria tela). Ligada, o texto padrão vem preenchido e você edita como quiser; "Restaurar instruções padrão" volta ao texto original. Já com "Limite de tokens por mensagem" ligada, você define de 200 a 4.000 tokens; valores baixos geram respostas mais curtas e rápidas, mas a mensagem pode ser interrompida antes de terminar. Desligada, não há limite.' },
      { t: 'p', texto: '"Simular tempo de digitação" define de Imediatamente a 10 segundos de espera antes de cada mensagem enviada, para a conversa parecer mais natural. No chat de teste esse atraso não é aplicado, mas as várias mensagens da resposta aparecem como bolhas separadas.' },
      { t: 'titulo', texto: 'Regras do agente' },
      { t: 'p', texto: 'Na etapa Regras, o grupo "Regras de conduta" lista o que o agente deve respeitar em toda conversa, cada uma com uma chave para ligar ou desligar; por padrão, todas começam ligadas. Em "Outras regras ou restrições" você escreve, uma por linha, as regras da sua empresa, como "nunca prometa prazo de entrega". O link "Regras já implementadas no agente" mostra as regras fixas que a Upp definiu para o perfil: elas valem sempre e não podem ser alteradas.' },
      { t: 'titulo', texto: 'Objetivo e comportamento do agente' },
      { t: 'p', texto: 'Na etapa Identidade, abaixo do nome e da assinatura, você escreve o objetivo: o que o agente precisa conseguir em cada conversa, até 5000 caracteres (as sugestões ajudam a começar). Na etapa Comportamento você descreve, com as suas palavras, como o agente conduz a conversa do começo ao fim: por exemplo, cumprimentar, entender o que o cliente precisa, responder e se despedir. Pode escrever em texto corrido ou uma etapa por linha, com até 4000 caracteres. Os botões de modelo (como CS, Suporte, SDR e Vendedor) preenchem um texto que você edita, e o botão Outro deixa o campo em branco para você escrever do zero; se já houver texto, o painel pede confirmação antes de trocá-lo ou apagá-lo. O campo é opcional: sem ele, o agente segue só o tom e as demais configurações.' },
      { t: 'titulo', texto: 'Os estados de um agente' },
      {
        t: 'lista',
        itens: [
          'Rascunho: ainda não foi publicado.',
          'Publicado: a última versão publicada está atendendo.',
          'Publicado com alterações pendentes: você mudou o rascunho depois de publicar. A versão publicada continua atendendo até você publicar de novo.',
          'Arquivado: o agente não atende mais, fica somente para leitura e libera uma vaga.',
        ],
      },
      { t: 'aviso', tom: 'info', texto: 'Não existe botão de ligar e desligar. Para um agente parar de atender, arquive-o. Você pode restaurá-lo depois, se houver vaga.' },
      { t: 'aviso', tom: 'info', texto: 'O webhook é o endereço que o Uppchannel chama quando chega uma mensagem para o agente. Na lista de agentes, no menu "..." do cartão, abra "Webhook" para gerar o endereço, copiá-lo ou trocá-lo (ao trocar, o endereço antigo para de funcionar na hora). Na lista e no topo do agente você vê "Webhook ativo" ou "Webhook ainda não gerado". Se o agente está publicado e não responde, confira esse aviso.' },
    ],
  },
  {
    id: 'testar',
    titulo: 'Como testar o agente',
    resumo: 'O chat de teste e o que ele mostra. Testar é recomendado, mas não é obrigatório para publicar.',
    blocos: [
      { t: 'p', texto: 'O chat de teste deixa você conversar com o rascunho do agente como se fosse um cliente. Nada chega a clientes de verdade.' },
      {
        t: 'passos',
        itens: [
          'Abra o agente e clique em Testar. Em telas largas o chat aparece ao lado do editor; em telas menores ele abre sobre a página.',
          'Escreva uma mensagem. Enter envia e Shift+Enter quebra a linha.',
          'Leia a resposta. Se o agente consultou uma base, aparece a fonte, por exemplo "FAQ: Horário de funcionamento".',
          'Use Reiniciar conversa para começar do zero. Depois do reinício o agente não lembra da conversa anterior.',
        ],
      },
      { t: 'titulo', texto: 'O que é um teste válido' },
      {
        t: 'p',
        texto: 'Um teste vale quando o agente respondeu com o rascunho de agora. Se você editar qualquer coisa depois, o teste deixa de valer. Você vê o selo "Teste válido" no topo do agente. Publicar não depende dele: sem teste válido, a tela de publicação só mostra um aviso.',
      },
      { t: 'titulo', texto: 'Contato de teste' },
      { t: 'p', texto: 'Na área "Simular situação", acima da conversa, você define o nome e o telefone do contato fictício da conversa. O nome tem de 1 a 80 caracteres. O telefone tem de 5 a 30 e aceita números, espaço e os símbolos + ( ) . e -. Esses valores valem só para a sessão de teste e para as próximas mensagens que você enviar. Ao reiniciar a conversa, voltam ao padrão.' },
      { t: 'titulo', texto: 'Limites do teste' },
      {
        t: 'lista',
        itens: [
          'Cada empresa tem um limite diário de mensagens de teste, definido pela Upp. Ao atingir, o chat avisa e o limite renova no dia seguinte. Precisa de mais? Fale com a Upp.',
          'Só dois testes podem responder ao mesmo tempo na empresa. Se houver mais, o chat pede para tentar de novo em alguns segundos.',
          'Se o sistema estiver ocupado, o chat avisa para tentar de novo.',
          'Em qualquer um desses avisos, a mensagem que você escreveu volta para a caixa de texto.',
        ],
      },
      { t: 'titulo', texto: 'Consumo' },
      { t: 'p', texto: 'O consumo de tokens aparece na página "Atividade e ações" de cada agente. Já o que o agente sabe sobre a sua empresa (setor, produtos, diferenciais, público e horário de atendimento da equipe) você ajusta dentro do agente, em "Sobre a empresa", na primeira etapa. Os números ficam separados entre Teste e Produção, por período de 7, 30 ou 90 dias.' },
      { t: 'titulo', texto: 'Ações simuladas' },
      { t: 'p', texto: 'No teste, as ações do agente aparecem marcadas como simuladas. Elas mostram o que o agente faria, mas nada muda na conversa de verdade.' },
      { t: 'aviso', tom: 'warning', texto: 'O teste fica bloqueado enquanto houver pendências no agente. O chat mostra o que precisa ser corrigido.' },
      { t: 'aviso', tom: 'info', texto: 'A conversa de teste fica só na memória do servidor. Se o sistema reiniciar, o chat recomeça e mostra um aviso.' },
    ],
  },
  {
    id: 'bases',
    titulo: 'Bases de conhecimento: documentos, links e perguntas e respostas',
    resumo: 'Onde o agente busca as informações da sua empresa.',
    blocos: [
      { t: 'p', texto: 'Uma base reúne o conteúdo que o agente consulta para responder com informações corretas. Ela fica em Bases e pode ser usada por vários agentes.' },
      { t: 'titulo', texto: 'Tipos de conteúdo' },
      {
        t: 'lista',
        itens: [
          'Documentos: PDF, Word, PowerPoint, planilhas (XLSX, ODS, CSV), TXT, MD, JSON, XML, YAML, LOG, RTF, SVG, EPUB, PNG ou JPG, de até 20 MB cada. Imagens (PNG, JPG) e PDF escaneado são lidos por IA no provedor OpenAI cadastrado pela sua empresa, com a chave dela. Sem essa chave, o item dá erro e pede o cadastro. Bom para manuais, catálogos e políticas.',
          'Links: páginas públicas da internet, que abrem sem login. Páginas privadas ou da rede interna não funcionam.',
          'Perguntas e respostas (FAQ): você escreve a pergunta e a resposta que o agente deve dar.',
          'Mista: combina os três tipos na mesma base.',
        ],
      },
      { t: 'titulo', texto: 'Revisões' },
      {
        t: 'p',
        texto: 'Cada mudança no conteúdo cria uma nova revisão da base. Um agente fica ligado a uma revisão específica. Quando a base muda, o editor do agente avisa que há uma revisão nova, mas o agente continua usando a anterior até você atualizar e publicar de novo.',
      },
      { t: 'aviso', tom: 'info', texto: 'Se uma base for arquivada, os agentes que a usam não podem ser publicados até você tirar a base do agente ou restaurá-la.' },
      { t: 'p', texto: 'Documentos e links passam por um processamento. O item aparece como Processando, depois Pronto, ou Com erro se algo falhar. Se um item ficar com erro, use Tentar de novo na lista de itens da base.' },
    ],
  },
  {
    id: 'definido-pela-upp',
    titulo: "O que significa 'Definido pela Upp'",
    resumo: 'Por que alguns campos aparecem com cadeado e sem edição.',
    blocos: [
      { t: 'p', texto: 'Cada agente segue um perfil criado pela Upp. O perfil decide, campo a campo, o que você pode ver e o que você pode editar.' },
      {
        t: 'lista',
        itens: [
          'Campo com o selo "Definido pela Upp": você vê o valor, mas não consegue mudá-lo. Ele vale para o seu agente do jeito que está.',
          'Campo que não aparece: o perfil não o libera para a sua empresa. Isso é normal e não indica erro.',
          'Limite de caracteres: o perfil também define o tamanho máximo dos textos. O contador do campo mostra quanto falta.',
        ],
      },
      { t: 'p', texto: 'Existem ainda regras fixas da Upp, que valem para todo agente do perfil e não podem ser contornadas. O que for liberado para você aparece na etapa de regras, somente para leitura.' },
      { t: 'aviso', tom: 'info', texto: 'Precisa mudar um campo bloqueado? Fale com a equipe da Upp. Ela pode ajustar o perfil.' },
    ],
  },
  {
    id: 'versoes',
    titulo: 'Versões e como voltar atrás',
    resumo: 'O histórico de publicações e a restauração para o rascunho.',
    blocos: [
      { t: 'p', texto: 'Cada publicação cria uma versão numerada. Uma versão nunca muda depois de criada. O histórico fica em Mais ações, Histórico de versões, dentro do agente.' },
      { t: 'titulo', texto: 'O que dá para fazer' },
      {
        t: 'lista',
        itens: [
          'Ver uma versão: abre o que estava configurado, somente para leitura.',
          'Comparar duas versões: marque duas e veja só os campos que mudaram.',
          'Restaurar: copia a configuração de uma versão para o rascunho.',
        ],
      },
      { t: 'aviso', tom: 'warning', texto: 'Restaurar não publica nada. A versão atual continua atendendo. Depois de restaurar, revise e publique para valer. Se quiser, teste antes.' },
      { t: 'p', texto: 'Se o rascunho tiver alterações ainda não publicadas, o sistema pede confirmação antes de substituí-lo. O rascunho anterior fica guardado no histórico, então o trabalho não se perde.' },
      { t: 'p', texto: 'Se a Upp mudou o perfil depois que a versão foi publicada, alguns campos podem não ser restaurados: os que passaram a ser definidos pela Upp ou os textos que passam do limite atual. O sistema lista o que ficou de fora.' },
    ],
  },
  {
    id: 'limite',
    titulo: 'Limite de agentes',
    resumo: 'Quantos agentes sua empresa pode ter e como liberar uma vaga.',
    blocos: [
      { t: 'p', texto: 'A Upp define quantos agentes a sua empresa pode ter ao mesmo tempo. Na lista de agentes, o indicador mostra quantos estão em uso, por exemplo "2 de 3".' },
      {
        t: 'lista',
        itens: [
          'Criar e duplicar um agente ocupam uma vaga.',
          'Agentes arquivados não ocupam vaga.',
          'Restaurar um agente arquivado ocupa uma vaga de novo e só é possível se houver vaga.',
        ],
      },
      { t: 'aviso', tom: 'info', texto: 'No limite, o botão de criar agente fica desabilitado. Arquive um agente que você não usa mais para liberar uma vaga, ou peça à Upp para aumentar o limite.' },
      { t: 'p', texto: 'Se você não conseguir entrar no painel, o acesso da sua empresa pode estar desligado. Fale com a Upp.' },
    ],
  },
  {
    id: 'entrar',
    titulo: 'Como entrar no painel',
    resumo: 'O acesso vem do Uppchannel, sem senha própria.',
    blocos: [
      { t: 'p', texto: 'O Personalizador não tem tela de login nem senha. Você abre o painel pelo Uppchannel, que leva você direto para a conta da sua empresa.' },
      {
        t: 'lista',
        itens: [
          'Cada acesso vale por pouco tempo e só pode ser usado uma vez. Se você vir "Acesso indisponível", abra o painel de novo pelo Uppchannel.',
          'Depois de entrar, o painel fica aberto por algumas horas. Quando a sessão termina, o painel avisa e você abre de novo pelo Uppchannel. O que você salvou continua guardado.',
          'Use o menu da conta, no canto superior direito, para trocar o tema ou sair.',
        ],
      },
      { t: 'aviso', tom: 'info', texto: 'Todas as pessoas que abrem o painel pela mesma conta têm as mesmas permissões: não existe perfil só de leitura.' },
    ],
  },
  {
    id: 'integracao',
    titulo: 'Integração com o Uppchannel',
    resumo: 'O token do Uppchannel e o que a Upp configura por você.',
    blocos: [
      { t: 'p', texto: 'Em Integração você guarda o token do Uppchannel da sua empresa. Com ele, os agentes enviam as respostas pelo Uppchannel.' },
      {
        t: 'passos',
        itens: [
          'Abra Integração no menu.',
          'Cole o token do Uppchannel e use Guardar token. Para trocar, cole o novo e use Trocar token.',
          'Para parar de usar o Uppchannel, use Remover token.',
        ],
      },
      { t: 'aviso', tom: 'warning', texto: 'O token é guardado cifrado e nunca aparece de novo na tela, só os 4 últimos caracteres. Se perder o token, gere outro no Uppchannel.' },
      { t: 'p', texto: 'O webhook de cada agente, que é o endereço pelo qual ele recebe as conversas, é gerado e trocado por você, gestor da empresa, no menu "..." do cartão do agente, na lista de agentes (opção "Webhook"). A Upp também pode gerar, trocar e desativar.' },
    ],
  },
  {
    id: 'habilidades-e-provedores',
    titulo: 'Habilidades e provedores de IA',
    resumo: 'O que a sua empresa pode ligar, desligar e cadastrar.',
    blocos: [
      { t: 'titulo', texto: 'Habilidades' },
      {
        t: 'lista',
        itens: [
          'Em Habilidades você liga e desliga o que os agentes da empresa podem fazer.',
          'Uma habilidade que a Upp não liberou, ou que ainda não está disponível, aparece travada, com o motivo ao lado.',
          'Desligar uma habilidade não muda agentes já publicados. Mas um agente que ainda a use não pode ser testado nem publicado até você ligá-la de novo ou tirá-la do agente.',
        ],
      },
      { t: 'titulo', texto: 'Provedores de IA' },
      {
        t: 'lista',
        itens: [
          'Os provedores da Upp já vêm prontos, aparecem só para leitura e a Upp paga o uso deles.',
          'Você pode cadastrar um provedor seu, com a sua chave de API. O uso dele é cobrado na sua chave e só a sua empresa o vê.',
          'A chave nunca aparece de novo na tela, só os 4 últimos caracteres.',
          'Um provedor que algum agente usa não pode ser removido: troque o provedor dos agentes antes.',
        ],
      },
    ],
  },
];
