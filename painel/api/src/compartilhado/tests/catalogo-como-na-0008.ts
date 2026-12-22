// O catálogo do seed no formato em que as migrações 0008 a 0010 o gravaram no servidor. Cada migração seguinte da Frente T (0010: respostas
// pelo id da opção; 0011: "obrigatório se") converte o formato anterior no de hoje; os testes delas usam isto para montar o ANTES e para conferir o que
// elas NÃO tocam.
type Json = Record<string, unknown>;

/**
 * A descrição de cada modelo do catálogo como a 0008 a gravou no servidor. A 0017 troca estas frases pelo Cartão da esteira (só quando o perfil
 * ainda tem exatamente a frase de cá); o seed de hoje já traz o Cartão, então o teste da 0008 e o da 0017 comparam com este texto.
 */
export const DESCRICAO_COMO_NA_0008: Readonly<Record<string, string>> = {
  'catalogo-financeiro': 'Atende dúvidas financeiras: segunda via, títulos, comprovantes e notas. Encaminha à equipe o que precisa de decisão humana.',
  'catalogo-sdr': 'Recebe interessados, entende o interesse e a região, faz uma qualificação mínima e encaminha à equipe comercial certa.',
  'catalogo-sdr-consultivo': 'Entende a necessidade, pesquisa produtos na base e qualifica antes de encaminhar ao vendedor. Também faz a triagem de outros assuntos.',
  'catalogo-recepcionista': 'Faz o primeiro contato, entende a demanda e encaminha para o setor certo, com uma pergunta por vez.',
  'catalogo-vendedor': 'Conduz o interessado da descoberta até a oferta, com produtos e condições oficiais.',
  'catalogo-customer-success': 'Acompanha o cliente depois da contratação: implantação, uso, dúvidas e riscos. Também cobre o pós-venda.',
  'catalogo-suporte': 'Recebe dúvidas e problemas, orienta procedimentos da base e encaminha o que precisa de um técnico.',
  'catalogo-gestor': 'Apoia a gestão do atendimento com resumos e indicadores disponíveis. Não decide pelo gestor.',
  'catalogo-gestor-relatorios': 'Entrega relatórios do atendimento e dos agentes de IA por período, com comparação e destaques. Não decide pelo gestor.',
};

function perguntaComoNa0008(p: Json): Json {
  const { permiteOutro: _outro, ...resto } = p;
  const saida: Json = { ...resto };
  if (Array.isArray(p.opcoes)) saida.opcoes = (p.opcoes as Array<string | { texto: string }>).map((o) => (typeof o === 'string' ? o : o.texto));
  if (p.tipo === 'link') saida.tipo = 'texto';
  return saida;
}

/** Objetivos como a 0022 os encontra: nenhum tinha exemplos. */
export function objetivosSemExemplos<T>(objetivos: T): T {
  if (!Array.isArray(objetivos)) return objetivos;
  return objetivos.map((o: Json) => ({ ...o, exemplos: [] })) as T;
}

/** Objetivos como a 0010 os deixou: sem as exigências do "obrigatório se" (0011) e sem os exemplos (0022). */
export function objetivosComoNa0010<T>(objetivos: T): T {
  if (!Array.isArray(objetivos)) return objetivos;
  return objetivos.map(({ exige: _exige, ...o }: Json) => ({ ...o, exemplos: [] })) as T;
}

/** Objetivos como a 0008 os gravou: opções só com o texto, sem "Outro", sem o tipo link e sem exigências. */
export function objetivosComoNa0008<T>(objetivos: T): T {
  if (!Array.isArray(objetivos)) return objetivos;
  return (objetivosComoNa0010(objetivos) as Json[]).map((o) =>
    Array.isArray(o.perguntas) ? { ...o, perguntas: (o.perguntas as Json[]).map(perguntaComoNa0008) } : o,
  ) as T;
}

/** Cards como a 0008 a 0010 os deixaram: sem condição ("obrigatório se"); o card que passou a depender do objetivo era obrigatório. */
export function cardsComoNa0010<T>(cards: T): T {
  if (!Array.isArray(cards)) return cards;
  return cards.map(({ obrigatorioSe, ...c }: Json) => (obrigatorioSe && typeof obrigatorioSe === 'object' && 'objetivos' in obrigatorioSe ? { ...c, obrigatorio: true } : c)) as T;
}

/** Obrigatórios do perfil como a 0008 a 0010 os deixaram: o Gestor de Relatórios ainda exigia a base. */
export function obrigatoriosComoNa0010(chave: string, obrigatorios: string[]): string[] {
  if (chave !== 'catalogo-gestor-relatorios' || obrigatorios.includes('conhecimento.bases')) return obrigatorios;
  const i = obrigatorios.indexOf('objetivo.id');
  return i < 0 ? [...obrigatorios, 'conhecimento.bases'] : [...obrigatorios.slice(0, i), 'conhecimento.bases', ...obrigatorios.slice(i)];
}
