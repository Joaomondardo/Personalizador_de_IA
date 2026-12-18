// Textos do guia por tarefa: paginas Guias (cliente e equipe Upp) e Guia rapido do editor. GUI-2, DEV-368.
//
// AGUARDANDO APROVACAO DA UPP. Nenhum texto deste arquivo esta aprovado. Todos os textos do guia ficam aqui; a origem de cada um:
//   [RASCUNHO p2 §8] docs/rascunhos/textos-para-aprovacao-upp-parte-2.md, secao 8, copiado sem mudanca.
//   [SISTEMA]        texto que ja existe no painel (a origem vem ao lado), reaproveitado sem mudanca.
//   [PENDENTE]       nao existe nos rascunhos nem no sistema: provisorio, ate a Upp escrever o texto.
// O conteudo das tarefas fica em tarefas.ts (tambem PENDENTE).

export const TEXTOS_GUIA = {
  /** [SISTEMA] titulo das paginas Guias (menu e paginas de hoje). */
  titulo: 'Guias',
  /** [SISTEMA] descricao da pagina Guias do cliente. */
  descricaoCliente: 'Material de apoio para personalizar bem os seus agentes.',
  /** [SISTEMA] descricao da pagina Guias da Upp. */
  descricaoUpp: 'Guias de uso para a equipe da Upp.',
  /** [PENDENTE] nome do guia no topo do editor: "Guia rapido" e o nome do documento do Ruda (formato-guia.md, secao 3). */
  guiaRapido: 'Guia rápido',
  /** [PENDENTE] rotulo acessivel da busca. */
  buscarRotulo: 'Buscar no guia',
  /** [PENDENTE] texto de exemplo dentro da busca. */
  buscarPlaceholder: 'Buscar tarefa',
  /** [PENDENTE] nome (para leitor de tela) do indice das tarefas na pagina. */
  indice: 'Tarefas do guia',
  /** [RASCUNHO p2 §8] nada encontrado, titulo. */
  nadaTitulo: 'Nenhuma tarefa encontrada',
  /** [RASCUNHO p2 §8] nada encontrado, texto. */
  nadaTexto: 'Tente outra palavra, ou veja a lista de tarefas abaixo.',
  /** [RASCUNHO p2 §8] controle que tira o filtro da etapa atual. */
  verTodas: 'Ver todas as tarefas',
  /** [PENDENTE] explica o filtro do guia aberto no editor. */
  filtroEtapa: (etapa: string) => `Tarefas da etapa ${etapa}`,
  /** [PENDENTE] guia sem nenhuma tarefa (hoje, o da equipe Upp, ate o conteudo do GUI-3). */
  vazio: 'Ainda não há tarefas neste guia.',
  /** [PENDENTE] etapa da tarefa na pagina Guias (fora do editor nao ha agente aberto, entao nao ha link; Joao, 18/12). */
  etapa: (etapa: string) => `Etapa: ${etapa}`,
  /** [SISTEMA] botao "Ir para <etapa>" do editor (conteudo.tsx, pendencias de publicacao). */
  irPara: (etapaCurto: string) => `Ir para ${etapaCurto}`,
  /** [PENDENTE] aviso para leitor de tela no passo em que o termo apareceu. */
  passoAchado: 'A busca encontrou este passo.',
} as const;
