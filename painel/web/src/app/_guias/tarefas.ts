// Tarefas do guia (DEV-368, GUI-2). Formato: `Tarefa` (tipos.ts); conferencia: `conferirTarefas` (busca.ts).
//
// PENDENTE (conteudo, GUI-3): o conteudo final do guia e escrito por ultimo, com as telas estaveis, e cada dono revisa a propria
// tarefa. Ate la (Joao, 18/12), o guia do cliente traz SO os 2 exemplos de docs/mapeamentos/formato-guia.md, secao 6, copiados
// ("EXEMPLO. NAO E CONTEUDO OFICIAL"; os sinonimos sao ilustrativos), com UMA mudanca (teste como cliente leigo): os nomes de tela,
// etapa e botao nos passos passaram a ser os do painel de hoje (tela "Agentes", etapas "Tom" e "Conhecimento", botao "Testar"),
// PROPOSTA que aguarda a aprovacao do Joao. Em 19/12 os passos do documento foram reescritos para a tela de hoje (aprovados pelo Joao em 19/12).
//
// Guia da equipe Upp: PROPOSTA (textos aguardam a aprovacao do Joao), escrita em 21/12 com as telas desse dia e conferida na tela por
// e2e/guia-upp-passos.spec.ts. Faltam UPP-11 (consumo), UPP-12 (auditoria), UPP-13 (diagnostico) e UPP-14 (publicacao e recuperacao):
// dependem de telas que ainda vao mudar.
import { ETAPA_GERAL, type Tarefa } from './tipos';

export const TAREFAS_CLIENTE: readonly Tarefa[] = [
  {
    id: 'mudar-tom',
    titulo: 'Como mudar o tom do agente?',
    sinonimos: ['jeito de falar', 'formal', 'próximo', 'técnico', 'estilo'],
    passos: [
      'Abra o agente na tela "Agentes".',
      'Vá para a etapa "Tom".',
      'Escolha um dos 6 estilos de tom.',
      'Veja o exemplo de resposta, que aparece sozinho.',
      'Use o botão "Testar" para conversar com o agente.',
    ],
    etapa: 'tom',
    publico: 'cliente',
    irParaEtapa: 'tom',
  },
  {
    id: 'adicionar-documento',
    titulo: 'Como adicionar um documento à base de conhecimento?',
    sinonimos: ['PDF', 'arquivo', 'enviar', 'material', 'conteúdo'],
    // Aprovado pelo João (19/12, teste como cliente leigo): os passos seguem a tela de hoje. O documento não se envia na etapa "Conhecimento":
    // ali o agente vincula bases ("Bases do agente", "Adicionar uma base", "Gerenciar bases"); o envio é na tela da base ("Enviar documento").
    passos: [
      'Abra o agente e vá para a etapa "Conhecimento".',
      'Em "Bases do agente", clique no nome da base. Se não houver nenhuma, use "Adicionar" em "Adicionar uma base" ou crie uma em "Gerenciar bases".',
      'Na tela da base, use "Enviar documento" (PDF, Word, PowerPoint, planilha, texto ou imagem PNG ou JPG).',
      'Acompanhe o status do item na lista da base (coluna "Status").',
      'Se o agente já usava a base, volte à etapa "Conhecimento", use "Usar a revisão mais recente" e publique de novo.',
    ],
    etapa: 'conhecimento',
    publico: 'cliente',
    irParaEtapa: 'conhecimento',
  },
];

/** As tarefas da Upp nao sao de uma etapa do editor: todas usam `ETAPA_GERAL`, e a pagina as mostra nesta ordem (UPP-01 a UPP-10 e UPP-15). */
const daUpp = (t: Pick<Tarefa, 'id' | 'titulo' | 'sinonimos' | 'passos'>): Tarefa => ({ ...t, etapa: ETAPA_GERAL, publico: 'upp', irParaEtapa: ETAPA_GERAL });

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
