// Textos do guia por tarefa: paginas Guias (cliente e equipe Upp) e Guia rapido do editor. GUI-2, DEV-368.
//
// AGUARDANDO APROVACAO DA UPP. Nenhum texto deste arquivo esta aprovado. Todos os textos do guia ficam aqui; a origem de cada um:
//   [RASCUNHO p2 §8] docs/rascunhos/textos-para-aprovacao-upp-parte-2.md, secao 8, copiado sem mudanca.
//   [SISTEMA]        texto que ja existe no painel (a origem vem ao lado), reaproveitado sem mudanca.
//   [PENDENTE]       nao existe nos rascunhos nem no sistema: provisorio, ate a Upp escrever o texto.
//   [GUIA MATEUS 21/12] docs/referencia/guia-funcional-cliente-2026-12-21.pdf.
// O conteudo das tarefas do cliente fica em tarefas.ts e vem do guia do Mateus. O do guia da Upp fica na API (painel/api/src/modulos/guias),
// inclusive a descricao da pagina: este arquivo vai para o navegador de qualquer pessoa.

export const TEXTOS_GUIA = {
  /** [SISTEMA] titulo das paginas Guias (menu e paginas de hoje). */
  titulo: 'Guias',
  /** [GUIA MATEUS 21/12] descricao da pagina Guias do cliente: subtitulo da capa do "Guia funcional". */
  descricaoCliente: 'Como configurar o atendimento da sua empresa, testar as respostas e publicar seu agente no Uppchannel.',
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
  /** [PENDENTE] guia sem nenhuma tarefa (hoje, nenhum dos dois). */
  vazio: 'Ainda não há tarefas neste guia.',
  /** [PENDENTE] etapa da tarefa na pagina Guias (fora do editor nao ha agente aberto, entao nao ha link; Joao, 18/12). */
  etapa: (etapas: readonly string[]) => `${etapas.length > 1 ? 'Etapas' : 'Etapa'}: ${etapas.join(' e ')}`,
  /** [GUIA MATEUS 21/12] numero da tarefa, acima do titulo (o documento numera as paginas de conteudo de 1 a 12). */
  numeroTarefa: (n: number) => `Tarefa ${n}`,
  /** [GUIA MATEUS 21/12] link no fim de cada tarefa (rodape do documento). */
  voltarSumario: 'Voltar ao sumário',
  /** [SISTEMA] botao "Ir para <etapa>" do editor (conteudo.tsx, pendencias de publicacao). */
  irPara: (etapaCurto: string) => `Ir para ${etapaCurto}`,
  /** [PENDENTE] aviso para leitor de tela no passo em que o termo apareceu. */
  passoAchado: 'A busca encontrou este trecho.',
} as const;
