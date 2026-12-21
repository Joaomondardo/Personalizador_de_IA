// O catálogo do seed no formato em que as migrações 0008 a 0010 o gravaram no servidor. Cada migração seguinte da Frente T (0010: respostas
// pelo id da opção; 0011: "obrigatório se") converte o formato anterior no de hoje; os testes delas usam isto para montar o ANTES e para conferir o que
// elas NÃO tocam.
type Json = Record<string, unknown>;

function perguntaComoNa0008(p: Json): Json {
  const { permiteOutro: _outro, ...resto } = p;
  const saida: Json = { ...resto };
  if (Array.isArray(p.opcoes)) saida.opcoes = (p.opcoes as Array<string | { texto: string }>).map((o) => (typeof o === 'string' ? o : o.texto));
  if (p.tipo === 'link') saida.tipo = 'texto';
  return saida;
}

/** Objetivos como a 0010 os deixou: sem as exigências do "obrigatório se" (0011). */
export function objetivosComoNa0010<T>(objetivos: T): T {
  if (!Array.isArray(objetivos)) return objetivos;
  return objetivos.map(({ exige: _exige, ...o }: Json) => o) as T;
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
