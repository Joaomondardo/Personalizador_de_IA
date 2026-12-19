// Pré-voo (plano, tarefa 3.1): uma chamada mínima ao provedor por combinação de modelo e esforço da grade, antes da rodada.
// Combinação que o provedor recusa (modelo inexistente ou sem acesso, esforço não aceito) sai da grade, com o motivo no relatório.
// Chave recusada ou cota esgotada param tudo: não são recusa do modelo. Falha passageira que não passa deixa o pré-voo
// inconclusivo (lança), porque tirar da grade um modelo bom por causa de uma queda seria pior que não rodar.
import { mascararChaves } from './relatorio.mjs';
import { URL_PROVEDOR, ErroDoJuiz } from './juiz.mjs';
import { nomeDaConfig } from './rodada.mjs';

const LIMITE_MOTIVO = 200;
const esperar = (ms) => (ms > 0 ? new Promise((ok) => setTimeout(ok, ms)) : Promise.resolve());

function erroDoCorpo(texto) {
  try {
    const e = JSON.parse(texto)?.error ?? {};
    return { codigo: e.code ?? e.type ?? '', mensagem: typeof e.message === 'string' ? e.message : '' };
  } catch {
    return { codigo: '', mensagem: '' };
  }
}

/** Uma chamada. Devolve { aceita: true } ou { aceita: false, motivo }; lança ErroDoJuiz em infraestrutura (infra) ou recusa geral (fatal). */
async function testarConfig(chave, config, buscar, prazoMs) {
  const corpo = {
    model: config.modelo,
    store: false,
    input: [{ role: 'user', content: 'Responda só: ok' }],
    max_output_tokens: 256,
    ...(config.esforco ? { reasoning: { effort: config.esforco } } : {}),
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
    throw new ErroDoJuiz(`Pré-voo de ${nomeDaConfig(config)} sem resposta (rede ou prazo): ${e?.name ?? 'erro'}.`, { infra: true });
  }
  if (r.ok) return { aceita: true };
  const { codigo, mensagem } = erroDoCorpo(await r.text());
  const rotulo = `${r.status}${codigo ? ` ${codigo}` : ''}`;
  if (r.status === 401) throw new ErroDoJuiz(`O provedor recusou a chave no pré-voo (${rotulo}).`);
  if (r.status === 429 && codigo === 'insufficient_quota') throw new ErroDoJuiz(`Cota do provedor esgotada no pré-voo (${rotulo}).`, { limiteDeUso: true });
  if (r.status === 429 || r.status >= 500) throw new ErroDoJuiz(`Pré-voo de ${nomeDaConfig(config)}: falha passageira do provedor (${rotulo}).`, { infra: true, limiteDeUso: r.status === 429 });
  const motivo = mascararChaves(`${rotulo}${mensagem ? `: ${mensagem}` : ''}`).slice(0, LIMITE_MOTIVO);
  return { aceita: false, motivo };
}

/**
 * Testa cada configuração `{ modelo, esforco }` com uma chamada mínima. `opcoes`: { fetch, esperas = [5000, 20000], prazoMs }.
 * Devolve { aceitas: config[], recusadas: [{ modelo, esforco, motivo }] }.
 */
export async function preVoo(chave, configs, { fetch: buscar = fetch, esperas = [5000, 20000], prazoMs = 120_000 } = {}) {
  const aceitas = [];
  const recusadas = [];
  for (const config of configs) {
    for (let tentativa = 0; ; tentativa++) {
      try {
        const r = await testarConfig(chave, config, buscar, prazoMs);
        if (r.aceita) aceitas.push(config);
        else recusadas.push({ modelo: config.modelo, esforco: config.esforco ?? null, motivo: r.motivo });
        break;
      } catch (e) {
        if (!e.infra) throw e;
        if (tentativa >= esperas.length) {
          throw new ErroDoJuiz(`Pré-voo inconclusivo: ${nomeDaConfig(config)} falhou ${tentativa + 1} vezes por falha passageira (${e.message}). A rodada não começou; tente de novo mais tarde.`, { infra: true, limiteDeUso: e.limiteDeUso });
        }
        await esperar(esperas[tentativa]);
      }
    }
  }
  return { aceitas, recusadas };
}

/** Uma linha de aviso do relatório por combinação recusada. */
export function avisosDoPreVoo({ recusadas }) {
  return recusadas.map((x) => `Fora da grade pelo pré-voo: ${nomeDaConfig(x)}. O provedor recusou: ${x.motivo}`);
}
