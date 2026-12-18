// Tarefas do guia (DEV-368, GUI-2). Formato: `Tarefa` (tipos.ts); conferencia: `conferirTarefas` (busca.ts).
//
// PENDENTE (conteudo, GUI-3): o conteudo final do guia e escrito por ultimo, com as telas estaveis, e cada dono revisa a propria
// tarefa. Ate la (Joao, 18/12), o guia do cliente traz SO os 2 exemplos de docs/mapeamentos/formato-guia.md, secao 6, copiados
// sem mudanca ("EXEMPLO. NAO E CONTEUDO OFICIAL"; os sinonimos sao ilustrativos). Os nomes de etapa nos passos ("Tom de fala",
// "Base de conhecimento") sao os do documento do Ruda, nao os do editor de hoje. O guia da equipe Upp nao tem tarefa ainda.
import type { Tarefa } from './tipos';

export const TAREFAS_CLIENTE: readonly Tarefa[] = [
  {
    id: 'mudar-tom',
    titulo: 'Como mudar o tom do agente?',
    sinonimos: ['jeito de falar', 'formal', 'próximo', 'técnico', 'estilo'],
    passos: [
      'Abra o agente na lista "Meus agentes".',
      'Vá para a etapa "Tom de fala".',
      'Escolha um dos 6 estilos de tom.',
      'Veja o exemplo de resposta, que aparece sozinho.',
      'Use "Testar antes de publicar", ao lado, para conversar com o agente.',
    ],
    etapa: 'tom',
    publico: 'cliente',
    irParaEtapa: 'tom',
  },
  {
    id: 'adicionar-documento',
    titulo: 'Como adicionar um documento à base de conhecimento?',
    sinonimos: ['PDF', 'arquivo', 'enviar', 'material', 'conteúdo'],
    passos: [
      'Abra o agente e vá para a etapa "Base de conhecimento".',
      'Veja a lista do que esse agente precisa.',
      'Envie o documento (a base lê PDF e imagem).',
      'Acompanhe a situação do item na lista.',
    ],
    etapa: 'conhecimento',
    publico: 'cliente',
    irParaEtapa: 'conhecimento',
  },
];

export const TAREFAS_UPP: readonly Tarefa[] = [];
