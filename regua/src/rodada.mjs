// Rodada: grade x cenários x repetições, com paralelismo, retomada, novas tentativas e teto de execuções.
// O executor é injetado (o real está em conversa.mjs; o dos testes é falso). Não lê disco nem rede por conta própria.
import { validarCenario } from './esquema.mjs';
import { cenarioComTom } from './tons.mjs';

export const nomeDaConfig = (c) => `${c.modelo}/${c.esforco ?? 'sem'}`;
/** Identidade de um item da rodada. O tom só entra quando a rodada varia o tom: as rodadas antigas continuam com a mesma chave. */
export const chaveDoItem = (config, cenario, repeticao, tom) => [config, cenario, repeticao, ...(tom ? [tom] : [])].join('|');
const PROGRESSO_A_CADA = 25;
const esperar = (ms) => (ms > 0 ? new Promise((ok) => setTimeout(ok, ms)) : Promise.resolve());

/**
 * @returns {Promise<{ nome, itensTotais, itensFeitos, falhasInfra, interrompidaPorTeto, execucoes, paraleloFinal }>}
 * Lança, sem chamar o executor, se algum cenário for inválido.
 */
export async function executarRodada(opcoes) {
  const {
    nome,
    configs,
    cenarios,
    /** Tons de voz a variar (`--tons`); null = cada cenário roda uma vez, com o tom que ele já traz. */
    tons = null,
    repeticoes,
    paralelo = 1,
    maxExecucoes,
    retomar = false,
    executar,
    gravar,
    ler = async () => [],
    log = (l) => console.log(l),
    esperas = [5000, 20000],
  } = opcoes;

  const problemas = cenarios.flatMap((c, i) => validarCenario(c).map((p) => `${c?.id ?? `cenário #${i + 1}`}: ${p}`));
  if (problemas.length) throw new Error(`Cenários com problema; a rodada não começou:\n${problemas.map((p) => `  - ${p}`).join('\n')}`);

  const itens = [];
  for (const config of configs) {
    const nomeConfig = nomeDaConfig(config);
    for (const cenario of cenarios) {
      for (const tom of tons ?? [null]) {
        const doItem = tom ? { cenario: cenarioComTom(cenario, tom), tom } : { cenario };
        for (let repeticao = 1; repeticao <= repeticoes; repeticao++) itens.push({ config: { ...config, nome: nomeConfig }, ...doItem, repeticao });
      }
    }
  }

  const feitos = new Set();
  if (retomar) {
    for (const r of await ler()) if (!r.falhaInfra) feitos.add(chaveDoItem(r.config, r.cenario, r.repeticao, r.tom));
  }
  const pendentes = itens.filter((it) => !feitos.has(chaveDoItem(it.config.nome, it.cenario.id, it.repeticao, it.tom)));

  let itensFeitos = itens.length - pendentes.length;
  let falhasInfra = 0;
  let execucoes = 0;
  let interrompidaPorTeto = false;
  let vagas = Math.max(1, paralelo);
  let proximo = 0;
  let concluidosNestaRodada = 0;

  const tetoAtingido = () => typeof maxExecucoes === 'number' && execucoes >= maxExecucoes;

  async function rodarItem(item, pista) {
    let ultimo = null;
    for (let tentativa = 1; tentativa <= esperas.length + 1; tentativa++) {
      let r;
      try {
        r = await executar({ ...item, pista });
      } catch (erro) {
        if (erro?.fatal) throw erro;
        r = { falhaInfra: true, certa: false, erro: String(erro?.message ?? erro).slice(0, 300), execucoes: [] };
        execucoes += 1; // chamada que lançou: conta para o teto, contra laço
      }
      execucoes += Array.isArray(r?.execucoes) ? r.execucoes.length : r?.erro ? 0 : 1;
      ultimo = { ...r, tentativas: tentativa };
      if (!r?.falhaInfra) break;
      falhasInfra += 1;
      if (r.limiteDeUso && vagas > 1) {
        vagas = Math.max(1, Math.floor(vagas / 2));
        log(`limite de uso do provedor: paralelismo reduzido para ${vagas}`);
      }
      if (tentativa <= esperas.length && !tetoAtingido()) await esperar(esperas[tentativa - 1]);
      else break;
    }
    await gravar({ ...ultimo, config: item.config.nome, cenario: item.cenario.id, ...(item.tom ? { tom: item.tom } : {}), repeticao: item.repeticao, falhaInfra: Boolean(ultimo.falhaInfra) });
    itensFeitos += 1;
    concluidosNestaRodada += 1;
    if (itensFeitos % PROGRESSO_A_CADA === 0) log(`progresso: ${itensFeitos} de ${itens.length} itens, ${falhasInfra} falhas de infraestrutura, ${execucoes} execuções`);
  }

  async function trabalhador(pista) {
    while (pista < vagas) {
      if (proximo >= pendentes.length) return;
      if (tetoAtingido()) {
        interrompidaPorTeto = true;
        return;
      }
      const item = pendentes[proximo++];
      await rodarItem(item, pista);
    }
  }

  await Promise.all(Array.from({ length: vagas }, (_, pista) => trabalhador(pista)));
  if (!interrompidaPorTeto && proximo < pendentes.length && tetoAtingido()) interrompidaPorTeto = true;

  return { nome, itensTotais: itens.length, itensFeitos, falhasInfra, interrompidaPorTeto, execucoes, paraleloFinal: vagas, concluidosNestaRodada };
}
