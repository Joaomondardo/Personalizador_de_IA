import { ehPapelCliente, type PapelContexto, ehPapelUpp } from '../../../../compartilhado/domain/papeis';
import { CAMPOS_PERMISSAO } from '../../../agentes/application/api/agentes.api';
import type { AlvoAuditoria, RegistroAuditoria } from '../../../auditoria/application/api/auditoria.api';

/** O que a Upp vê de cada ação (DEV-361, 7.3). Nunca o resumo, o id da pessoa nem as mudanças inteiras: elas guardam nota, nomes e textos. */
export interface LinhaDoRegistro {
  id: string;
  quando: string;
  /** Nome gravado na auditoria. Só a Upp o lê: para o cliente, a pessoa da Upp é "Equipe Upp". */
  pessoa: string;
  origem: 'UPP' | 'CLIENTE' | 'SISTEMA';
  tipo: string;
  acao: string;
  versao: number | null;
  revisao: number | null;
  /** Nomes dos campos alterados, só os conhecidos. Nunca o conteúdo. */
  campos: string[];
}

interface Detalhes {
  versao: number | null;
  campos: string[];
}
const daVersao = (verbo: string, fim = '') => ({ versao }: Detalhes) => `${verbo} ${versao === null ? 'uma versão' : `a versão ${versao}`}${fim}`;

/** Campos de `/tenants/:id/dados`: não passam por rascunho, valem na hora. */
const SEM_RASCUNHO: readonly string[] = ['nome', 'produtos'];

// A lista de cada quadro é FECHADA: as mesmas entidades guardam webhook, atendimento, entradas, liberação de acesso e troca de token, que não
// aparecem aqui. Tipo novo só entra se for escrito nesta tabela. Textos: PROPOSTA (aguardam aprovação do João).
const DO_AGENTE = {
  'agente.criado': 'Criou o agente',
  'agente.duplicado': 'Criou o agente como cópia de outro',
  'agente.rascunho_alterado': 'Editou o rascunho',
  'agente.conhecimento_alterado': 'Mudou as bases vinculadas',
  'agente.publicado': daVersao('Publicou'),
  // Checagem de conflito entre as regras (DEV-364). O motivo da falha fica só na auditoria.
  'agente.conflito_confirmado': daVersao('Confirmou o conflito de regras ao publicar'),
  'agente.checagem_nao_rodou': daVersao('Checagem de conflito não rodou ao publicar'),
  'agente.versao_restaurada': daVersao('Restaurou', ' no rascunho'),
  'agente.arquivado': 'Arquivou o agente',
  'agente.restaurado': 'Reativou o agente',
  'agente.alteracao_negada': 'Tentou mudar um campo bloqueado',
  'acesso.negado': 'Tentou uma ação não permitida',
  // Só a conversa aberta pela Upp grava esta linha (entrega 6).
  'teste.iniciado': 'Iniciou uma conversa de teste',
};
const DA_BASE = {
  'conhecimento.base_criada': 'Criou a base',
  'conhecimento.base_atualizada': 'Editou o nome ou a descrição da base',
  'conhecimento.base_arquivada': 'Arquivou a base',
  'conhecimento.base_restaurada': 'Reativou a base',
  'base.testada': 'Testou a base',
};
const DO_ITEM = {
  'conhecimento.item_adicionado': 'Adicionou um item',
  'conhecimento.item_editado': 'Editou um item',
  'conhecimento.item_arquivado': 'Arquivou um item',
  'conhecimento.item_reprocessado': 'Mandou processar um item de novo',
};
const DA_EMPRESA = {
  'tenant.dados_alterados': ({ campos }: Detalhes) =>
    campos.length > 0 && campos.every((c) => SEM_RASCUNHO.includes(c)) ? 'Mudou o nome interno ou os produtos e serviços' : 'Editou o rascunho',
  'empresa.publicada': daVersao('Publicou'),
  'empresa.versao_restaurada': daVersao('Restaurou', ' no rascunho'),
  'empresa.rascunho_descartado': 'Descartou o rascunho',
};
const ACOES = new Map<string, string | ((d: Detalhes) => string)>(Object.entries({ ...DO_AGENTE, ...DA_BASE, ...DO_ITEM, ...DA_EMPRESA }));

export const TIPOS_DO_QUADRO = { agente: Object.keys(DO_AGENTE), base: Object.keys(DA_BASE), item: Object.keys(DO_ITEM), empresa: Object.keys(DA_EMPRESA) } as const;

export const alvosDoAgente = (id: string): AlvoAuditoria[] => [{ entidade: 'agent', id: { daEntidade: id }, tipos: TIPOS_DO_QUADRO.agente }];
/** Nos tipos de item, a entidade gravada é o item, e a base fica em `mudancas.baseId`. */
export const alvosDaBase = (id: string): AlvoAuditoria[] => [
  { entidade: 'knowledge_base', id: { daEntidade: id }, tipos: TIPOS_DO_QUADRO.base },
  { entidade: 'knowledge_item', id: { emMudancas: 'baseId', valor: id }, tipos: TIPOS_DO_QUADRO.item },
];
export const alvosDaEmpresa = (id: string): AlvoAuditoria[] => [{ entidade: 'tenant', id: { daEntidade: id }, tipos: TIPOS_DO_QUADRO.empresa }];

/** Numa tentativa recusada, o "nome do campo" é o que a pessoa enviou, e pode ser qualquer texto: só sai o que está nesta lista. */
const CAMPOS_CONHECIDOS: ReadonlySet<unknown> = new Set<string>([
  ...CAMPOS_PERMISSAO, 'habilidades.acoes', 'ia.faixa', 'regras.temasEvitar', 'regras.informacoesMencionar', 'horarios.faixas', 'horarios.mensagemFora',
  'razaoSocial', 'nomeFantasia', 'cnpj', 'setor', 'diferenciais', 'publicoAlvo', 'horario', 'canais', ...SEM_RASCUNHO,
]);

const inteiro = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null);

export function linhaDoRegistro(r: RegistroAuditoria): LinhaDoRegistro {
  const texto = ACOES.get(r.tipo);
  if (!texto) throw new Error(`Tipo fora do registro: ${r.tipo}`);
  const m = (r.mudancas ?? {}) as Record<string, unknown>;
  const versao = inteiro(m.versao) ?? inteiro(m.numero);
  const campos = Array.isArray(m.campos) ? (m.campos.filter((c) => CAMPOS_CONHECIDOS.has(c)) as string[]) : [];
  return {
    id: r.id,
    quando: r.criadoEm.toISOString(),
    pessoa: r.autorNome,
    origem: ehPapelUpp(r.papel as PapelContexto) ? 'UPP' : ehPapelCliente(r.papel) ? 'CLIENTE' : 'SISTEMA',
    tipo: r.tipo,
    acao: typeof texto === 'string' ? texto : texto({ versao, campos }),
    versao,
    revisao: inteiro(m.revisao),
    campos,
  };
}
