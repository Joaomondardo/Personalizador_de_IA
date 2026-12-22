import type { OrigemDaAlteracao } from '../../../../compartilhado/domain/autoria';
import type { TomCatalogo } from '../../../../compartilhado/domain/sugestoes-tom';
import type { constantesFormatacao } from '../../../../compartilhado/domain/formatacao-mensagem';
import type { CondicaoObrigatorio, PerfilProjetado } from '../../../perfis/application/api/perfis.api';
import type { StatusAgente } from '../../domain/agente';
import type { EstadoExibicao } from '../../domain/estado';
import type { ResultadoValidacao } from '../../domain/services/validacao-publicacao';
import type { BaseVinculada } from '../services/avaliador-agente';

export interface ResumoVersaoPublicada {
  id: string;
  numero: number;
  publicadaEm: Date;
  autorNome: string;
  nota: string;
}

export interface PendenciaOpcaoDto {
  /** `null` quando o campo é interno e o cliente não o enxerga. */
  campo: string | null;
  motivo: string;
  mensagem: string;
  referencia?: string;
}

export interface DetalheAgente {
  id: string;
  nome: string;
  perfil: PerfilProjetado;
  perfilIndisponivel: boolean;
  /** Provedor, modelo e nível de raciocínio dos padrões do perfil: o cartão "Recomendado" da escolha do modelo. `null` se o perfil não definiu. */
  iaRecomendada: { provedorId: string; modelo: string; esforco: string | null } | null;
  status: StatusAgente;
  estado: EstadoExibicao;
  versaoPublicada: ResumoVersaoPublicada | null;
  alteracoesPendentes: boolean;
  /**
   * A versão publicada vigente foi compilada diferente do que o compilador gera hoje (formato do prompt, dados do perfil ou da empresa),
   * mesmo SEM alterações de rascunho. Republicar (com novo teste) atualiza. Só um booleano: não revela conteúdo.
   */
  promptDesatualizado: boolean;
  testeValido: boolean;
  testeEm: Date | null;
  /** `false`: o objetivo escolhido no rascunho dispensa o horário da equipe (`horario-do-objetivo.ts`) e o editor pula o passo. */
  horarioEquipeObrigatorio: boolean;
  /** Revisão atual do rascunho: enviar como `revisaoBase` no PATCH para detectar edição concorrente. */
  revisaoRascunho: number;
  rascunhoAtualizadoEm: Date;
  /** Última revisão do rascunho: de que lado veio e quando. Sem nome de pessoa (DEV-361, 8.1). */
  ultimaAlteracao: { origem: OrigemDaAlteracao; em: Date } | null;
  /** Só para a Upp: publicar agora leva ao ar alteração feita pelo cliente. É aviso, não impede (DEV-361, 8.1). */
  alteracoesDoClienteNaoPublicadas?: boolean;
  /** Número da versão cuja restauração originou o rascunho, se houve. */
  restauradoDaVersao: number | null;
  config: Record<string, unknown>;
  /** Regras de conduta que o cliente liga e desliga, na ordem de exibição. `config.regras.conduta` guarda os ids ligados. */
  catalogoConduta: Array<{ id: string; texto: string }>;
  /** Agente que conversa com o gestor da empresa (`ehAgenteDeGestor`): sugestões próprias e sem "Assinar a conversa" na tela (E4.2). */
  conversaComGestor: boolean;
  /** Os 6 tons com exemplo e sugestões de saudação e encerramento (TOM-4): a tela não guarda cópia. */
  catalogoTons: TomCatalogo[];
  /** Valores fixos do sistema que a tela precisa (texto padrão das instruções de formatação, faixa do limite de tokens). */
  constantes: ReturnType<typeof constantesFormatacao>;
  /** `null` quando o perfil oculta os vínculos de base. `cards`: os cards da base do agente do catálogo (E3), com o que já tem item pronto. */
  conhecimento: { permissao: 'leitura' | 'edicao'; vinculos: BaseVinculada[]; cards: CardDoAgente[] } | null;
  pendencias: PendenciaOpcaoDto[];
  alertasBase: Array<{ baseId: string; baseNome: string; motivo: 'REVISAO_NOVA' | 'BASE_ARQUIVADA' }>;
  canal: { tipo: string; configurado: boolean };
  permissoes: { editar: boolean; publicar: boolean; arquivar: boolean; restaurar: boolean };
  arquivadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface ItemListaAgente {
  id: string;
  nome: string;
  perfil: { id: string; nome: string };
  status: StatusAgente;
  estado: EstadoExibicao;
  versaoPublicada: { numero: number; publicadaEm: Date } | null;
  alteracoesPendentes: boolean;
  tom: string | null;
  /** Rótulo do tom (lista única); `null` quando o tom não é visível. */
  tomRotulo: string | null;
  resumo: string | null;
  canal: { tipo: string; configurado: boolean };
  arquivadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface PaginaAgentes {
  itens: ItemListaAgente[];
  total: number;
  pagina: number;
  porPagina: number;
}

/** `GET /agents/acesso`. Sem limite de agentes desde 18/12 (rodada 6). */
export interface AcessoAgentes {
  acessoHabilitado: boolean;
}

export type { ResultadoValidacao };

/** Card da base (E3) como a etapa "Conhecimento" o mostra. `preenchido`: há item PRONTO dele numa base vinculada e válida, na revisão vinculada. */
export interface CardDoAgente {
  id: string;
  titulo: string;
  paraQueServe: string;
  exemplo: string;
  orientacoes: string[];
  /** Obrigatório agora: de base, ou porque a condição do catálogo vale para o rascunho (PR T2). */
  obrigatorio: boolean;
  /** A condição do catálogo, só quando o card não é obrigatório sempre: a tela recalcula o nível a cada resposta (PR T2). */
  obrigatorioSe?: CondicaoObrigatorio;
  preenchido: boolean;
  /** Itens do card na fila ou processando, nas bases vinculadas e válidas. Não contam para publicar. */
  itensProcessando: number;
  /** Bases vinculadas e válidas com item do card em erro, na revisão vinculada. Pode vir junto de `preenchido`. */
  itensComErro: Array<{ baseId: string; quantidade: number }>;
  /** O card `produtos-servicos` está preenchido pelo texto da etapa "Produtos e serviços" (a tela mostra "Editar" em vez de pedir conteúdo). */
  preenchidoPelaEmpresa?: boolean;
}
