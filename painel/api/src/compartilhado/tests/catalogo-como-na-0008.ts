// Os objetivos do seed no formato em que a 0008 os gravou no servidor (21/12/2026): opções como lista de textos, sem "Outro" e sem o tipo
// link. A 0009 (respostas pelo id da opção) converte esse formato no de hoje; os testes das duas migrações usam isto para montar o ANTES.
type Json = Record<string, unknown>;

function perguntaComoNa0008(p: Json): Json {
  const { permiteOutro: _outro, ...resto } = p;
  const saida: Json = { ...resto };
  if (Array.isArray(p.opcoes)) saida.opcoes = (p.opcoes as Array<string | { texto: string }>).map((o) => (typeof o === 'string' ? o : o.texto));
  if (p.tipo === 'link') saida.tipo = 'texto';
  return saida;
}

export function objetivosComoNa0008<T>(objetivos: T): T {
  if (!Array.isArray(objetivos)) return objetivos;
  return objetivos.map((o: Json) =>
    Array.isArray(o.perguntas) ? { ...o, perguntas: (o.perguntas as Json[]).map(perguntaComoNa0008) } : o,
  ) as T;
}
