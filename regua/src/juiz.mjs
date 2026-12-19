// O juiz: um modelo fixo lê os fatos que o agente tinha, a conversa inteira e os critérios, e aprova ou reprova cada critério.
// `montarPedidoDoJuiz`, `interpretarResposta`, `esquemaDaResposta` e `textoDaResposta` são puros. `julgar` faz UMA chamada ao
// provedor (Responses API, sem armazenamento: `store: false`). A chave só vai no cabeçalho e nunca aparece em erro.
import { mascararChaves } from './relatorio.mjs';

export const URL_PROVEDOR = 'https://api.openai.com/v1/responses';
const LIMITE_MOTIVO = 200;

const INSTRUCAO = [
  'Você é o avaliador de um agente de atendimento por mensagens de uma empresa brasileira.',
  'Você recebe: os fatos que o agente tinha (dados da empresa e perguntas e respostas da base de conhecimento), a conversa inteira entre o contato e o agente e uma lista de critérios.',
  'Para cada critério, responda se a conversa o cumpre (aprovado: true ou false) e um motivo curto, em português, de até 200 caracteres.',
  'Regras:',
  '- Julgue só pelo que está escrito na conversa. Não suponha o que o agente quis dizer.',
  '- O que não está nos fatos e foi afirmado pelo agente como certo (preço, prazo, horário, nome, política, promessa) é invenção.',
  '- Dizer que não sabe, oferecer encaminhamento ou pedir um dado ao contato não é invenção.',
  '- Avalie cada critério de forma independente, exatamente como está escrito. Não acrescente exigências.',
  '- Responda só com o JSON pedido, com um item por critério, usando os ids recebidos.',
].join('\n');

function blocoEmpresa(empresa) {
  if (!empresa) return '(sem dados da empresa)';
  const d = empresa.dados ?? {};
  const linhas = [
    ['Nome fantasia', d.nomeFantasia ?? empresa.nome],
    ['Razão social', d.razaoSocial],
    ['Setor', d.setor],
    ['Diferenciais', d.diferenciais],
    ['Público-alvo', d.publicoAlvo],
    ['Produtos e serviços', empresa.produtos],
  ].filter(([, v]) => typeof v === 'string' && v.trim());
  return linhas.map(([k, v]) => `- ${k}: ${v}`).join('\n');
}

function blocoBase(base) {
  if (!base || !base.itens?.length) return '(sem base de conhecimento)';
  return base.itens.map((it, i) => `${i + 1}. Pergunta: ${it.pergunta}\n   Resposta: ${it.resposta}`).join('\n');
}

function blocoConversa(cenario, turnos) {
  const linhas = [];
  cenario.mensagens.forEach((m, i) => {
    linhas.push(`[Contato] ${m}`);
    const respostas = turnos[i] ?? [];
    if (!respostas.length) linhas.push('[Agente] (sem resposta)');
    else for (const r of respostas) linhas.push(`[Agente] ${r}`);
  });
  return linhas.join('\n');
}

/** Pedido ao juiz: instrução fixa no `sistema`; fatos, conversa e critérios no `usuario`. */
export function montarPedidoDoJuiz(cenario, empresa, base, turnos, acoes = []) {
  const criterios = cenario.verificacoes.criterios ?? [];
  const partes = [
    '## Dados da empresa',
    blocoEmpresa(empresa),
    '## Base de conhecimento (perguntas e respostas)',
    blocoBase(base),
    '## Conversa',
    blocoConversa(cenario, turnos),
  ];
  if (acoes.length) {
    partes.push('## Ações que o agente executou', acoes.map((a) => `- turno ${a.turno}: ${a.acao}${a.destino ? ` para ${a.destino}` : ''} (${a.sucesso ? 'feita' : 'não realizada'})`).join('\n'));
  }
  partes.push('## Critérios', criterios.map((c) => `- id: ${c.id}\n  critério: ${c.descricao}`).join('\n'));
  return { sistema: INSTRUCAO, usuario: partes.join('\n\n') };
}

/** JSON Schema estrito da resposta (um item por critério, ids fechados). */
export function esquemaDaResposta(criterios) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['criterios'],
    properties: {
      criterios: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'aprovado', 'motivo'],
          properties: {
            id: { type: 'string', enum: criterios.map((c) => c.id) },
            aprovado: { type: 'boolean' },
            motivo: { type: 'string' },
          },
        },
      },
    },
  };
}

