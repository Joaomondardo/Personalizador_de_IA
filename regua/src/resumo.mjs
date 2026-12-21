// Do resultado bruto (linhas de execucoes.jsonl) ao que o relatório precisa. Puro.
import { agregar, mediana } from './metricas.mjs';
import { modeloDaConfig, recomendar } from './recomendacao.mjs';
import { chaveDoItem } from './rodada.mjs';
import { resumirPorTom } from './tons.mjs';

const chave = (r) => chaveDoItem(r.config, r.cenario, r.repeticao, r.tom);

/** Fica a última linha de cada item (a retomada pode ter gravado uma falha de infraestrutura e depois o acerto). */
export function ultimosRegistros(registros) {
  const m = new Map();
  for (const r of registros) m.set(chave(r), r);
  return [...m.values()];
}

/** Lê o jsonl (texto) e ignora linha quebrada no fim (rodada interrompida no meio da gravação). */
export function lerJsonl(texto) {
  const saida = [];
  for (const linha of String(texto ?? '').split(/\r?\n/)) {
    if (!linha.trim()) continue;
    try {
      saida.push(JSON.parse(linha));
    } catch {
      // linha incompleta: o item é rodado de novo na retomada
    }
  }
  return saida;
}

/**
 * `opcoes`: { nome, quando, modo, precos: { [modelo]: preco | null } | null, temJuiz, avisosExtras }.
 * Devolve { rodada (entrada de gerarRelatorio), configs }.
 */
export function montarResumo(registrosBrutos, opcoes) {
  const registros = ultimosRegistros(registrosBrutos);
  const porConfig = new Map();
  for (const r of registros) {
    if (!porConfig.has(r.config)) porConfig.set(r.config, []);
    porConfig.get(r.config).push(r);
  }

  const semPreco = new Set();
  const configs = [...porConfig.entries()].map(([config, lista]) => {
    const preco = opcoes.precos?.[modeloDaConfig(config)] ?? null;
    if (!preco) semPreco.add(config);
    const execucoes = lista.flatMap((r) => (r.execucoes ?? []).map((e) => ({ ...e, config })));
    const conversas = lista.map((r) => ({ config, cenario: r.cenario, categoria: r.categoria, repeticao: r.repeticao, certa: Boolean(r.certa), falhaInfra: Boolean(r.falhaInfra) }));
    return agregar(execucoes, conversas, preco);
  });
  configs.sort((a, b) => a.config.localeCompare(b.config));

  const previsaoContraMedido = configs.map((c) => {
    const lista = porConfig.get(c.config);
    const simples = lista.map((r) => r.previsao?.simples).filter((n) => typeof n === 'number');
    const comAcoes = lista.map((r) => r.previsao?.comAcoes).filter((n) => typeof n === 'number');
    return { config: c.config, previstoSimples: mediana(simples), previstoComAcoes: mediana(comAcoes), medidoMediana: c.tokensPorMensagem.mediana, medidoP90: c.tokensPorMensagem.p90 };
  });

  const porTom = resumirPorTom(registros);
  const falhas = [];
  for (const r of registros) {
    const tom = r.tom ? { tom: r.tom } : {};
    if (r.falhaInfra) {
      falhas.push({ config: r.config, cenario: r.cenario, ...tom, repeticao: r.repeticao, criterio: 'infraestrutura', motivo: r.erro ?? 'falha de infraestrutura depois das novas tentativas', trecho: '' });
      continue;
    }
    const ultimaFala = [...(r.turnos ?? [])].reverse().find((t) => t.length) ?? [];
    const trecho = ultimaFala.join(' / ');
    for (const v of r.verificacoes ?? []) if (!v.aprovada) falhas.push({ config: r.config, cenario: r.cenario, ...tom, repeticao: r.repeticao, criterio: `${v.id}${v.obrigatoria ? '' : ' (não obrigatória)'}`, motivo: v.detalhe, trecho });
    for (const j of r.julgamentos ?? []) if (!j.aprovado) falhas.push({ config: r.config, cenario: r.cenario, ...tom, repeticao: r.repeticao, criterio: `${j.id}${j.obrigatorio ? '' : ' (não obrigatório)'}`, motivo: j.motivo ?? 'reprovado pelo juiz', trecho });
  }

  const recomendacao =
    opcoes.modo === 'demonstracao'
      ? { escolhida: null, motivo: 'Rodada em modo demonstração: sem indicação de padrão (as respostas são simuladas).', candidatas: [], comparavelEntreModelos: false }
      : porTom
        ? { escolhida: null, motivo: 'Rodada de tons: compara o mesmo agente falando de jeitos diferentes, com poucos cenários. Não indica modelo.', candidatas: [], comparavelEntreModelos: false }
        : recomendar(configs);
  const avisos = [];
  if (opcoes.modo === 'demonstracao') avisos.push('Rodada em modo demonstração: as respostas são simuladas pelo motor, então o acerto não significa nada. O nome da configuração é o da grade, mas o modelo usado foi o de demonstração. Serve só para provar o encanamento (montagem, consumo lido de token_audits, ações, relatório).');
  if (!opcoes.temJuiz) avisos.push('Sem juiz nesta rodada: os critérios do juiz não foram avaliados; o acerto conta só as regras fixas.');
  if (semPreco.size) avisos.push(`Sem preço para: ${[...semPreco].join(', ')}. Custo por conversa certa fica "sem dado" e a comparação entre modelos diferentes depende de preço.`);
  avisos.push(...(opcoes.avisosExtras ?? []));

  return {
    configs,
    porTom,
    rodada: { nome: opcoes.nome, quando: opcoes.quando, configs, porTom, recomendacao, previsaoContraMedido, falhas, avisos },
  };
}
