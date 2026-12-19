// Tarefas do guia (DEV-368, GUI-2). Formato: `Tarefa` (tipos.ts); conferencia: `conferirTarefas` (busca.ts).
//
// PENDENTE (conteudo, GUI-3): o conteudo final do guia e escrito por ultimo, com as telas estaveis, e cada dono revisa a propria
// tarefa. Ate la (Joao, 18/12), o guia do cliente traz SO os 2 exemplos de docs/mapeamentos/formato-guia.md, secao 6, copiados
// ("EXEMPLO. NAO E CONTEUDO OFICIAL"; os sinonimos sao ilustrativos), com UMA mudanca (teste como cliente leigo): os nomes de tela,
// etapa e botao nos passos passaram a ser os do painel de hoje (tela "Agentes", etapas "Tom" e "Conhecimento", botao "Testar"),
// PROPOSTA que aguarda a aprovacao do Joao. Em 19/12 os passos do documento foram reescritos para a tela de hoje (aprovados pelo Joao em 19/12). O guia da equipe Upp nao tem tarefa ainda.
import type { Tarefa } from './tipos';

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

export const TAREFAS_UPP: readonly Tarefa[] = [];
