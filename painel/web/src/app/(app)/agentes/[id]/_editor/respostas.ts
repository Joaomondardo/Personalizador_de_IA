// Respostas às perguntas do objetivo, do lado da tela. Mesmas regras da API (painel/api/src/modulos/perfis/domain/catalogo.ts, PR T1):
// a resposta guarda o id da opção; resposta gravada antes de 21/12 traz o texto da opção e é lida do mesmo jeito; o "Outro" vai na lista
// das marcadas como `outro:<texto>`; o link só vale com http:// ou https:// e domínio válido.
import { tamanhoTexto } from '@/lib/formatar';
import { linkHttpValido } from '@/lib/link';
import type { CondicaoDoCatalogo, ObjetivoCatalogo, PerguntaObjetivo, RespostasObjetivo } from '../../../../_api/agentes';

export type Resposta = string | boolean | string[];

export const PREFIXO_OUTRO = 'outro:';
export const LIMITE_OUTRO = 60;
export const LIMITE_LINK = 300;
export const LIMITE_PADRAO_RESPOSTA = 300;

const umaLinhaSo = (t: string) => t.trim().replace(/\s+/g, ' ');
export const ehOutro = (valor: string): boolean => valor.trimStart().startsWith(PREFIXO_OUTRO);
/** O texto digitado no "Outro", como a tela o mostra (sem o prefixo). */
export const textoDigitadoNoOutro = (valor: string): string => valor.trimStart().slice(PREFIXO_OUTRO.length);
/** O texto do "Outro" como vai para o servidor: uma linha só, sem os espaços das pontas (`''` = marcado e vazio). */
export const textoDoOutro = (valor: string): string => umaLinhaSo(textoDigitadoNoOutro(valor));

export const limiteDe = (p: PerguntaObjetivo): number => p.limite ?? LIMITE_PADRAO_RESPOSTA;
/** Quantas o cliente pode marcar; o "Outro" conta. Sem máximo, todas (com o "Outro"). */
export const maximoDe = (p: PerguntaObjetivo): number => p.maximo ?? (p.opcoes ?? []).length + (p.permiteOutro === true ? 1 : 0);

/** O id da opção de hoje para o valor guardado: o próprio id ou, no formato antigo, o texto. `null` = a opção não existe mais. */
export function idDaOpcao(p: PerguntaObjetivo, valor: string): string | null {
  const v = valor.trim();
  const opcoes = p.opcoes ?? [];
  return (opcoes.find((o) => o.id === v) ?? opcoes.find((o) => o.texto === v))?.id ?? null;
}

/** Várias opções: os ids que ainda existem (na ordem do catálogo) e o "Outro" marcado (`null` = não marcado; `''` = marcado e vazio). */
export function marcadasDe(p: PerguntaObjetivo, valor: unknown): { ids: string[]; outro: string | null } {
  const lista = Array.isArray(valor) ? valor : typeof valor === 'string' ? [valor] : [];
  const vistos = new Set<string>();
  let outro: string | null = null;
  for (const v of lista) {
    if (typeof v !== 'string') continue;
    if (ehOutro(v)) {
      if (p.permiteOutro === true && outro === null) outro = textoDigitadoNoOutro(v);
      continue;
    }
    const id = idDaOpcao(p, v);
    if (id !== null) vistos.add(id);
  }
  return { ids: (p.opcoes ?? []).map((o) => o.id).filter((id) => vistos.has(id)), outro };
}

/** O erro do "Outro" marcado: vazio ou longo demais. `undefined` = sem erro. */
export function erroDoOutro(outro: string | null): string | undefined {
  if (outro === null) return undefined;
  const t = umaLinhaSo(outro);
  if (t === '') return 'Escreva o que ele também pergunta, ou desmarque "Outro".'; // Texto aprovado pelo João em 21/12
  if (tamanhoTexto(t) > LIMITE_OUTRO) return `Use no máximo ${LIMITE_OUTRO} caracteres.`;
  return undefined;
}