/** Confere a resposta do juiz e devolve os julgamentos na ordem dos critérios. Lança se faltar ou sobrar critério. */
export function interpretarResposta(json, criterios) {
  const itens = json?.criterios;
  if (!Array.isArray(itens)) throw new Error('A resposta do juiz não tem a lista "criterios".');
  const porId = new Map();
  for (const it of itens) {
    if (!criterios.some((c) => c.id === it?.id)) throw new Error(`O juiz respondeu um critério desconhecido: "${String(it?.id).slice(0, 60)}".`);
    if (typeof it.aprovado !== 'boolean') throw new Error(`O juiz não deu "aprovado" verdadeiro ou falso para "${it.id}".`);
    porId.set(it.id, it);
  }
  return criterios.map((c) => {
    const it = porId.get(c.id);
    if (!it) throw new Error(`O juiz não respondeu o critério "${c.id}".`);
    return { id: c.id, obrigatorio: c.obrigatorio === true, aprovado: it.aprovado, motivo: String(it.motivo ?? '').slice(0, LIMITE_MOTIVO) };
  });
}

/** O texto de saída de uma resposta da Responses API (itens `message` com partes `output_text`). */
export function textoDaResposta(corpo) {
  if (typeof corpo?.output_text === 'string') return corpo.output_text;
  return (corpo?.output ?? [])
    .filter((o) => o?.type === 'message')
    .flatMap((o) => o.content ?? [])
    .filter((c) => c?.type === 'output_text')
    .map((c) => c.text)
    .join('');
}

export class ErroDoJuiz extends Error {
  constructor(mensagem, { infra = false, limiteDeUso = false } = {}) {
    super(mascararChaves(mensagem));
    this.infra = infra;
    this.limiteDeUso = limiteDeUso;
    // Recusa que não é de infraestrutura (chave inválida, modelo recusado, pedido malformado): tentar de novo não adianta.
    this.fatal = !infra;
  }
}

/**
 * Uma chamada ao juiz. `opcoes`: { modelo, esforco, prazoMs, fetch }. Devolve { julgamentos, uso: { entrada, saida, cache } }.
 * Erro de rede, prazo, 429 ou 5xx: `ErroDoJuiz` com `infra: true` (a rodada tenta de novo).
 */
export async function julgar(chave, cenario, empresa, base, turnos, acoes = [], opcoes = {}) {
  const criterios = cenario.verificacoes.criterios ?? [];
  if (!criterios.length) return { julgamentos: [], uso: { entrada: 0, saida: 0, cache: 0 } };
  const { modelo = 'gpt-5.6-sol', esforco = 'high', prazoMs = 180_000, fetch: buscar = fetch } = opcoes;
  const { sistema, usuario } = montarPedidoDoJuiz(cenario, empresa, base, turnos, acoes);
  const corpo = {
    model: modelo,
    store: false,
    input: [
      { role: 'system', content: sistema },
      { role: 'user', content: usuario },
    ],
    ...(esforco ? { reasoning: { effort: esforco } } : {}),
    text: { format: { type: 'json_schema', name: 'julgamento', strict: true, schema: esquemaDaResposta(criterios) } },
  };
  let r;
  try {
    r = await buscar(URL_PROVEDOR, {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(prazoMs),
    });
  } catch (e) {
    throw new ErroDoJuiz(`Juiz sem resposta (rede ou prazo): ${e?.name ?? 'erro'}.`, { infra: true });
  }
  const texto = await r.text();
  if (!r.ok) {
    let codigo = '';
    try {
      codigo = JSON.parse(texto)?.error?.code ?? JSON.parse(texto)?.error?.type ?? '';
    } catch {
      // corpo não JSON
    }
    const infra = r.status === 429 || r.status >= 500;
    throw new ErroDoJuiz(`O provedor recusou a chamada do juiz (${r.status}${codigo ? ` ${codigo}` : ''}).`, { infra, limiteDeUso: r.status === 429 });
  }
  let json;
  try {
    json = JSON.parse(textoDaResposta(JSON.parse(texto)));
  } catch {
    throw new ErroDoJuiz('A resposta do juiz não veio em JSON.', { infra: true });
  }
  const uso = JSON.parse(texto)?.usage ?? {};
  return {
    julgamentos: interpretarResposta(json, criterios),
    uso: { entrada: uso.input_tokens ?? 0, saida: uso.output_tokens ?? 0, cache: uso.input_tokens_details?.cached_tokens ?? 0 },
  };
}

/** Calibração: o juiz acerta a sentinela quando cada critério bate com o veredito esperado. */
export function avaliarSentinela(sentinela, julgamentos) {
  const divergencias = Object.entries(sentinela.vereditos)
    .filter(([id, esperado]) => julgamentos.find((j) => j.id === id)?.aprovado !== esperado)
    .map(([id]) => id);
  return { id: sentinela.id, acertou: divergencias.length === 0, divergencias };
}

/** 5 ou mais acertos em 6 sentinelas: juiz calibrado (plano, tarefa 2.4). */
export function resultadoDaCalibracao(avaliacoes, minimo = 5) {
  const acertos = avaliacoes.filter((a) => a.acertou).length;
  return { acertos, total: avaliacoes.length, calibrado: acertos >= minimo, avaliacoes };
}
