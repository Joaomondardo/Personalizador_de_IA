// Guia da equipe Upp, por tarefa (DEV-368). O texto fica na API de propósito: o código do painel vai para o navegador de qualquer pessoa,
// com ou sem sessão, e este guia só pode sair daqui para uma conta da Upp (GET /upp-guide).
//
// Escrito em 21/12 com as telas desse dia e conferido na tela por painel/web/e2e/guia-upp-passos.spec.ts.
// Todas as tarefas foram APROVADAS pelo João em 21/12. UPP-11 a UPP-14 cobrem só o que já está na main; o que falta está anotado em
// docs/mapeamentos/formato-guia.md, "Pendências".

/** Uma tarefa, no formato que a página Guias do painel lê (`Tarefa`, em painel/web/src/app/_guias/tipos.ts). */
export interface TarefaGuiaUpp {
  id: string;
  /** O que a pessoa quer fazer, em forma de pergunta. */
  titulo: string;
  /** Palavras que a pessoa usaria na busca e que não estão no título. */
  sinonimos: string[];
  blocos: Array<{ tipo: 'passos'; passos: string[] }>;
  publico: 'upp';
}

export interface GuiaUpp {
  descricao: string;
  tarefas: readonly TarefaGuiaUpp[];
}

/** As tarefas da Upp são gerais (sem etapa do editor) e têm um bloco só, de passos. */
const daUpp = ({ passos, ...t }: Pick<TarefaGuiaUpp, 'id' | 'titulo' | 'sinonimos'> & { passos: string[] }): TarefaGuiaUpp => ({
  ...t,
  blocos: [{ tipo: 'passos', passos }],
  publico: 'upp',
});

