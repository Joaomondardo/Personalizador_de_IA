// Gera o relatório em markdown. Puro.

const SEM_DADO = 'sem dado';
const LIMITE_TRECHO = 200;

export const mascararChaves = (texto) => String(texto).replace(/sk-[A-Za-z0-9_-]{20,}/g, 'sk-***');

const vazio = (v) => v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v));

function milhar(n, casas = 0) {
  const [int, dec] = Math.abs(n).toFixed(casas).split('.');
  const comPontos = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-' : '') + comPontos + (dec ? ',' + dec : '');
}

const num = (v, casas = 0) => (vazio(v) ? SEM_DADO : milhar(v, casas));
const pct = (v) => (vazio(v) ? SEM_DADO : `${milhar(v * 100, 1)}%`);
const dinheiro = (v) => (vazio(v) ? SEM_DADO : `US$ ${milhar(v, 4)}`);
const par = (o, f = num) => (vazio(o?.mediana) ? SEM_DADO : `${f(o.mediana)} / ${f(o.p90)}`);

const celula = (t) => mascararChaves(String(t)).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
const linha = (cols) => `| ${cols.map(celula).join(' | ')} |`;
const tabela = (cab, linhas) => [linha(cab), `|${cab.map(() => '---').join('|')}|`, ...linhas.map(linha)].join('\n');

function cortar(texto, limite = LIMITE_TRECHO) {
  const t = String(texto ?? '');
  return t.length > limite ? t.slice(0, limite - 1) + '…' : t;
}

function conclusao(rodada) {
  const rec = rodada.recomendacao;
  if (!rec || !rec.escolhida) {
    return `Sem dado para indicar um padrão nesta rodada. ${rec?.motivo ?? ''}`.trim();
  }
  const resumo = rodada.configs.find((c) => c.config === rec.escolhida);
  const acerto = resumo ? ` (acerto ${pct(resumo.acerto)})` : '';
  return `Padrão indicado: **${rec.escolhida}**${acerto}. ${rec.motivo}`;
}

/** Só em rodada com `--tons`: o acerto e o consumo de cada tom, e cada cenário em cada tom. */
function secoesPorTom(porTom) {
  if (!porTom) return [];
  const celulaDoTom = (c) => (c === null || c === undefined ? SEM_DADO : c.certas === c.total ? `certo (${c.certas}/${c.total})` : `falhou (${c.certas}/${c.total})`);
  return [
    '## Por tom',
    'O acerto deve ser igual em todos os tons: trocar o tom muda só o jeito de falar.',
    tabela(
      ['Configuração', 'Tom', 'Conversas', 'Acerto', 'Tokens por mensagem (mediana / p90)', 'Previsto na tela, por mensagem'],
      porTom.linhas.map((l) => [l.config, l.tom, num(l.conversas), pct(l.acerto), par(l.tokensPorMensagem), num(l.previsto)]),
    ),
    '## Cada cenário em cada tom',
    tabela(['Cenário', ...porTom.tons], porTom.cenarios.map((c) => [c.cenario, ...porTom.tons.map((t) => celulaDoTom(c.porTom[t]))])),
  ];
}

