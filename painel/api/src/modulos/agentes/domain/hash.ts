import { createHash } from 'node:crypto';
import { IDS_CONDUTA } from '../../../compartilhado/domain/regras-conduta';
import { moverDetalhesDoObjetivo } from './detalhes-do-objetivo';

/** JSON com chaves ordenadas e sem `undefined`: a mesma configuração gera sempre os mesmos bytes. */
export function jsonCanonico(valor: unknown): string {
  return JSON.stringify(ordenar(valor));
}

function ordenar(v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => (x === undefined ? null : ordenar(x)));
  if (v !== null && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([, x]) => x !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, ordenar(x)]),
    );
  }
  return v;
}

/** O que o hash precisa saber das perguntas do catálogo: as opções de cada pergunta de escolha ou de várias opções. */
export type ObjetivosParaHash = ReadonlyArray<{ id: string; perguntas?: ReadonlyArray<{ id: string; opcoes?: ReadonlyArray<{ id: string; texto: string }> }> }>;

/**
 * Respostas às perguntas do objetivo na forma em que o hash sempre as viu: a opção pelo TEXTO. Desde 21/12 o rascunho guarda o id da
 * opção; para o hash, o id volta a ser o texto de hoje. Assim a resposta gravada antes (pelo texto) e a mesma resposta convertida para id
 * têm o mesmo hash: converter não faz o agente parecer alterado nem desatualiza o teste. Se a Upp troca o texto da opção, o hash muda (o
 * prompt também muda). Sem a lista de objetivos, nada é trocado.
 */
function respostasParaHash(respostas: Record<string, unknown>, idObjetivo: unknown, objetivos: ObjetivosParaHash | undefined): Record<string, unknown> {
  const perguntas = objetivos?.find((o) => o.id === idObjetivo)?.perguntas ?? [];
  if (perguntas.length === 0) return respostas;
  const saida: Record<string, unknown> = {};
  for (const [id, valor] of Object.entries(respostas)) {
    const opcoes = perguntas.find((p) => p.id === id)?.opcoes;
    const texto = (v: unknown) => (typeof v === 'string' ? (opcoes?.find((o) => o.id === v)?.texto ?? v) : v);
    saida[id] = !opcoes ? valor : Array.isArray(valor) ? valor.map(texto) : texto(valor);
  }
  return saida;
}

/**
 * Único ponto de normalização da config antes de qualquer hash (rascunho, teste, compilação): valor de folha nova
 * que é igual ao padrão neutro conta como AUSENTE (objetivo sem escolha e sem texto, `assinar` falso, temperatura nula,
 * conduta com todas as regras ligadas).
 * Assim o que foi gravado antes dessas folhas existirem continua batendo, e voltar ao padrão equivale
 * a nunca ter preenchido. Não altera o objeto recebido.
 * ATENÇÃO: só o hash do RASCUNHO fica estável com isso. O hash de compilação (prompt + manifesto + config) muda sempre que o
 * texto do prompt ou o manifesto mudam, mas quem decide "prompt desatualizado", teste válido e Publicar é a identidade de comportamento
 * (`identidadeDeComportamento`: entradas do compilador + `VERSAO_FORMATO`), não esse hash. O hash de compilação só identifica o texto
 * (snapshot do teste e versão publicada).
 */
