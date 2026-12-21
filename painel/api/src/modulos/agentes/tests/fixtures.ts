import type { ConfigAgente } from '../domain/config-agente';
import { normalizarConfig } from '../domain/config-padrao';
import type { EntradaCompilador } from '../domain/services/prompt-compiler';

/** Horário da equipe que torna a configuração publicável (PASSO 2 de 21/12): segunda a sexta, 08:00 às 18:00. A `configDeTeste` não o tem: é o agente de antes do horário. */
export const HORARIO_DE_TESTE = { faixas: [1, 2, 3, 4, 5].map((dia) => ({ dia, inicio: '08:00', fim: '18:00' })), mensagemFora: '' };

export function configDeTeste(extra: Partial<ConfigAgente> = {}): ConfigAgente {
  return normalizarConfig({
    identidade: { nome: 'Lia' },
    tom: { preset: 'proximo' },
    formatacao: { modelo: 'gpt-5-mini', instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: 800 } },
    habilidades: { ativas: ['consultar_contato', 'consultar_base'] },
    regras: { cliente: ['Nunca ofereça desconto.'], conduta: ['direta', 'foco', 'escopo', 'papel', 'linguagem', 'concorrentes'] },
    ia: { provedorId: 'p1', modelo: 'gpt-5-mini', esforco: 'low', temperatura: null, instrucoes: { ativas: false, texto: '' }, tetoTokens: { ativo: true, valor: 3000 }, envio: { modo: 'imediato', atrasoSegundos: 0 } },
    problemas: { mensagem: 'Tive um problema.' },
    ...extra,
  });
}

export function configPublicavel(extra: Partial<ConfigAgente> = {}): ConfigAgente {
  return configDeTeste({ horarios: HORARIO_DE_TESTE, ...extra });
}

export function entradaDeTeste(config: ConfigAgente = configDeTeste(), extra: Partial<EntradaCompilador> = {}): EntradaCompilador {
  return {
    perfil: {
      id: 'perfil-1',
      nome: 'Atendimento',
      funcao: 'Você é um assistente de atendimento ao cliente.',
      idioma: 'português do Brasil',
      regrasProtegidas: [
        { id: 'idioma', texto: 'Responder em português do Brasil, salvo se o perfil definir outro idioma.' },
        { id: 'objetividade', texto: 'Dar respostas curtas e objetivas, dentro do limite de tamanho do perfil.' },
        { id: 'sem-invencao', texto: 'Não inventar dados.' },
        { id: 'sem-falso-sucesso', texto: 'Nunca afirmar que uma ação foi feita sem o retorno de sucesso da ferramenta.' },
        { id: 'extra-lgpd', texto: 'Nunca peça CPF.' },
      ],
      limiteResposta: 600,
    },
    config,
    habilidades: [
      { chave: 'consultar_base', nome: 'Consultar base de conhecimento', descricao: 'Busca na base.' },
      { chave: 'consultar_contato', nome: 'Consultar contato', descricao: 'Lê o contato.' },
      { chave: 'interpretar_datas', nome: 'Interpretar datas', descricao: 'Datas.' },
    ],
    provedorTipo: 'openai',
    revisoesBase: ['rev-b', 'rev-a'],
    tempoLimiteS: 60,
    ...extra,
  };
}
