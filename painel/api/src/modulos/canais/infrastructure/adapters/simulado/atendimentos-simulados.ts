import type { AtendimentoCanal, FiltroAtendimentos } from '../../../domain/canal';

const HORA = 3_600_000;
const DIA = 24 * HORA;
/** Quantos dias de atendimentos fictícios existem: cobre o mês atual e o anterior. */
const DIAS = 63;
const POR_DIA = 20;
const ABERTOS = 4;
/** 11:00 UTC = 08:00 em Brasília. */
const ABERTURA_UTC = 11 * HORA;
const EQUIPES = ['demo-equipe-comercial', 'demo-equipe-suporte', 'demo-equipe-financeiro'];
const ATENDENTES = [null, 'demo-atendente-ana', null, 'demo-atendente-bruno'];
const CANAIS = ['demo-canal-principal', 'demo-canal-vendas'];

/** Número estável de 0 a 996 para cada atendimento: a mesma data dá sempre o mesmo resultado. */
const sorteio = (dia: number, i: number): number => ((dia * 31 + i * 17) * 7919) % 997;

/**
 * Atendimentos fictícios da demonstração, em ordem de criação: 20 por dia, das 08h às 18h de Brasília, com os 4 mais novos ainda abertos (a
 * qualquer hora). Ids das equipes e dos atendentes são os do catálogo simulado. Sem contato, telefone nem texto.
 */
export function atendimentosSimulados(filtro: FiltroAtendimentos, agora: Date): AtendimentoCanal[] {
  const hoje = Math.floor(agora.getTime() / DIA);
  const criados: Array<{ dia: number; i: number; n: number; criado: number }> = [];
  for (let dia = hoje - DIAS; dia <= hoje; dia++) {
    for (let i = 0; i < POR_DIA; i++) {
      const n = sorteio(dia, i);
      const criado = dia * DIA + ABERTURA_UTC + i * (HORA / 2) + n * 1000;
      if (criado > agora.getTime()) break;
      criados.push({ dia, i, n, criado });
    }
  }
  const atendimentos = criados.map(({ dia, i, n, criado }, posicao): AtendimentoCanal => {
    const aberto = posicao >= criados.length - ABERTOS;
    const fim = Math.min(criado + (5 + (n % 55)) * 60_000, agora.getTime());
    const atendenteId = ATENDENTES[i % ATENDENTES.length]!;
    return {
      id: `demo-atendimento-${dia}-${i}`,
      status: !aberto ? 'COMPLETED' : atendenteId ? 'IN_PROGRESS' : 'PENDING',
      tipo: 'INDIVIDUAL',
      origem: n % 10 === 0 ? 'Empresa' : 'Contato',
      equipeId: EQUIPES[n % EQUIPES.length]!,
      atendenteId,
      canalId: CANAIS[n % CANAIS.length]!,
      comRobo: n % 5 !== 0,
      criadoEm: new Date(criado),
      inicioEm: new Date(criado),
      fimEm: aberto ? null : new Date(fim),
      primeiraRespostaEm: atendenteId ? new Date(Math.min(criado + (1 + (n % 4)) * 60_000, agora.getTime())) : null,
      ultimaInteracaoEm: new Date(aberto ? criado : fim),
      naoLidas: aberto ? 1 + (n % 3) : 0,
    };
  });
  return atendimentos.filter(
    (a) => (!filtro.status || a.status === filtro.status) && (!filtro.criadoDe || a.criadoEm > filtro.criadoDe) && (!filtro.criadoAte || a.criadoEm < filtro.criadoAte),
  );
}
