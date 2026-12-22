// Textos da tela "Sobre a empresa" (conta cliente) e da aba "Dados da empresa" (area da Upp). EMP-6, DEV-364.
//
// Aprovados: os marcados [APROVADO] e [APROVADO em 21/12] (pelo Joao). Os outros continuam AGUARDANDO APROVACAO.
// Todos os textos destas telas ficam aqui; a origem de cada um vem marcada:
//   [APROVADO]       texto ja aprovado (docs/respostas-luciano-2026-12-17.md, secao 5.1).
//   [RASCUNHO p1 §N] docs/rascunhos/textos-para-aprovacao-upp.md, secao N, copiado sem mudanca.
//   [RASCUNHO p2 §N] docs/rascunhos/textos-para-aprovacao-upp-parte-2.md, secao N, copiado sem mudanca.
//   [SISTEMA]        texto que ja existe no painel ou na API (a origem vem ao lado), reaproveitado sem mudanca.
//   [PENDENTE]       nao existe nos rascunhos nem no sistema: provisorio, ate a Upp escrever o texto.

export const TEXTOS_DADOS_EMPRESA = {
  // ---- pagina e navegacao ----
  /** [SISTEMA] nome da antiga etapa "Sobre a empresa" do editor do agente (renomeada no EMP-4) e da tela na especificacao (dev-364-dados-empresa.md, secao 4). */
  titulo: 'Sobre a empresa',
  /** [SISTEMA] como a especificacao e as decisoes chamam os dados (dev-364-dados-empresa.md); rotulo da aba na area da Upp. */
  abaUpp: 'Dados da empresa',
  /** [SISTEMA] SobreAEmpresa.tsx (editor do agente). */
  carregando: 'Carregando os dados da empresa...',
  /** [SISTEMA] SobreAEmpresa.tsx (editor do agente). */
  erroCarregar: 'Não foi possível carregar os dados da empresa.',

  // ---- campos ----
  /** [SISTEMA] nomes dos campos na especificacao (dev-364-dados-empresa.md, secao 1). */
  razaoSocial: 'Razão social',
  /** [SISTEMA] nomes dos campos na especificacao (dev-364-dados-empresa.md, secao 1). */
  nomeFantasia: 'Nome fantasia',
  /** [SISTEMA] nomes dos campos na especificacao (dev-364-dados-empresa.md, secao 1). */
  cnpj: 'CNPJ',
  /** [SISTEMA] antigo FormularioDadosEmpresa.tsx (saiu de la no EMP-4). */
  setor: 'Setor de atuação',
  /** [SISTEMA] antigo FormularioDadosEmpresa.tsx (saiu de la no EMP-4). */
  setorAjuda: 'Ex.: varejo de moda, clínica odontológica, escola de idiomas.',
  /** [SISTEMA] antigo FormularioDadosEmpresa.tsx (saiu de la no EMP-4). */
  diferenciais: 'Diferenciais',
  /** [SISTEMA] antigo FormularioDadosEmpresa.tsx (saiu de la no EMP-4). */
  diferenciaisAjuda: 'O que faz a empresa ser escolhida em vez de outra.',
  /** [SISTEMA] antigo FormularioDadosEmpresa.tsx (saiu de la no EMP-4). */
  publicoAlvo: 'Público-alvo',
  /** [SISTEMA] antigo FormularioDadosEmpresa.tsx (saiu de la no EMP-4). */
  publicoAlvoAjuda: 'Quem costuma falar com a empresa.',

  // ---- situacao: vazio, rascunho, publicado e leitor ----
  /** [APROVADO] pendencia "empresa nunca publicada"; aqui explica o estado vazio (especificacao, secao 4: "Vazio"). */
  vazio: 'Publique os dados da empresa antes de publicar o agente.',
  /** [RASCUNHO p1 §7] aviso do editor do agente (sem o link), reaproveitado na propria tela para o estado "Rascunho". */
  rascunho: 'Os dados da empresa têm alterações não publicadas. Os agentes ainda usam os dados publicados antes.',
  /** [RASCUNHO p1 §7] link do aviso no editor do agente, so para quem edita a empresa (o aviso usa o texto de `rascunho`). */
  avisoEditorLink: 'Abrir os dados da empresa',
  /** [SISTEMA] historico de versoes do agente (versoes/conteudo.tsx). */
  versao: (numero: number) => `Versão ${numero}`,
  /** [SISTEMA] historico de versoes do agente (versoes/conteudo.tsx). */
  vigente: 'Vigente',
  /** [SISTEMA] historico de versoes do agente (versoes/conteudo.tsx). */
  porEm: (autor: string, quando: string) => `Por ${autor} em ${quando}`,
  /** [SISTEMA] mensagem da API ao leitor que tenta escrever (dados-empresa.use-case.ts). */
  leitor: 'Seu perfil não pode editar os dados da empresa.',
  /** [SISTEMA] mensagem da API no 409 RASCUNHO_DESATUALIZADO (EMP-3, dados-empresa.use-case.ts). */
  dadosMudaram: 'Os dados da empresa foram alterados por outra pessoa. Atualize a tela para ver a versão mais recente.',
  /** [SISTEMA] aviso de conflito do editor do agente (conteudo.tsx). */
  recarregar: 'Recarregar',

  // ---- salvar e descartar ----
  /** [SISTEMA] FormularioDadosEmpresa.tsx. */
  salvar: 'Salvar alterações',
  /** [SISTEMA] FormularioDadosEmpresa.tsx. */
  salvando: 'Salvando...',
  /** [SISTEMA] FormularioDadosEmpresa.tsx. */
  salvo: 'Alterações salvas.',
  /** [SISTEMA] FormularioDadosEmpresa.tsx. */
  descartar: 'Descartar alterações',
  /** [PENDENTE] confirmacao de descartar o rascunho: nao existe nos rascunhos. */
  descartarTitulo: 'Descartar as alterações não publicadas?',
  /** [PENDENTE] confirmacao de descartar o rascunho; frase do registro do EMP-3 (docs/dados-empresa-emp2-emp3.md), nao revisada para o cliente. */
  descartarTexto: 'O rascunho volta a ser igual à última versão publicada.',
  /** [SISTEMA] botao padrao das confirmacoes (Modal.tsx). */
  cancelar: 'Cancelar',
  // QA de 21/12, achado 15: sair da tela com alteracoes nao salvas perdia tudo sem aviso.
  /** [APROVADO em 21/12] titulo do aviso ao sair com alteracoes nao salvas (mesma frase do editor de perfis). */
  sairTitulo: 'Sair sem salvar?',
  /** [APROVADO em 21/12] texto do aviso ao sair com alteracoes nao salvas. */
  sairTexto: 'Os dados da empresa têm alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas.',
  /** [APROVADO em 21/12] botao que confirma a saida. */
  sairConfirmar: 'Sair sem salvar',

  // ---- publicar ----
  /** [RASCUNHO p1 §6] botao. */
  publicar: 'Publicar',
  /** [APROVADO em 21/12] QA de 21/12, achado 15: por que o botao "Publicar" esta desativado (nada mudou desde a ultima publicacao). */
  publicarSemAlteracoes: 'Não há alterações para publicar: os dados são os mesmos da versão publicada.',
  /** [APROVADO em 21/12] QA de 21/12, achado 15: o mesmo aviso quando a empresa ainda não publicou nada e não há nada salvo para publicar. */
  publicarSemDados: 'Ainda não há dados para publicar: preencha os campos primeiro.',
  /** [RASCUNHO p1 §6] titulo da confirmacao. */
  publicarTitulo: 'Publicar os dados da empresa?',
  /** [RASCUNHO p1 §6] texto da confirmacao. */
  publicarTexto: 'Ao publicar, as mudanças valem para todos os agentes a partir de agora.',
  /** [SISTEMA] ModalPublicar.tsx (agente). */
  publicando: 'Publicando...',
  /** [SISTEMA] ModalPublicar.tsx (agente). */
  notaRotulo: 'Nota da publicação',
  /** [SISTEMA] ModalPublicar.tsx (agente). */
  notaAjuda: 'Conte em uma frase o que mudou. Ela aparece no histórico de versões.',
  /** [SISTEMA] ModalPublicar.tsx (agente) e a API (dados-empresa.use-case.ts). */
  notaVazia: 'Escreva uma nota curta sobre esta publicação.',
  /** [SISTEMA] ModalPublicar.tsx (agente). */
  notaLonga: (maximo: number, atual: number) => `Use no máximo ${maximo} caracteres na nota (agora são ${atual}).`,
  /** [SISTEMA] ModalPublicar.tsx (agente). */
  erroPublicarTitulo: 'Não foi possível publicar',
  /** [SISTEMA] inicio do aviso de publicacao do agente (ModalPublicar.tsx), sem a parte que fala do agente. */
  publicada: (numero: number) => `Versão ${numero} publicada.`,

  // ---- historico e restaurar ----
  /** [SISTEMA] titulo da pagina de versoes do agente. */
  historicoTitulo: 'Histórico de versões',
  /** [SISTEMA] versoes/conteudo.tsx (agente). */
  erroHistorico: 'Não foi possível carregar o histórico de versões.',
  /** [RASCUNHO p2 §7.2] estado vazio, titulo. */
  historicoVazioTitulo: 'Nenhuma versão publicada ainda',
  /** [RASCUNHO p2 §7.2] estado vazio, texto. */
  historicoVazioTexto: 'Quando você publicar os dados da empresa, a primeira versão aparece aqui.',
  /** [SISTEMA] versoes/conteudo.tsx (agente). */
  ver: 'Ver',
  /** [SISTEMA] versoes/conteudo.tsx (agente). */
  verDescricao: (autor: string, quando: string) => `Publicada por ${autor} em ${quando}. Somente leitura.`,
  /** [SISTEMA] versoes/conteudo.tsx (agente). */
  carregandoVersao: 'Carregando a versão...',
  /** [SISTEMA] versoes/conteudo.tsx (agente). */
  erroVersao: 'Não foi possível carregar esta versão.',
  /** [SISTEMA] versoes/conteudo.tsx (agente). */
  nota: 'Nota:',
  // Comparacao entre versoes (E6.1): os mesmos textos do historico do agente. Os outros ja existiam la; `compararIguais` e novo.
  comparar: 'Comparar',
  compararRotulo: (numero: number) => `Marcar a versão ${numero} para comparar`,
  compararAjuda: 'Marque duas versões para compará-las.',
  compararMarcadas: 'Comparar as 2 versões marcadas',
  compararTitulo: (a: number, b: number) => `Versão ${a} comparada com a versão ${b}`,
  compararDescricao: 'Só aparecem os campos que mudaram.',
  comparando: 'Comparando...',
  erroComparar: 'Não foi possível comparar as versões.',
  compararIguais: 'As duas versões são iguais.', // Aprovado pelo João em 22/12, 08h58 (textos-para-aprovar.md, secao 34)
  naVersao: (numero: number) => `Na versão ${numero}`,
  fechar: 'Fechar',
  /** [RASCUNHO p2 §7.2] botao da confirmacao (e o mesmo do historico do agente). */
  restaurar: 'Restaurar para o rascunho',
  /** [RASCUNHO p2 §7.2] titulo da confirmacao. */
  restaurarTitulo: (numero: number) => `Restaurar a versão ${numero} dos dados da empresa?`,
  /** [RASCUNHO p2 §7.2] texto da confirmacao, antes da parte em negrito. */
  restaurarTextoInicio: 'Os dados desta versão vão para o rascunho da empresa. ',
  /** [RASCUNHO p2 §7.2] parte em negrito. */
  restaurarTextoDestaque: 'Isso não publica nada',
  /** [RASCUNHO p2 §7.2] texto da confirmacao, depois da parte em negrito. */
  restaurarTextoFim: ': os agentes continuam usando os dados publicados até você publicar de novo.',
  /** [RASCUNHO p2 §7.2] titulo quando o rascunho tem alteracoes nao publicadas. */
  substituirTitulo: 'Substituir o rascunho atual?',
  /** [RASCUNHO p2 §7.2] texto quando o rascunho tem alteracoes nao publicadas. */
  substituirTexto: (numero: number) => `Os dados da empresa têm alterações que ainda não foram publicadas. Elas serão substituídas pela versão ${numero} e não poderão ser recuperadas por aqui.`,
  /** [RASCUNHO p2 §7.2] botao. */
  substituir: 'Substituir o rascunho',
  /** [SISTEMA] aviso de restauracao do agente (versoes/conteudo.tsx). */
  restaurada: (numero: number) => `Versão ${numero} copiada para o rascunho. Nada foi publicado: publique para valer.`,
} as const;

