import { sugerir } from '../../../compartilhado/domain/sugestoes-tom';
import { CAMPOS_PERMISSAO, REGRAS_PROTEGIDAS_PADRAO } from '../domain/campos';
import type { NivelPermissao, PerfilAgente } from '../domain/perfil';

export const LIMITES_BASE: Record<string, number> = {
  'identidade.nome': 20,
  'objetivo.descricao': 5000,
  'comportamento.descricao': 4000,
  'ia.instrucoes': 90,
  'problemas.mensagem': 40,
  'formatacao.instrucoes': 90,
  'resposta.tamanhoMaximo': 500,
};

export function configBase(): Record<string, unknown> {
  return {
    identidade: { nome: 'Ana', assinar: false, saudacao: sugerir('proximo').saudacao, encerramento: sugerir('proximo').encerramento },
    tom: { preset: 'proximo' },
    objetivo: { descricao: '' },
    comportamento: { descricao: '' },
    formatacao: { modelo: 'gpt-5-mini', instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: 800 } },
    habilidades: { ativas: ['consultar_base', 'consultar_contato', 'transferir_para_equipe'] },
    regras: { cliente: ['Seja gentil'], conduta: ['direta', 'foco', 'escopo', 'papel', 'linguagem', 'concorrentes'] },
    ia: {
      provedorId: 'prov-1', modelo: 'gpt-5-mini', esforco: 'medium', temperatura: null,
      instrucoes: { ativas: true, texto: 'Instruções extras' },
      tetoTokens: { ativo: true, valor: 3000 },
      envio: { modo: 'imediato', atrasoSegundos: 0 },
    },
    problemas: { mensagem: 'Problema' },
    memoria: { modo: 'sessao' },
  };
}

/** Todas as folhas em `edicao`, exceto o que for sobrescrito. */
export function perfilBase(
  permissoes: Record<string, NivelPermissao> = {},
  habilidades: Record<string, NivelPermissao> = {},
  extra: Partial<PerfilAgente> = {},
): PerfilAgente {
  return {
    id: 'perfil-1',
    nome: 'Perfil de teste',
    descricao: 'Descrição',
    funcao: 'Função interna do perfil',
    metodo: '',
    idioma: 'português do Brasil',
    regrasProtegidas: REGRAS_PROTEGIDAS_PADRAO.map((r) => ({ ...r })),
    padroes: configBase(),
    permissoes: { ...Object.fromEntries(CAMPOS_PERMISSAO.map((c) => [c, 'edicao'])), ...permissoes },
    habilidades: {
      consultar_base: 'edicao',
      consultar_contato: 'edicao',
      transferir_para_equipe: 'edicao',
      concluir_atendimento: 'edicao',
      ...habilidades,
    },
    limites: { ...LIMITES_BASE },
    ativo: true,
    todasEmpresas: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos: [],
    obrigatorios: ['identidade.nome', 'identidade.saudacao', 'horarios.faixas'],
    cardsBase: [],
    ...extra,
  };
}