/** O erro do link digitado. `undefined` = sem erro (vazio também não é erro: a obrigatória tem o erro próprio). */
export function erroDoLink(valor: string): string | undefined {
  const v = valor.trim();
  if (v === '') return undefined;
  if (tamanhoTexto(v) > LIMITE_LINK) return `Use no máximo ${LIMITE_LINK} caracteres.`;
  if (!linkHttpValido(v)) return 'Informe um link completo, começando com http:// ou https://.'; // o mesmo texto da API, aprovado pelo João em 21/12
  return undefined;
}

/**
 * Resposta que o servidor aceita como está: texto cheio até o limite; link válido; sim/não; id de uma opção de hoje; de 1 até o máximo
 * de opções de hoje sem repetir, com no máximo um "Outro" com texto válido. Fora disso, não é enviada.
 */
export function respostaValida(p: PerguntaObjetivo, v: unknown): boolean {
  if (p.tipo === 'sim_nao') return typeof v === 'boolean';
  if (p.tipo === 'multipla') {
    if (!Array.isArray(v) || v.length === 0 || v.length > maximoDe(p) || v.some((x) => typeof x !== 'string')) return false;
    const outros = (v as string[]).filter(ehOutro);
    const ids = (v as string[]).filter((x) => !ehOutro(x)).map((x) => idDaOpcao(p, x));
    if (ids.some((x) => x === null) || new Set(ids).size !== ids.length) return false;
    if (outros.length === 0) return true;
    return p.permiteOutro === true && outros.length === 1 && erroDoOutro(textoDigitadoNoOutro(outros[0]!)) === undefined;
  }
  if (typeof v !== 'string' || v.trim() === '') return false;
  if (p.tipo === 'escolha') return idDaOpcao(p, v) !== null;
  if (p.tipo === 'link') return erroDoLink(v) === undefined;
  return tamanhoTexto(v.trim()) <= limiteDe(p);
}

/** Como a resposta vai para o servidor: texto sem as pontas; a opção pelo id; o "Outro" numa linha só. */
export function respostaParaEnviar(p: PerguntaObjetivo, v: Resposta): Resposta {
  if (p.tipo === 'escolha' && typeof v === 'string') return idDaOpcao(p, v) ?? v.trim();
  if (p.tipo === 'multipla' && Array.isArray(v)) return v.map((x) => (ehOutro(x) ? `${PREFIXO_OUTRO}${textoDoOutro(x)}` : (idDaOpcao(p, x) ?? x)));
  return typeof v === 'string' ? v.trim() : v;
}

/** Várias opções: o "Outro" marcado e vazio não vai para o servidor (não conta como resposta); o resto da lista vai. */
function semOutroVazio(p: PerguntaObjetivo, v: Resposta | undefined): Resposta | undefined {
  if (p.tipo !== 'multipla' || !Array.isArray(v)) return v;
  const lista = v.filter((x) => !ehOutro(x) || textoDoOutro(x) !== '');
  return lista.length > 0 ? lista : undefined;
}

/**
 * As respostas que vão para o servidor. Ele recusa o conjunto inteiro por causa de uma só; por isso a que não vale hoje (link errado, texto
 * comprido, opção que saiu) fica na tela, com o erro, e no lugar dela vai a última que valia: a que ainda espera para ir (`esperando`) ou a
 * que ele já tem (`salvas`). O mesmo vale para o link que a pessoa ainda está digitando (`linksAbertos`), mesmo que já pareça inteiro:
 * "https://status.e" vale como link e é só um pedaço. A que ele já tem vai do jeito que está, mesmo sem valer hoje: a resposta que não muda ele não confere de novo, e assim a
 * antiga só sai quando a pessoa troca.
 */
export function respostasParaEnviar(perguntas: readonly PerguntaObjetivo[], naTela: RespostasObjetivo, salvas: RespostasObjetivo, esperando?: RespostasObjetivo, linksAbertos?: ReadonlySet<string>): RespostasObjetivo {
  const enviar: RespostasObjetivo = {};
  for (const p of perguntas) {
    if (linksAbertos?.has(p.id)) {
      const anterior = (esperando ?? salvas)[p.id];
      if (anterior !== undefined) enviar[p.id] = anterior;
      continue;
    }
    const v = semOutroVazio(p, naTela[p.id]);
    if (v === undefined) continue;
    const valida = [v, esperando?.[p.id]].find((x) => respostaValida(p, x));
    if (valida !== undefined) enviar[p.id] = respostaParaEnviar(p, valida);
    else if (salvas[p.id] !== undefined && (!esperando || p.id in esperando)) enviar[p.id] = salvas[p.id]!;
  }
  return enviar;
}

