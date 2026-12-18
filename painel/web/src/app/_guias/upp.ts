import type { Guia } from './tipos';

/** Guias da conta Upp. Cada afirmacao confere com o que as telas e a API fazem hoje. */
export const GUIAS_UPP: Guia[] = [
  {
    id: 'liberar-empresa',
    titulo: 'Liberar uma empresa e definir o limite',
    resumo: 'Do cadastro da empresa até as pessoas entrando no painel.',
    blocos: [
      {
        t: 'passos',
        itens: [
          'Em Empresas, use Nova empresa. Informe o identificador da conta da empresa no Uppchannel e o nome. A empresa nasce com o acesso desligado e o identificador não muda depois.',
          'Abra a empresa e confira a aba Acesso e limite. Ali ficam o interruptor "Acesso liberado" e o limite de agentes.',
          'Defina o limite de agentes (de 0 a 10.000).',
          'Na aba Agentes e webhooks, gere o webhook de cada agente que a empresa for publicar (veja o guia do webhook).',
          'Libere o acesso. As pessoas da empresa entram pelo Uppchannel; não há link para copiar e enviar.',
        ],
      },
      { t: 'aviso', tom: 'info', texto: 'Desligar o acesso não apaga nada: agentes e bases continuam guardados, mas ninguém da empresa entra no painel. Reduzir o limite abaixo da quantidade atual também não apaga agentes, só impede criar novos.' },
      { t: 'p', texto: 'O token do Uppchannel é da empresa: ela mesma o guarda na tela Integração. Na página da empresa você só vê se ele está configurado.' },
      { t: 'aviso', tom: 'info', texto: 'A conta Upp não abre os agentes, as bases nem o chat de teste das empresas. A visibilidade que você tem sobre elas é a Auditoria e a lista de agentes e webhooks de cada empresa.' },
    ],
  },
  {
    id: 'entrada',
    titulo: 'Como as pessoas entram no painel',
    resumo: 'Acesso assinado pelo Uppchannel, sem senha no Personalizador.',
    blocos: [
      { t: 'p', texto: 'O Personalizador não tem login nem senha. O Uppchannel abre o painel com um acesso assinado, de poucos minutos e de uso único, que o painel troca por uma sessão de algumas horas. A conta é a da empresa (ou a da Upp); a pessoa, quando informada, serve só para identificar quem fez cada alteração.' },
      {
        t: 'lista',
        itens: [
          'Qualquer acesso inválido, vencido ou já usado mostra a mesma tela "Acesso indisponível", sem dizer o motivo.',
          'Em ambiente de demonstração, o painel também abre só com o identificador da conta, em /entrar?company=<identificador>. Fora da demonstração isso não funciona. Na conta da Upp, essa entrada sem assinatura abre uma sessão sem acesso administrativo: ela não mostra dado nenhum.',
          'O painel não pode ser embutido em outra página: ele abre em nova aba ou por redirecionamento.',
        ],
      },
    ],
  },
  {
    id: 'perfis',
    titulo: 'Perfis e a matriz de permissões',
    resumo: 'Como um perfil controla o que o cliente vê e edita.',
    blocos: [
      { t: 'p', texto: 'Um perfil define a base de todo agente criado com ele. O cliente nunca vê a função do agente, que é a instrução principal enviada ao modelo.' },
      { t: 'titulo', texto: 'As abas do perfil' },
      {
        t: 'lista',
        itens: [
          'Geral: nome, descrição, função do agente e se o perfil está ativo. Perfil desativado deixa de aparecer para os clientes. Perfis não são apagados.',
          'Permissões: para cada campo, escolha Oculto, Somente leitura ou Edição. Oculto não aparece para o cliente, Somente leitura aparece como "Definido pela Upp".',
          'Limites: tamanho máximo dos textos, de 1 a 20.000 (no Comportamento, até 4.000).',
          'Habilidades: quais habilidades o cliente vê e pode ligar. As ainda não implementadas não aparecem para o cliente.',
          'Regras protegidas: valem para todo agente do perfil. As quatro regras padrão não podem ser removidas, mas você escolhe se o cliente as vê.',
          'Valores padrão: com o que todo agente do perfil começa. Precisam caber nos limites. A etapa IA e formatação tem o modelo de formatação, as instruções (texto de até 3.000 caracteres, limite ajustável até 4.000), o limite de tokens por mensagem (200 a 4.000) e o tempo de digitação (até 10 segundos).',
          'Empresas: quais empresas podem usar o perfil. A aba tem o próprio botão de salvar.',
        ],
      },
      { t: 'aviso', tom: 'warning', texto: 'Ao restaurar uma versão antiga de um agente, os campos que viraram somente leitura ou ficaram acima do limite não são copiados, e o cliente é avisado do que ficou de fora.' },
      { t: 'p', texto: 'Se você sair da tela do perfil com alterações não salvas, o painel pede confirmação.' },
    ],
  },
  {
    id: 'provedores',
    titulo: 'Provedores e habilidades globais',
    resumo: 'O catálogo que vale para todas as empresas.',
    blocos: [
      { t: 'p', texto: 'Habilidades e Provedores de IA ficam no menu da sua conta (canto superior direito), em "catálogo global". São as mesmas telas que as empresas usam, mas aqui você mexe no que vale para todas elas.' },
      { t: 'titulo', texto: 'Provedores' },
      {
        t: 'lista',
        itens: [
          'Por enquanto só a OpenAI está disponível para cadastro, além do provedor de demonstração.',
          'Chave de API: guardada cifrada. Depois de salva, a tela mostra só os 4 últimos caracteres. Para trocar, digite uma chave nova; em branco, a atual é mantida.',
          'Modelos: informe o identificador, o nome de exibição e quais níveis de raciocínio o modelo aceita. Sem nenhum nível marcado, o modelo não é de raciocínio.',
          'Provedor ativo: desativado, ele deixa de aparecer para os clientes.',
          'Os provedores da Upp aparecem para todas as empresas, só para leitura e sem a chave. O uso deles é cobrado da Upp. Provedores cadastrados por uma empresa nunca aparecem aqui.',
        ],
      },
      { t: 'aviso', tom: 'warning', texto: 'Um provedor sem chave não pode ser escolhido pelo cliente. Remover um provedor o desativa e apaga a chave; se houver agentes usando, a remoção é recusada.' },
      { t: 'titulo', texto: 'Habilidades' },
      { t: 'p', texto: 'Liberar ou bloquear uma habilidade vale para todas as empresas. Só as implementadas podem ser liberadas. Bloquear não altera versões já publicadas; impede novo teste e nova publicação de agentes que a usem. Cada empresa ainda escolhe, dentro do que você libera, o que liga.' },
    ],
  },
  {
    id: 'canal-webhook',
    titulo: 'Webhook de cada agente',
    resumo: 'Como o agente publicado passa a receber conversas.',
    blocos: [
      { t: 'p', texto: 'Cada agente tem o próprio webhook: um caminho exclusivo. Quem tem esse caminho consegue enviar conversas ao agente, então compartilhe só com quem configura o canal. A Upp gera, troca e revoga; o gestor da empresa também gera e troca o endereço do próprio agente, mas não revoga. A empresa vê "Webhook ativo" ou "Webhook ainda não gerado".' },
      { t: 'titulo', texto: 'Gerar e cadastrar' },
      {
        t: 'passos',
        itens: [
          'Abra a empresa em Empresas e vá à aba Agentes e webhooks.',
          'No agente, use Gerar webhook. Em ambiente de demonstração você pode escolher o canal simulado; fora dele o canal é o Uppchannel.',
          'Copie o caminho que aparece. Ele também fica visível na lista, na coluna Webhook.',
          'Cadastre o caminho no canal de origem. Não é preciso mais nada.',
        ],
      },
      { t: 'titulo', texto: 'Trocar e revogar' },
      {
        t: 'lista',
        itens: [
          'Trocar caminho gera um caminho novo, e o anterior para de funcionar na hora. Cadastre o novo no canal logo em seguida para não perder conversas.',
          'Revogar apaga o webhook: o agente deixa de receber conversas até você gerar outro.',
          'O token do Uppchannel é da empresa e fica na tela Integração dela.',
        ],
      },
      { t: 'aviso', tom: 'info', texto: 'Agente nunca publicado, ou arquivado, não responde conversas reais, mesmo com o webhook configurado.' },
    ],
  },
  {
    id: 'administradores',
    titulo: 'Quem administra a Upp (MASTER)',
    resumo: 'Conceder e revogar o acesso de administrador, e o que fazer quando uma pessoa entra sem acesso.',
    blocos: [
      { t: 'p', texto: 'Só quem entra na conta da Upp por um acesso assinado de administrador e tem a concessão de MASTER vê e altera a área da Upp. Quem entra sem concessão, ou sem a assinatura, vê a tela "Sem acesso administrativo", sem menu e sem nenhum dado.' },
      { t: 'titulo', texto: 'Conceder o acesso' },
      {
        t: 'passos',
        itens: [
          'Peça à pessoa que abra o painel pelo acesso assinado. Na tela "Sem acesso administrativo" ela vê o próprio identificador e usa Copiar identificador para enviá-lo a você.',
          'Confira com a pessoa, por um meio seguro, que o identificador é dela.',
          'Em Administradores, use Conceder acesso. Informe o identificador, o nome com que ela aparece nos registros e o motivo.',
          'Depois da concessão, a pessoa recarrega a página. Não precisa entrar de novo; pode levar até alguns segundos.',
        ],
      },
      { t: 'titulo', texto: 'Revogar o acesso' },
      {
        t: 'lista',
        itens: [
          'Em Administradores, use Revogar na linha da pessoa e informe o motivo. A sessão dela termina em instantes.',
          'Você pode revogar o seu próprio acesso, e a sua sessão termina na hora. A Upp nunca fica sem administrador: a revogação da última pessoa é recusada e nada muda.',
          'Por segurança, só é possível revogar 3 outros administradores por hora. Acima disso, aguarde.',
        ],
      },
      { t: 'aviso', tom: 'warning', texto: 'O motivo e o histórico são permanentes: não podem ser apagados nem corrigidos. Não escreva dado sensível no motivo (saúde, motivo disciplinar, documento, telefone ou e-mail).' },
      { t: 'p', texto: 'O painel não confere se o identificador existe no Uppchannel. Um identificador digitado errado não dá acesso a ninguém, mas confira antes de conceder.' },
    ],
  },
  {
    id: 'auditoria',
    titulo: 'Auditoria',
    resumo: 'Quem fez o quê, em qual empresa e quando.',
    blocos: [
      { t: 'p', texto: 'A tela Auditoria lista os registros de eventos como entradas no painel, mudanças em empresas, perfis, provedores, bases e outras ações. Os registros não podem ser alterados.' },
      {
        t: 'lista',
        itens: [
          'Filtre por empresa, tipo de evento e período, e use Limpar filtros para voltar a tudo.',
          'Use Carregar mais para ver registros mais antigos.',
          'Exporte o resultado em CSV pelo botão no topo, respeitando os filtros aplicados.',
        ],
      },
      { t: 'aviso', tom: 'info', texto: 'Os registros não guardam segredos, links de acesso nem o texto das conversas.' },
    ],
  },
  {
    id: 'demonstracao',
    titulo: 'Modo demonstração: o que é simulado',
    resumo: 'O que muda quando o ambiente está em demonstração.',
    blocos: [
      { t: 'p', texto: 'Em modo demonstração, as respostas e as ações são simuladas, sem custo e sem falar com serviços de verdade. Um aviso no topo da tela Ambiente mostra quando isso está ligado.' },
      {
        t: 'lista',
        itens: [
          'Respostas: o agente responde com texto simulado, sem custo.',
          'Ações: as ações do agente são simuladas. Nada muda no Uppchannel.',
          'Canal: ao gerar o webhook de um agente você pode escolher o canal simulado, que registra o que "enviou" em vez de entregar a clientes.',
          'Entrada: o painel abre só com o identificador da conta, sem acesso assinado.',
        ],
      },
      { t: 'aviso', tom: 'info', texto: 'O chat de teste de qualquer agente já simula as ações, também fora do modo demonstração.' },
      {
        t: 'p',
        texto: 'No chat de teste, a empresa pode escolher o nome e o telefone do contato de teste.',
      },
      {
        t: 'lista',
        itens: [
          'Limite diário: cada empresa tem uma cota de mensagens de teste por dia. Ao atingir, o chat avisa que o limite renova no dia seguinte.',
          'Testes simultâneos: no máximo dois ao mesmo tempo por empresa. O terceiro recebe aviso para tentar de novo em alguns segundos.',
          'Consumo: a página de atividade do agente, do lado da empresa, mostra tokens de entrada e de saída, execuções e falhas, separados entre Teste e Produção.',
        ],
      },
      { t: 'p', texto: 'A tela Ambiente mostra a saúde da API e do banco e a do motor de execução (se está disponível, o modo e um detalhe).' },
    ],
  },
];