export function configParaHash<T>(config: T, objetivos?: ObjetivosParaHash): T {
  const ehRegistro = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!ehRegistro(config)) return config;
  const vazio = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
  // `objetivo.descricao` saiu (Frente P): config que ainda o traz tem o texto movido para as regras do cliente antes de entrar no hash.
  const saida: Record<string, unknown> = { ...moverDetalhesDoObjetivo(config) };

  // Objetivo sem escolha e sem respostas conta como ausente; sem escolha, a chave `id` some; sem respostas, a chave `respostas` some (o hash de
  // antes dessas chaves existirem continua igual).
  const objetivo = saida.objetivo;
  if (objetivo !== undefined) {
    if (!ehRegistro(objetivo)) delete saida.objetivo;
    else {
      const { id, respostas, ...resto } = objetivo;
      // Resposta em branco (texto só de espaços, nulo) é o mesmo que não responder: não entra no hash.
      const preenchidas = ehRegistro(respostas) ? respostasParaHash(Object.fromEntries(Object.entries(respostas).filter(([, v]) => !vazio(v))), id, objetivos) : {};
      const comRespostas = Object.keys(preenchidas).length > 0;
      const novo = { ...resto, ...(vazio(id) ? {} : { id }), ...(comRespostas ? { respostas: preenchidas } : {}) };
      if (Object.keys(novo).length === 0) delete saida.objetivo;
      else saida.objetivo = novo;
    }
  }

  // `comportamento` saiu (DEV-364): fica fora do hash sempre.
  delete saida.comportamento;

  const sem = (secao: string, padrao: Record<string, (v: unknown) => boolean>) => {
    const s = saida[secao];
    if (!ehRegistro(s)) return;
    const copia = { ...s };
    for (const [chave, ehPadrao] of Object.entries(padrao)) if (chave in copia && ehPadrao(copia[chave])) delete copia[chave];
    saida[secao] = copia;
  };
  // `apresentacao` foi removida, mas NÃO é descartada aqui de propósito: rascunhos e versões antigos que ainda a trazem mantêm o mesmo
  // hash gravado (descartá-la faria todo agente publicado parecer com "alterações pendentes"). O código nunca a lê.
  // `saudacao` e `encerramento` voltaram como folhas (SAU-2) e entram no hash como qualquer folha.
  // `apelido` foi removido: rascunhos/versões antigas ainda podem trazer a chave, que é ignorada.
  // `formatacao` neutra (sem modelo, instruções desligadas e vazias, limite desligado) conta como AUSENTE: rascunhos e versões gravados
  // antes da seção existir continuam com o mesmo hash. As chaves antigas `respostas.*` NÃO são descartadas (ver acima): seguem no hash.
  const formatacao = saida.formatacao;
  if (formatacao !== undefined) {
    if (!ehRegistro(formatacao)) delete saida.formatacao;
    else {
      const copia: Record<string, unknown> = { ...formatacao };
      if (vazio(copia.modelo)) delete copia.modelo;
      const ins = copia.instrucoes;
      if (ins === undefined || ins === null || (ehRegistro(ins) && ins.ativas !== true && vazio(ins.texto))) delete copia.instrucoes;
      const lim = copia.limiteTokens;
      if (lim === undefined || lim === null || (ehRegistro(lim) && lim.ativo !== true)) delete copia.limiteTokens;
      if (Object.keys(copia).length === 0) delete saida.formatacao;
      else saida.formatacao = copia;
    }
  }
  // Memória por sessão (o padrão) conta como AUSENTE: agentes gravados antes da seção existir continuam com o mesmo hash.
  const memoria = saida.memoria;
  if (memoria !== undefined) {
    if (!ehRegistro(memoria) || memoria.modo === undefined || memoria.modo === null || memoria.modo === 'sessao') delete saida.memoria;
  }
  // Horário da equipe sem faixas e sem orientação conta como AUSENTE: todo agente gravado antes de o horário existir mantém o mesmo hash.
  const horarios = saida.horarios;
  if (horarios !== undefined) {
    if (!ehRegistro(horarios)) delete saida.horarios;
    else {
      const { faixas, mensagemFora, ...resto } = horarios;
      const novo = { ...resto, ...(vazio(faixas) ? {} : { faixas }), ...(vazio(mensagemFora) ? {} : { mensagemFora }) };
      if (Object.keys(novo).length === 0) delete saida.horarios;
      else saida.horarios = novo;
    }
  }
  // Configuração das ações (`habilidades.acoes`) ausente, vazia ou só com entradas vazias conta como AUSENTE: o que foi gravado antes
  // dela existir (e todo agente sem ação configurada) mantém o mesmo hash.
  const habilidades = saida.habilidades;
  if (ehRegistro(habilidades) && 'acoes' in habilidades) {
    const copia = { ...habilidades };
    const acoes = ehRegistro(copia.acoes) ? Object.entries(copia.acoes).filter(([, v]) => !vazio(v) && !(ehRegistro(v) && Object.keys(v).length === 0)) : [];
    if (acoes.length === 0) delete copia.acoes;
    else copia.acoes = Object.fromEntries(acoes);
    saida.habilidades = copia;
  }
  sem('identidade', { apelido: () => true, assinar: (v) => v === false || v === undefined || v === null });
  // Temperatura nula (padrão do modelo) e conduta igual ao padrão (todas ligadas) contam como ausentes.
  sem('ia', { temperatura: (v) => v === undefined || v === null });
  const regras = saida.regras;
  if (ehRegistro(regras) && 'conduta' in regras) {
    const copia = { ...regras };
    const conduta = copia.conduta;
    if (conduta === undefined || conduta === null || (Array.isArray(conduta) && [...conduta].sort().join() === [...IDS_CONDUTA].sort().join())) delete copia.conduta;
    else if (Array.isArray(conduta)) copia.conduta = [...conduta].sort(); // a ordem em que se liga não muda o prompt
    saida.regras = copia;
  }
  // Respostas padrão (Passo 2): lista vazia conta como AUSENTE, para o hash do que foi gravado antes dos campos existirem continuar igual.
  const regrasDoHash = saida.regras;
  if (ehRegistro(regrasDoHash)) {
    const copia = { ...regrasDoHash };
    for (const lista of ['temasEvitar', 'informacoesMencionar']) if (vazio(copia[lista])) delete copia[lista];
    saida.regras = copia;
  }
  return saida as T;
}

export function sha256(texto: string): string {
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}

export interface VinculoBaseAgente {
  baseId: string;
  revisaoId: string;
}

export function ordenarVinculos<T extends VinculoBaseAgente>(vinculos: readonly T[]): T[] {
  return [...vinculos].sort((a, b) => (a.baseId < b.baseId ? -1 : a.baseId > b.baseId ? 1 : 0));
}

/**
 * Hash do rascunho: configuração mais vínculos de base (arquitetura, seção 5). Serve para derivar
 * "publicado com alterações pendentes". Não é o hash do teste, que também cobre o prompt compilado. `objetivos` são os do agente do
 * catálogo: com eles, a opção guardada pelo id entra no hash pelo texto (ver `respostasParaHash`).
 */
export function hashRascunho(config: unknown, vinculos: readonly VinculoBaseAgente[], objetivos?: ObjetivosParaHash): string {
  config = configParaHash(config, objetivos);
  const base = ordenarVinculos(vinculos).map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId }));
  return sha256(jsonCanonico({ config, vinculos: base }));
}