/** A página mostra as tarefas nesta ordem (UPP-01 a UPP-15). */
const TAREFAS: readonly TarefaGuiaUpp[] = [
  // UPP-01: estrutura e funcionamento da UppIA
  daUpp({
    id: 'upp-caminho-da-mensagem',
    titulo: 'Qual é o caminho de uma mensagem até a resposta do agente?',
    sinonimos: ['como funciona', 'arquitetura', 'motor', 'fluxo', 'UppIA'],
    passos: [
      'O contato escreve, e o Uppchannel entrega a mensagem no endereço do agente. Esse endereço aparece em "Empresas", na aba "Webhooks" da empresa.',
      'O painel espera alguns segundos, para juntar mensagens seguidas do mesmo contato.',
      'O motor escreve a resposta com a versão publicada do agente e as bases ligadas a ela. O rascunho não vale para clientes.',
      'O painel envia a resposta pelo Uppchannel com o token da empresa. Sem o token, a resposta não chega ao contato.',
    ],
  }),
  // UPP-02: perfis de acesso e permissões
  daUpp({
    id: 'upp-quem-pode-o-que',
    titulo: 'Quem pode fazer o quê no painel?',
    sinonimos: ['MASTER', 'equipe', 'gestor', 'papel', 'acesso', 'permissão'],
    passos: [
      'Administrador da Upp (MASTER): vê e altera tudo na Área da Upp. Veja quem é em "Administradores".',
      'Equipe da Upp: trabalha só nas empresas clientes e lê este guia. Não mexe em chaves de IA, webhooks, perfis, liberação de empresas nem nos acessos da Upp.',
      'Pessoa da Upp sem nenhum dos dois acessos: entra, mas só vê a tela "Sem acesso administrativo".',
      'Pessoas da empresa cliente: entram como gestoras e criam, testam e publicam os agentes da própria empresa. Hoje não há outro papel para elas.',
      'Para limitar o que o cliente vê ou edita em um agente, abra "Perfis", escolha o perfil e use a aba "Permissões".',
    ],
  }),
  daUpp({
    id: 'upp-dar-acesso-de-administrador',
    titulo: 'Como dar acesso de equipe ou de administrador a uma pessoa da Upp?',
    sinonimos: ['MASTER', 'conceder', 'liberar colega', 'revogar', 'novo administrador'],
    passos: [
      'Peça à pessoa o identificador que aparece para ela na tela "Sem acesso administrativo".',
      'Abra "Administradores" e clique em "Conceder acesso".',
      'Preencha "Identificador da pessoa" e "Nome da pessoa", escolha "Equipe" ou "Administrador" e escreva o "Motivo da concessão".',
      'Clique em "Conceder acesso" para confirmar.',
      'Confira se a pessoa aparece na lista. Para tirar o acesso depois, use "Revogar" na linha dela. Para trocar de um acesso para o outro, revogue antes.',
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
      // Aprovado pelo João em 22/12 (textos-para-aprovar.md, seção 33).
      'Se o perfil mostrar o aviso de que nenhuma empresa consegue ver o modelo, falta liberar alguma na aba "Empresas".',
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
      // A segunda frase foi aprovada pelo João em 22/12 (textos-para-aprovar.md, seção 33).
      'Em "Faixas do Modelo de IA", ligue "Escolha por faixas" e diga o modelo de cada faixa. Se mudar depois, os agentes que já existem não mudam de modelo.',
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
      'Abra "Integração" e cole o token em "Chave de acesso do Uppchannel".',
      'Clique em "Guardar chave". Depois disso, só os 4 últimos caracteres aparecem.',
      'Na mesma tela, clique em "Testar ligação" para saber se o token vale.',
      'Na Área da Upp, em "Empresas", confira o selo "Uppchannel configurado" na coluna "Integração".',
    ],
  }),
  // UPP-07: webhooks
  daUpp({
    id: 'upp-gerar-webhook',
    titulo: 'Como gerar o webhook de um agente?',
    sinonimos: ['endereço', 'URL', 'receber conversas', 'ligar o canal', 'link do agente'],
    passos: [
      'Em "Empresas", abra a empresa e vá para a aba "Webhooks".',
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
      'Em "Empresas", abra a empresa e vá para a aba "Webhooks".',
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
      // Aprovado pelo João em 22/12 (textos-para-aprovar.md, seção 33).
      'Em "Quando o agente usa", escreva em que situação o agente usa a habilidade. O cliente lê esse texto, e ele vale quando o agente for publicado de novo.',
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
      // Aprovado pelo João em 22/12 (textos-para-aprovar.md, seção 33).
      'Leia "Quando o agente usa", logo abaixo da habilidade. Para mudar a condição neste agente, escreva na etapa "Regras" quando e para quem transferir.',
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
      'Se aparecer "Revisão nova disponível", clique em "Usar a revisão" com o número novo.',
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
  // UPP-11: consumo
  daUpp({
    id: 'upp-ver-consumo',
    titulo: 'Como ver quanto um agente gasta por mensagem?',
    sinonimos: ['consumo', 'tokens', 'custo', 'estimativa', 'créditos'],
    passos: [
      'Em "Empresas", abra a empresa, vá para a aba "Agentes" e abra o agente.',
      'Abra o bloco "Consumo e webhook", perto do topo do editor.',
      'Leia "Estimativa por mensagem". É uma previsão em tokens, não a cobrança do provedor.',
      'Abra "Ver de onde vem esse total" para saber o que mais pesa, como a base de conhecimento ou as habilidades.',
      'Depois de mudar o agente, olhe de novo: o número é refeito quando o rascunho é salvo.',
    ],
  }),
  daUpp({
    id: 'upp-limitar-leitura-de-imagens',
    titulo: 'Como limitar a leitura de imagens por IA de uma empresa?',
    sinonimos: ['PDF escaneado', 'páginas por dia', 'foto', 'desligar leitura', 'cota'],
    passos: [
      'Em "Empresas", abra a empresa e vá para a aba "Acesso". Só administradores veem esta aba.',
      'Em "Leitura de imagens", mude o número em "Páginas por dia". Cada imagem conta como uma página.',
      'Para desligar a leitura, use zero.',
      'Clique em "Salvar".',
    ],
  }),
  // UPP-12: auditoria
  daUpp({
    id: 'upp-historico-de-acessos',
    titulo: 'Como ver quem deu ou tirou um acesso da Upp?',
    sinonimos: ['auditoria', 'registro', 'concessão', 'revogação', 'responsável'],
    passos: [
      'Abra "Administradores" e desça até "Histórico". Só administradores veem esta tela.',
      'Em "Quando" e "O que aconteceu", ache a concessão ou a revogação.',
      'Em "Pessoa", veja de quem é o acesso. Em "Por", veja quem fez a mudança.',
      'Leia o "Motivo" escrito na hora. Este registro é permanente: ninguém apaga nem altera.',
    ],
  }),
  daUpp({
    id: 'upp-quem-publicou',
    titulo: 'Como saber quem publicou uma mudança e quando?',
    sinonimos: ['auditoria', 'autor', 'nota da publicação', 'quem mudou', 'data'],
    passos: [
      'Para um agente, entre no painel pela conta da empresa no Uppchannel e abra o agente.',
      'Em "Mais ações", escolha "Histórico de versões". Cada versão mostra quem publicou, a data e a nota.',
      'Clique em "Ver" para conferir uma versão. Para saber o que mudou entre duas, marque as duas e clique em "Comparar as 2 versões marcadas".',
      'Para os dados da empresa, abra a empresa em "Empresas", vá para a aba "Dados da empresa" e desça até "Histórico de versões".',
    ],
  }),
  // UPP-13: diagnóstico
  daUpp({
    id: 'upp-mensagem-sem-resposta',
    titulo: 'O que fazer quando o agente não respondeu a uma mensagem?',
    sinonimos: ['falha', 'erro', 'diagnóstico', 'reprocessar', 'cliente sem retorno', 'tempo esgotado'],
    passos: [
      'Em "Empresas", abra a empresa e vá para a aba "Falhas". Só administradores veem esta aba, e ela não mostra o conteúdo da conversa.',
      'Leia o motivo: "Falha no provedor de IA", "Tempo esgotado" ou "Erro interno".',
      'Se for falha no provedor, confira a chave e o saldo dele antes de tentar de novo.',
      'Clique em "Reprocessar" para o agente responder. O contato recebe uma mensagem de verdade, com a versão publicada atual.',
      'Se a mensagem não precisa mais de resposta, clique em "Descartar". Isso não pode ser desfeito.',
      'Olhe "Expira em": cada falha fica guardada por 24 horas. Se a mensagem não está na lista, confira o webhook e o token da empresa.',
    ],
  }),
  // UPP-14: publicação e recuperação
  daUpp({
    id: 'upp-voltar-versao-do-agente',
    titulo: 'Como voltar um agente para uma versão anterior?',
    sinonimos: ['restaurar', 'desfazer publicação', 'recuperar', 'versão antiga', 'rollback'],
    passos: [
      'Entre no painel pela conta da empresa no Uppchannel e abra o agente.',
      'Em "Mais ações", escolha "Histórico de versões".',
      'Na versão que você quer, clique em "Restaurar para o rascunho" e confirme. A versão no ar continua atendendo.',
      'Se aparecer um aviso de que ela voltou só em parte, leia o que ficou de fora.',
      'No editor, confira as etapas e teste o agente.',
      'Clique em "Publicar" e leia "Revise antes de publicar", que mostra por etapa o que muda. Os clientes só falam com a versão recuperada depois que você confirmar.',
    ],
  }),
  daUpp({
    id: 'upp-voltar-dados-da-empresa',
    titulo: 'Como recuperar uma versão anterior dos dados da empresa?',
    sinonimos: ['restaurar', 'desfazer', 'cadastro errado', 'horário errado', 'versão antiga'],
    passos: [
      'Em "Empresas", abra a empresa e vá para a aba "Dados da empresa".',
      'Desça até "Histórico de versões" e ache a versão pela data e pela nota.',
      'Clique em "Restaurar para o rascunho" e confirme. Isso ainda não muda o que os agentes usam.',
      'Confira os campos e clique em "Publicar".',
      'Escreva a "Nota da publicação" e confirme. Os agentes passam a usar estes dados nas próximas mensagens.',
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
      'Na aba "Webhooks", confira se o agente está publicado e com o webhook "Configurado".',
      'Entre pela conta da empresa e teste no agente as perguntas mais comuns, uma pergunta sem resposta na base e um pedido de transferência.',
      'Com o endereço cadastrado no canal, envie uma mensagem real de um número da Upp e espere a resposta.',
      'Peça à empresa para confirmar os destinos de transferência e o horário da equipe.',
    ],
  }),
];

export const GUIA_UPP: GuiaUpp = {
  descricao: 'Guias de uso para a equipe da Upp.',
  tarefas: TAREFAS,
};
