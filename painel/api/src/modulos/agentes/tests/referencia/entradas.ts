import { configVazia, normalizarConfig } from '../../domain/config-padrao';
import type { EntradaCompilador, HabilidadeParaCompilar } from '../../domain/services/prompt-compiler';

// Entradas FIXAS e literais do teste de referência do formato (`formato-referencia.spec.ts`). Nada vem de catálogo vivo, do banco nem do
// código de fixtures compartilhado: mudar o texto compilado é o único jeito de o retrato mudar. Todos os dados são fictícios.

const CATALOGO: HabilidadeParaCompilar[] = [
  { chave: 'consultar_base', nome: 'Consultar base de conhecimento', descricao: 'Descrição fictícia da consulta à base.' },
  { chave: 'consultar_contato', nome: 'Consultar contato', descricao: 'Descrição fictícia da consulta ao contato.' },
  { chave: 'interpretar_datas', nome: 'Interpretar datas', descricao: 'Descrição fictícia de datas.' },
  { chave: 'transferir_para_equipe', nome: 'Transferir para equipe', descricao: 'Descrição fictícia.' },
  { chave: 'transferir_para_atendente', nome: 'Transferir para atendente', descricao: 'Descrição fictícia.' },
  { chave: 'concluir_atendimento', nome: 'Concluir atendimento', descricao: 'Descrição fictícia.' },
  { chave: 'atualizar_contato', nome: 'Atualizar contato', descricao: 'Descrição fictícia.' },
  { chave: 'criar_card_crm', nome: 'Criar card no CRM', descricao: 'Descrição fictícia.' },
  { chave: 'alterar_card_crm', nome: 'Mover card no CRM', descricao: 'Descrição fictícia.' },
  { chave: 'anotar_card', nome: 'Anotar no card', descricao: 'Descrição fictícia.' },
  { chave: 'marcar_resultado_card', nome: 'Marcar resultado do card', descricao: 'Descrição fictícia.' },
  { chave: 'ferramenta_exemplo', nome: 'Ferramenta de exemplo', descricao: 'Faz uma coisa fictícia que só existe neste teste.' },
];