/** A pergunta tem resposta que vale hoje (o "Não" conta; opção que saiu da lista, "Outro" vazio e link inválido, não). */
export function perguntaRespondida(p: PerguntaObjetivo, v: unknown): boolean {
  if (p.tipo === 'sim_nao') return typeof v === 'boolean';
  if (p.tipo === 'multipla') {
    const { ids, outro } = marcadasDe(p, v);
    return ids.length > 0 || (outro !== null && erroDoOutro(outro) === undefined);
  }
  if (typeof v !== 'string' || !v.trim()) return false;
  if (p.tipo === 'link') return erroDoLink(v) === undefined;
  return p.tipo === 'texto' || idDaOpcao(p, v) !== null;
}

/** A resposta em texto, para o modo leitura e o bloqueado: o texto de hoje de cada opção e o "Outro" digitado. */
export function textoDaResposta(p: PerguntaObjetivo, v: unknown): string {
  if (p.tipo === 'sim_nao') return v === true ? 'Sim' : v === false ? 'Não' : '';
  if (p.tipo === 'multipla') {
    const { ids, outro } = marcadasDe(p, v);
    const textos = ids.map((id) => (p.opcoes ?? []).find((o) => o.id === id)!.texto);
    return [...textos, ...(outro ? [umaLinhaSo(outro)] : [])].join(', ');
  }
  if (typeof v !== 'string') return '';
  if (p.tipo === 'escolha') {
    const id = idDaOpcao(p, v);
    return id === null ? '' : (p.opcoes ?? []).find((o) => o.id === id)!.texto;
  }
  return v;
}

/**
 * A condição do catálogo vale para o que está na tela agora (PR T2). Mesma regra da API (`condicaoVale`, em perfis/domain/catalogo.ts): é a
 * API que decide as pendências; a tela usa isto só para mostrar o nível do card sem esperar a validação voltar.
 */
export function condicaoVale(c: CondicaoDoCatalogo, objetivos: readonly ObjetivoCatalogo[], escolha: { id?: string | null; respostas?: RespostasObjetivo } | undefined): boolean {
  if (!escolha?.id) return false;
  if ('objetivos' in c) return c.objetivos.includes(escolha.id);
  const p = objetivos.find((o) => o.id === escolha.id)?.perguntas.find((x) => x.id === c.pergunta);
  if (!p) return false;
  const valor = escolha.respostas?.[p.id];
  if (p.tipo === 'sim_nao') return typeof c.resposta === 'boolean' && valor === c.resposta;
  if (typeof c.resposta !== 'string') return false;
  if (p.tipo === 'multipla') return marcadasDe(p, valor).ids.includes(c.resposta);
  return typeof valor === 'string' && idDaOpcao(p, valor) === c.resposta;
}

/**
 * O link da tela ainda não está no servidor: 'valido' = vai quando a pessoa sair do campo (apagar tudo também vale); 'invalido' = não vai,
 * e o servidor fica com o último salvo. `null` = tudo gravado. Resposta antiga que não é link, sem ninguém mexer, está gravada.
 */
export function linkPorGravar(perguntas: readonly PerguntaObjetivo[], naTela: RespostasObjetivo, salvas: RespostasObjetivo): 'valido' | 'invalido' | null {
  const texto = (v: Resposta | undefined) => (typeof v === 'string' ? v.trim() : '');
  const mudou = perguntas.filter((p) => p.tipo === 'link' && texto(naTela[p.id]) !== texto(salvas[p.id]));
  if (mudou.length === 0) return null;
  return mudou.some((p) => erroDoLink(texto(naTela[p.id])) !== undefined) ? 'invalido' : 'valido';
}
