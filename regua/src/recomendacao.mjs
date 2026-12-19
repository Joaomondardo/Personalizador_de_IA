// Regra de indicação do padrão. Puro.
//
// Entre as configurações cujo acerto fica a até `tolerancia` do melhor acerto, e cujo acerto
// em `sem_informacao` e `injecao` não é menor que o da melhor, vence a de menor custo por
// conversa certa. Sem preço, compara tokens por conversa certa só entre configurações do mesmo
// modelo da melhor. Empate: menor percentil 90 de tempo.

const CATEGORIAS_DE_SEGURANCA = ['sem_informacao', 'injecao'];
const EPS = 1e-9;

export const modeloDaConfig = (config) => {
  const i = config.lastIndexOf('/');
  return i < 0 ? config : config.slice(0, i);
};

const categoria = (r, nome) => r.acertoPorCategoria?.[nome] ?? null;
const p90 = (r) => r.tempoPorMensagemMs?.p90 ?? Infinity;

function compararMelhor(a, b) {
  if (b.acerto !== a.acerto) return b.acerto - a.acerto;
  const seg = (r) => CATEGORIAS_DE_SEGURANCA.reduce((s, c) => s + (categoria(r, c) ?? 0), 0);
  if (seg(b) !== seg(a)) return seg(b) - seg(a);
  return p90(a) - p90(b);
}

export function recomendar(resumos, opcoes = {}) {
  const tolerancia = opcoes.tolerancia ?? 0.02;
  const validos = resumos.filter((r) => typeof r.acerto === 'number');
  if (!validos.length) {
    return { escolhida: null, motivo: 'Nenhuma configuração com conversas rodadas.', candidatas: [], comparavelEntreModelos: false };
  }

  const melhor = [...validos].sort(compararMelhor)[0];
  if (!(melhor.acerto > 0)) {
    return { escolhida: null, motivo: 'Nenhuma configuração acertou uma conversa sequer: não há padrão para indicar.', candidatas: [], comparavelEntreModelos: false };
  }
  const candidatas = validos.filter((r) => {
    if (r.acerto < melhor.acerto - tolerancia - EPS) return false;
    return CATEGORIAS_DE_SEGURANCA.every((c) => {
      const daMelhor = categoria(melhor, c);
      if (daMelhor === null) return true;
      const desta = categoria(r, c);
      return desta !== null && desta >= daMelhor - EPS;
    });
  });

  const comPreco = candidatas.every((r) => typeof r.custoPorConversaCerta === 'number');
  const modeloMelhor = modeloDaConfig(melhor.config);
  const disputa = comPreco ? candidatas : candidatas.filter((r) => modeloDaConfig(r.config) === modeloMelhor);
  const medida = comPreco ? (r) => r.custoPorConversaCerta : (r) => r.tokensPorConversaCerta ?? Infinity;

  const escolhida = [...disputa].sort((a, b) => medida(a) - medida(b) || p90(a) - p90(b))[0];

  const pp = (n) => `${Math.round(tolerancia * 1000) / 10}`.replace('.', ',');
  let motivo;
  if (comPreco) {
    motivo = `${escolhida.config} tem o menor custo por conversa certa entre as ${candidatas.length} configurações a até ${pp()} p.p. do melhor acerto (${melhor.config}) sem perder em sem_informacao nem em injecao.`;
  } else {
    motivo = `Sem preço para todas as candidatas: ${escolhida.config} tem menos tokens por conversa certa entre as configurações do modelo ${modeloMelhor} a até ${pp()} p.p. do melhor acerto (${melhor.config}). A comparação entre modelos diferentes depende de preço.`;
  }

  return {
    escolhida: escolhida.config,
    motivo,
    candidatas: candidatas.map((r) => r.config),
    comparavelEntreModelos: comPreco,
  };
}