// ---- horario de funcionamento (Frente H, item 1) ----
// [APROVADO em 21/12] todos os textos abaixo.
export const TEXTOS_HORARIO = {
  /** [APROVADO em 21/12] titulo da secao. */
  titulo: 'Horário de funcionamento',
  /** [APROVADO em 21/12] ajuda da secao. */
  ajuda: 'Opcional. O agente usa este horário para responder quando a empresa abre e se está aberta agora. Fora do horário, ele continua atendendo.',
  /** [APROVADO em 21/12] estado sem horario. */
  naoInformado: 'Horário não informado. Se alguém perguntar, o agente diz que não tem essa informação.',
  /** [APROVADO em 21/12] botao que cria o horario (segunda a sexta 08:00 as 18:00, sabado e domingo fechados). */
  informar: 'Informar horário',
  /** [APROVADO em 21/12] botao que apaga o horario inteiro. */
  remover: 'Remover horário',
  /** [APROVADO em 21/12] dias da semana, de segunda a domingo. */
  dias: ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'],
  /** [APROVADO em 21/12] opcoes do dia. */
  aberto: 'Aberto',
  fechado: 'Fechado',
  /** [APROVADO em 21/12] entre o inicio e o fim do periodo. */
  ate: 'às',
  /** [APROVADO em 21/12] nome acessivel de cada seletor de hora. */
  rotuloSeletor: (dia: string, periodo: number, parte: 'inicio' | 'fim') => `${dia}, período ${periodo}, ${parte === 'inicio' ? 'início' : 'fim'}`,
  /** [APROVADO em 21/12] colunas do seletor em rolagem. */
  hora: 'Hora',
  minuto: 'Minuto',
  pronto: 'Pronto',
  /** [APROVADO em 21/12] botoes dos periodos. */
  adicionarPeriodo: 'Adicionar período',
  removerPeriodo: (dia: string, periodo: number) => `Remover o período ${periodo} de ${dia}`,
  /** [APROVADO em 21/12] copiar um dia para os outros. */
  copiar: 'Copiar para outros dias',
  copiarRotulo: (dia: string) => `Copiar o horário de ${dia} para outros dias`,
  copiarTitulo: (dia: string) => `Copiar o horário de ${dia}`,
  copiarTexto: 'Escolha os dias que vão ficar com o mesmo horário. Lembre de salvar depois.',
  copiarConfirmar: 'Copiar',
  copiarNenhum: 'Escolha ao menos um dia.',
  /** [APROVADO em 21/12] avisos (os mesmos textos da API, MENSAGENS_HORARIO). */
  fimAntes: 'O fim vem antes do início.',
  sobreposto: 'O segundo período precisa começar depois do fim do primeiro.',
  /** [APROVADO em 21/12] versao publicada sem horario. */
  semHorarioNaVersao: 'Não informado',
} as const;