/** Tudo ligado: todas as seções, as habilidades por ação, formatador com instruções próprias, conduta parcial, instruções avançadas, memória por contato e idioma diferente. */
export function entradaCompleta(): EntradaCompilador {
  const config = normalizarConfig({
    identidade: { nome: 'Assistente Exemplo', assinar: true },
    tom: { preset: 'consultivo' },
    // Frente P: objetivo escolhido do catálogo, com uma resposta de cada tipo (e uma pergunta sem resposta, que não gera linha).
    objetivo: { id: 'qualificar-fic', respostas: { 'foco-fic': 'Quem procura a empresa fictícia pelo anúncio.', 'passa-preco-fic': false, 'canal-fic': 'WhatsApp' } },
    comportamento: { descricao: '1. Cumprimente.\n2. Descubra o que a pessoa precisa.\n3. Encaminhe ou conclua.' },
    formatacao: {
      modelo: 'modelo-formatador-exemplo',
      instrucoes: { ativas: true, texto: 'Divida a resposta em mensagens curtas, sem listas.' },
      limiteTokens: { ativo: true, valor: 800 },
    },
    habilidades: {
      ativas: [
        'consultar_base',
        'consultar_contato',
        'interpretar_datas',
        'transferir_para_equipe',
        'transferir_para_atendente',
        'concluir_atendimento',
        'atualizar_contato',
        'criar_card_crm',
        'alterar_card_crm',
        'anotar_card',
        'marcar_resultado_card',
        'ferramenta_exemplo',
      ],
      acoes: {
        transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'equipe-fic-1', nome: 'Comercial Fictício' }] },
        transferir_para_atendente: { destinos: [{ chave: 'maria', id: 'atendente-fic-1', nome: 'Maria Fictícia' }] },
        concluir_atendimento: {},
        atualizar_contato: {
          permitirNome: true,
          permitirEmail: true,
          etiquetas: [{ chave: 'lead', id: 'etiqueta-fic-1', nome: 'Lead' }],
          campos: [{ chave: 'plano', nome: 'Plano', tipo: 'opcao', opcoes: ['Basico', 'Completo'] }],
        },
        criar_card_crm: { painel: { id: 'painel-fic-1', nome: 'Funil Fictício' }, etapas: [{ chave: 'novo', id: 'etapa-fic-1', nome: 'Novo' }] },
        alterar_card_crm: { etapas: [{ chave: 'proposta', id: 'etapa-fic-2', nome: 'Proposta' }] },
        marcar_resultado_card: { motivos: [{ chave: 'preco', id: 'motivo-fic-1', nome: 'Preço' }] },
      },
    },
    regras: { cliente: ['Nunca ofereça desconto.', 'Sempre confirme o nome da pessoa.'], conduta: ['direta', 'foco', 'escopo'] },
    ia: {
      provedorId: 'provedor-fic-1',
      modelo: 'modelo-exemplo',
      esforco: 'medium',
      temperatura: null,
      instrucoes: { ativas: true, texto: 'Prefira respostas com uma pergunta ao final.' },
      tetoTokens: { ativo: true, valor: 3000 },
      envio: { modo: 'atraso', atrasoSegundos: 5 },
    },
    problemas: { mensagem: 'Tive um problema, já volto.' },
    memoria: { modo: 'contato' },
  });
  return {
    perfil: {
      id: 'perfil-fic-1',
      nome: 'Perfil Fictício Completo',
      funcao: 'Você é um assistente de qualificação de contatos da empresa fictícia.',
      idioma: 'English',
      regrasProtegidas: [
        { id: 'idioma', texto: 'Responder em inglês.' },
        { id: 'extra-fic', texto: 'Nunca peça dados de pagamento.' },
      ],
      limiteResposta: 280,
      objetivos: [
        {
          id: 'qualificar-fic',
          titulo: 'Qualificar contatos fictícios',
          descricao: 'Entende o interesse e encaminha ao time certo.',
          perguntas: [
            { id: 'foco-fic', texto: 'Quem deve ser atendido primeiro?', tipo: 'texto' },
            {
              id: 'passa-preco-fic',
              texto: 'O agente pode passar preço fictício?',
              tipo: 'sim_nao',
              instrucaoSim: 'Pode informar preço, só os que estiverem na base.',
              instrucaoNao: 'Não informe preço. Encaminhe o contato à equipe comercial.',
            },
            { id: 'canal-fic', texto: 'Qual canal a equipe prefere?', tipo: 'escolha', opcoes: [{ id: 'op-1', texto: 'WhatsApp' }, { id: 'op-2', texto: 'E-mail' }] },
            { id: 'sem-resposta-fic', texto: 'Pergunta fictícia sem resposta?', tipo: 'texto' },
          ],
        },
      ],
    },
    config,
    habilidades: CATALOGO,
    provedorTipo: 'openai',
    modeloDeRaciocinio: true,
    modeloFormatacao: { raciocinio: true, esforcos: ['low', 'medium'] },
    revisoesBase: ['revisao-fic-2', 'revisao-fic-1'],
    tempoLimiteS: 45,
  };
}

/** Outro preset de tom (`formal`), com poucas habilidades: cobre esse texto fixo no retrato. O nome vem de quando havia `tom.formato` (saiu no TOM-2). */
export function entradaFormalLonga(): EntradaCompilador {
  const base = entradaMinima();
  return {
    ...base,
    perfil: { ...base.perfil, id: 'perfil-fic-3', nome: 'Perfil Fictício Formal' },
    config: normalizarConfig({
      tom: { preset: 'formal' },
      habilidades: { ativas: ['consultar_base', 'interpretar_datas'] },
    }),
  };
}

/** Só os padrões: config vazia, perfil com as regras padrão, sem habilidade, sem formatador. */
export function entradaMinima(): EntradaCompilador {
  return {
    perfil: { id: 'perfil-fic-2', nome: 'Perfil Fictício Mínimo', funcao: 'Você é um assistente fictício.', idioma: 'português do Brasil', regrasProtegidas: [], limiteResposta: null },
    config: configVazia(),
    habilidades: CATALOGO,
    provedorTipo: 'demonstracao',
    revisoesBase: [],
    tempoLimiteS: 60,
  };
}

/**
 * `entradaCompleta` com método do perfil fictício em várias linhas, com os trechos que a neutralização precisa escapar (`# Título`, `---`,
 * `<<<`, `>>>` e o marcador de data): fixa em retrato a posição da seção, a abertura e o escape. Só o método e o id do perfil mudam.
 */
export function entradaComMetodo(): EntradaCompilador {
  const base = entradaCompleta();
  return {
    ...base,
    perfil: {
      ...base.perfil,
      id: 'perfil-fic-4',
      nome: 'Perfil Fictício com Método',
      metodo:
        '# Passo a passo fictício\n1. Cumprimente com calor e descubra a necessidade.\n---\n2. Faça uma pergunta por vez.\nTexto com <<< e >>> e o marcador {{DATA_HORA_ATUAL}} que não deve valer.\n\n   # Outro título fictício',
    },
  };
}
