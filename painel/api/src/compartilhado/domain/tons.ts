// Lista única dos 6 tons de voz (DEV-362, E2; docs/especificacoes/dev-362-tom.md, "Lista única de tons").
// Lida pela validação (`PRESETS_TOM`, perfis/domain/campos.ts) e pelo compilador (`TOM`, agentes/domain/services/prompt-compiler.ts).
// Os textos são os que já estavam no código; os novos (rascunho parte 1, seção 1) esperam a aprovação da Upp:
// - `instrucao`: o texto do `TOM` do compilador, sem mudança;
// - `rotulo` e `descricao`: os do editor do web (`ROTULO_TOM` e `DESCRICAO_TOM` em painel/web/.../_editor/vocabulario.ts);
// - `exemplo`: ainda não existe no código; fica `null` até a Upp aprovar os textos.
// O web ainda tem a própria cópia dos tons: a troca para esta lista é de um bloco seguinte.

export interface Tom {
  readonly chave: string;
  readonly rotulo: string;
  readonly descricao: string;
  /** Exemplo de resposta só de leitura. PENDENTE: texto da Upp; até lá, `null`. */
  readonly exemplo: string | null;
  /** Texto que entra nas instruções do agente ("Tom de voz: ..."). */
  readonly instrucao: string;
}

export const TONS = [
  {
    chave: 'profissional',
    rotulo: 'Profissional e Acolhedor',
    descricao: 'Educado e seguro, com atenção e cuidado com quem está falando.',
    exemplo: null,
    instrucao: 'Profissional e acolhedor: linguagem educada e segura, que demonstra atenção e cuidado com quem está falando.',
  },
  {
    chave: 'proximo',
    rotulo: 'Natural e Próximo',
    descricao: 'Simpático e natural, como uma conversa do dia a dia.',
    exemplo: null,
    instrucao: 'Natural e próximo: linguagem simpática e natural, como uma conversa do dia a dia, sem perder o respeito.',
  },
  {
    chave: 'formal',
    rotulo: 'Formal e Objetivo',
    descricao: 'Educado, sem gírias e direto ao ponto.',
    exemplo: null,
    instrucao: 'Formal e objetivo: linguagem educada e profissional, sem gírias, indo direto ao ponto.',
  },
  {
    chave: 'consultivo',
    rotulo: 'Consultivo e Persuasivo',
    descricao: 'Pergunta para entender a necessidade, orienta e mostra os benefícios, sem pressionar.',
    exemplo: null,
    instrucao:
      'Consultivo e persuasivo: faça perguntas para entender a necessidade, oriente como um especialista e mostre os benefícios do que recomenda, sem pressionar e sem exagerar.',
  },
  {
    chave: 'tecnico',
    rotulo: 'Técnico e Didático',
    descricao: 'Preciso, com os termos do assunto, explicando passo a passo.',
    exemplo: null,
    instrucao: 'Técnico e didático: linguagem precisa, com os termos corretos do assunto, explicando passo a passo de um jeito fácil de entender.',
  },
  {
    chave: 'descontraido',
    rotulo: 'Descontraído e Humanizado',
    descricao: 'Leve, informal e caloroso, como uma pessoa conversando.',
    exemplo: null,
    instrucao: 'Descontraído e humanizado: linguagem leve e informal, calorosa, como uma pessoa conversando, sem perder o respeito.',
  },
] as const satisfies readonly Tom[];

export type ChaveTom = (typeof TONS)[number]['chave'];

/** As 6 chaves, na ordem da lista: é o `PRESETS_TOM` da validação. */
export const CHAVES_TOM = TONS.map((t) => t.chave) as unknown as readonly [ChaveTom, ...ChaveTom[]];

/** Padrão de um agente novo (`config-padrao.ts`) e destino de um tom desconhecido. */
export const TOM_PADRAO: ChaveTom = 'proximo';

const POR_CHAVE: ReadonlyMap<string, Tom> = new Map(TONS.map((t) => [t.chave, t]));

/** O tom da chave; chave desconhecida (ou vazia) cai em `proximo`. */
export function tomOuPadrao(chave: string): Tom {
  return POR_CHAVE.get(chave) ?? POR_CHAVE.get(TOM_PADRAO)!;
}