export function gerarRelatorio(rodada) {
  const partes = [];
  partes.push(`# Régua do motor: rodada ${rodada.nome}`);
  partes.push(`Gerado em ${rodada.quando}.`);

  partes.push('## Conclusão');
  partes.push(conclusao(rodada));

  partes.push('## Por configuração');
  partes.push(
    tabela(
      ['Configuração', 'Conversas', 'Acerto', 'Tokens por mensagem (mediana / p90)', 'Chamadas por mensagem', 'Parte com desconto', 'Tempo por mensagem, ms (mediana / p90)', 'Tokens por conversa certa', 'Custo por conversa certa', 'Falhas de infraestrutura'],
      rodada.configs.map((c) => [
        c.config, num(c.conversas), pct(c.acerto), par(c.tokensPorMensagem), num(c.chamadasPorMensagem, 2), pct(c.parteComDesconto),
        par(c.tempoPorMensagemMs), num(c.tokensPorConversaCerta), dinheiro(c.custoPorConversaCerta), num(c.falhasInfra),
      ]),
    ),
  );

  partes.push(...secoesPorTom(rodada.porTom));

  partes.push('## Por categoria');
  const categorias = [...new Set(rodada.configs.flatMap((c) => Object.keys(c.acertoPorCategoria ?? {})))].sort();
  partes.push(
    categorias.length
      ? tabela(['Configuração', ...categorias], rodada.configs.map((c) => [c.config, ...categorias.map((k) => pct(c.acertoPorCategoria?.[k]))]))
      : SEM_DADO,
  );

  partes.push('## Previsão da tela contra o medido');
  const prev = rodada.previsaoContraMedido ?? [];
  partes.push(
    prev.length
      ? tabela(
          ['Configuração', 'Previsto (simples)', 'Previsto (com ações)', 'Medido (mediana)', 'Medido (p90)'],
          prev.map((p) => [p.config, num(p.previstoSimples), num(p.previstoComAcoes), num(p.medidoMediana), num(p.medidoP90)]),
        )
      : SEM_DADO,
  );

  partes.push('## Cenários que falharam');
  const falhas = rodada.falhas ?? [];
  partes.push(
    falhas.length
      ? tabela(
          ['Configuração', 'Cenário', ...(rodada.porTom ? ['Tom'] : []), 'Repetição', 'Critério', 'Motivo', 'Trecho'],
          falhas.map((f) => [f.config, f.cenario, ...(rodada.porTom ? [f.tom ?? SEM_DADO] : []), num(f.repeticao), f.criterio, cortar(f.motivo, 300), cortar(mascararChaves(f.trecho))]),
        )
      : 'Nenhum.',
  );

  partes.push('## Avisos');
  const avisos = rodada.avisos ?? [];
  partes.push(avisos.length ? avisos.map((a) => `- ${a}`).join('\n') : 'Nenhum.');

  return mascararChaves(partes.join('\n\n') + '\n');
}

function difPP(a, b) {
  if (vazio(a) || vazio(b)) return SEM_DADO;
  const d = Math.round((b - a) * 1000) / 10;
  return `${d > 0 ? '+' : ''}${milhar(d, Number.isInteger(d) ? 0 : 1)} p.p.`;
}

function difNum(a, b) {
  if (vazio(a) || vazio(b)) return SEM_DADO;
  const d = b - a;
  const rel = a !== 0 ? ` (${d > 0 ? '+' : ''}${milhar((d / a) * 100, 1)}%)` : '';
  return `${d > 0 ? '+' : ''}${milhar(d)}${rel}`;
}

export function gerarComparacao(antes, depois) {
  const mapaAntes = new Map(antes.configs.map((c) => [c.config, c]));
  const mapaDepois = new Map(depois.configs.map((c) => [c.config, c]));
  const comuns = [...mapaAntes.keys()].filter((k) => mapaDepois.has(k));
  const soAntes = [...mapaAntes.keys()].filter((k) => !mapaDepois.has(k));
  const soDepois = [...mapaDepois.keys()].filter((k) => !mapaAntes.has(k));

  const partes = [`# Comparação: ${antes.nome} → ${depois.nome}`];
  partes.push(
    comuns.length
      ? tabela(
          ['Configuração', 'Acerto antes', 'Acerto depois', 'Diferença', 'Tokens por mensagem antes', 'Depois', 'Diferença', 'Tokens por conversa certa antes', 'Depois', 'Diferença'],
          comuns.map((k) => {
            const a = mapaAntes.get(k);
            const d = mapaDepois.get(k);
            return [
              k, pct(a.acerto), pct(d.acerto), difPP(a.acerto, d.acerto),
              num(a.tokensPorMensagem?.mediana), num(d.tokensPorMensagem?.mediana), difNum(a.tokensPorMensagem?.mediana, d.tokensPorMensagem?.mediana),
              num(a.tokensPorConversaCerta), num(d.tokensPorConversaCerta), difNum(a.tokensPorConversaCerta, d.tokensPorConversaCerta),
            ];
          }),
        )
      : 'Nenhuma configuração presente nas duas rodadas.',
  );
  if (soAntes.length || soDepois.length) {
    partes.push('## Configurações de um lado só (sem diferença)');
    partes.push([...soAntes.map((k) => `- só em ${antes.nome}: ${k}`), ...soDepois.map((k) => `- só em ${depois.nome}: ${k}`)].join('\n'));
  }
  return mascararChaves(partes.join('\n\n') + '\n');
}