// ---- canais de contato (Frente H, item 2) ----
// [APROVADO em 21/12] todos os textos abaixo.
export const TEXTOS_CANAIS = {
  titulo: 'Canais de contato',
  ajuda: 'Opcional. O agente passa estes canais quando o contato pede um telefone, o endereço ou quer falar com alguém da equipe. Preencha só o que a empresa usa.',
  nenhum: 'Nenhum canal informado.',
  instagramInvalido: 'Confira o perfil. Ex.: @boaobra ou instagram.com/boaobra', // Texto aprovado pelo João em 21/12
  telefone: 'Telefone',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  site: 'Site',
  endereco: 'Endereço',
  rua: 'Rua',
  numero: 'Número',
  complemento: 'Complemento',
  bairro: 'Bairro',
  cidade: 'Cidade',
  uf: 'UF',
  cep: 'CEP',
  redes: 'Redes sociais',
  outraNome: (n: number) => `Outra rede ${n}: nome`,
  outraLink: (n: number) => `Outra rede ${n}: link`,
  removerOutra: (n: number) => `Remover a outra rede ${n}`,
  adicionarOutra: 'Adicionar outra rede',
} as const;

/** Nomes dos campos no quadro "Registro" da area da Upp. */
export const ROTULOS_DO_REGISTRO: Readonly<Record<string, string>> = {
  razaoSocial: TEXTOS_DADOS_EMPRESA.razaoSocial,
  nomeFantasia: TEXTOS_DADOS_EMPRESA.nomeFantasia,
  cnpj: TEXTOS_DADOS_EMPRESA.cnpj,
  setor: TEXTOS_DADOS_EMPRESA.setor,
  diferenciais: TEXTOS_DADOS_EMPRESA.diferenciais,
  publicoAlvo: TEXTOS_DADOS_EMPRESA.publicoAlvo,
  horario: TEXTOS_HORARIO.titulo,
  canais: TEXTOS_CANAIS.titulo,
  /** [APROVADO em 21/12] */
  nome: 'Nome interno',
  /** [SISTEMA] FormularioDadosEmpresa.tsx. */
  produtos: 'Produtos e serviços',
};
