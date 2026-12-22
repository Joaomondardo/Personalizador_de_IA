import type { CardBase, ObjetivoCatalogo, SituacaoCatalogo } from './catalogo';
import type { QuandoUsar } from './quando-usar';

export type { ObjetivoCatalogo, SituacaoCatalogo } from './catalogo';

export type NivelPermissao = 'oculto' | 'leitura' | 'edicao';

export interface RegraProtegida {
  id: string;
  texto: string;
  /** Regra visível ao cliente (leitura). As demais ficam internas. */
  visivelCliente: boolean;
}

export interface PerfilAgente {
  id: string;
  nome: string;
  descricao: string;
  funcao: string;
  /** Método de trabalho da Upp (como conduzir a conversa). Só a Upp vê; vai ao prompt compilado, nunca ao cliente. Vazio = sem método. */
  metodo: string;
  idioma: string;
  regrasProtegidas: RegraProtegida[];
  /** Mesmo formato do rascunho do agente (ConfigAgente), tipado como mapa neste módulo. */
  padroes: Record<string, unknown>;
  /** `"secao.campo"` → nível. Campo ausente vale `oculto`. */
  permissoes: Record<string, NivelPermissao>;
  /** Chave da habilidade → nível. */
  habilidades: Record<string, NivelPermissao>;
  /** `"identidade.nome"` → máximo de caracteres; `"resposta.tamanhoMaximo"` → tamanho da resposta. */
  limites: Record<string, number>;
  ativo: boolean;
  todasEmpresas: boolean;
  /** Catálogo (E1.1): só `PUBLICADO` aparece ao cliente para escolher. */
  situacaoCatalogo: SituacaoCatalogo;
  objetivos: ObjetivoCatalogo[];
  /** Ids da lista C2, já com os obrigatórios fixos (nome, saudação, horário). */
  obrigatorios: string[];
  /** Cards da base de conhecimento (E3). */
  cardsBase: CardBase[];
  /** Selos do cartão do catálogo (esteira por agente, seção 3). Texto para o cliente ler ao escolher o modelo; não entra no prompt nem no hash do agente. */
  selos: string[];
  /** Quando o agente usa cada habilidade (E4.8). Vai às instruções na próxima publicação; o cliente lê o das habilidades que enxerga. */
  quandoUsar: QuandoUsar;
}

/** Visão do perfil para o cliente: sem o que está oculto e sem regras internas. */
export interface PerfilProjetado {
  id: string;
  nome: string;
  descricao: string;
  regrasVisiveis: RegraProtegida[];
  permissoes: Record<string, Exclude<NivelPermissao, 'oculto'>>;
  habilidades: Record<string, Exclude<NivelPermissao, 'oculto'>>;
  limites: Record<string, number>;
  /** Objetivos que o cliente pode escolher na etapa do objetivo, o passo 2 da esteira (DEV-364). Vazio quando a folha `objetivo.id` está oculta. */
  objetivos: ObjetivoCatalogo[];
  /** Ids da lista C2 que precisam estar preenchidos para publicar (os mesmos de `PerfilParaCliente`). */
  obrigatorios: string[];
  /** Só para a Upp: os campos que o cliente não vê (DEV-361, seção 5). O cliente não recebe esta lista. */
  ocultosAoCliente?: string[];
  /** Selos do cartão do catálogo: não dependem de permissão de campo, o cliente sempre os vê. */
  selos: string[];
  /** Só leitura, na etapa Habilidades. Para o cliente, só o das habilidades que ele enxerga; sem texto, a chave não vem. */
  quandoUsar: QuandoUsar;
}

export type MotivoViolacao =
  | 'OCULTO'
  | 'SOMENTE_LEITURA'
  | 'LIMITE_EXCEDIDO'
  | 'CAMPO_DESCONHECIDO'
  /** Adição ao Lote 0: valor com tipo ou formato incorreto. */
  | 'TIPO_INVALIDO'
  /** Frente P: resposta de pergunta de escolha fora das opções que a Upp definiu. */
  | 'OPCAO_INVALIDA'
  /** Esteira por agente (20/12): pergunta de várias opções com mais opções marcadas que o máximo (`limite`). */
  | 'OPCOES_DEMAIS'
  /** 21/12: resposta de pergunta do tipo link que não é um endereço http:// ou https:// com domínio válido. */
  | 'LINK_INVALIDO';

export interface ViolacaoPatch {
  campo: string;
  motivo: MotivoViolacao;
  limite?: number;
  /** Adição ao Lote 0: em `habilidades.ativas`, a habilidade que causou a violação. */
  habilidade?: string;
  /** Frente P: em `objetivo.respostas`, o id da pergunta cuja resposta causou a violação. */
  pergunta?: string;
}

export type ResultadoValidacaoPatch = { ok: true } | { ok: false; violacoes: ViolacaoPatch[] };

/** Perfil como a Upp o vê: completo, com a disponibilidade por empresa. */
export interface PerfilCompleto extends PerfilAgente {
  /** Empresas liberadas individualmente (vale quando `todasEmpresas` é falso). */
  tenantIds: string[];
  criadoEm: Date;
  atualizadoEm: Date;
}

/** O que a Upp envia ao criar ou substituir um perfil (a disponibilidade tem rota própria). */
export interface DefinicaoPerfil {
  nome: string;
  descricao: string;
  funcao: string;
  /** Ausente = não mexe no método gravado (PUT de aba/cliente antigo não apaga o texto). */
  metodo?: string;
  idioma: string;
  regrasProtegidas: RegraProtegida[];
  padroes: Record<string, unknown>;
  permissoes: Record<string, NivelPermissao>;
  habilidades: Record<string, NivelPermissao>;
  limites: Record<string, number>;
  ativo: boolean;
  /** Ausentes = não mexem no valor gravado (PUT de tela antiga não tira o modelo do catálogo). Na criação valem rascunho e listas vazias. */
  situacaoCatalogo?: SituacaoCatalogo;
  objetivos?: ObjetivoCatalogo[];
  obrigatorios?: string[];
  cardsBase?: CardBase[];
  /** Ausente = não mexe nos selos gravados (PUT de tela antiga não os apaga). Lista vazia apaga. */
  selos?: string[];
  /** Ausente = não mexe nos textos gravados. Presente substitui o mapa inteiro; texto vazio = apagado pela Upp. */
  quandoUsar?: QuandoUsar;
}

/** Dados mínimos de uma habilidade do catálogo (estruturalmente igual a `Habilidade` do módulo habilidades). */
export interface HabilidadeCatalogo {
  chave: string;
  nome: string;
  descricao: string;
  tipo: string;
}

export interface HabilidadeDoPerfil extends HabilidadeCatalogo {
  nivel: Exclude<NivelPermissao, 'oculto'>;
}

/** Resposta de `GET /profiles` e `GET /profiles/:id` para o cliente. Sem `funcao`, `padroes`, nem regras internas. */
export interface PerfilParaCliente {
  id: string;
  nome: string;
  descricao: string;
  /** Só as regras protegidas com `visivelCliente`. */
  regras: Array<{ id: string; texto: string }>;
  permissoes: Record<string, Exclude<NivelPermissao, 'oculto'>>;
  habilidades: HabilidadeDoPerfil[];
  limites: Record<string, number>;
  /** Objetivos que o cliente pode escolher (C1). */
  objetivos: ObjetivoCatalogo[];
  /** Campos que precisam estar preenchidos para publicar (ids da C2). */
  obrigatorios: string[];
  /** Cards da base de conhecimento que o cliente preenche (E3). */
  cardsBase: CardBase[];
  /** Selos do cartão do modelo no "Escolher no catálogo". */
  selos: string[];
}
