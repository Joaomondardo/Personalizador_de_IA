import { describe, expect, it } from 'vitest';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { MAXIMO_CARACTERES_AGRUPADOS, MAXIMO_MENSAGENS_AGRUPADAS, type PayloadProcessar, payloadProcessarSchema } from '../domain/atendimento';
import { comTextoDoGrupo, inicioDoGrupo, juntarAnteriores, mensagensDoGrupo, podeRepassar } from '../domain/services/agrupamento';

const T0 = Date.parse('2026-12-19T15:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();

function payload(mudar: Partial<PayloadProcessar> = {}): PayloadProcessar {
  return {
    canalTipo: 'simulado',
    agenteId: '00000000-0000-4000-8000-000000000001',
    conversaId: 'conv-1',
    contato: { id: 'c1', nome: 'Ana' },
    mensagem: { id: 'm3', texto: 'do plano anual', tipo: 'texto' },
    recebidoEm: iso(T0),
    chegouEm: iso(T0),
    ...mudar,
  };
}

const cfg = { tetoMs: 45_000 };

describe('agrupamento de mensagens seguidas (domínio)', () => {
  it('os padrões ficam no ambiente: espera de 12 s depois da última mensagem e teto de 45 s; ambos configuráveis', () => {
    carregarAmbiente(); // lê o .env para process.env
    const padrao = carregarAmbiente({ ...process.env, ATENDIMENTO_ESPERA_AGRUPAR_MS: undefined, ATENDIMENTO_TETO_AGRUPAR_MS: undefined });
    expect(padrao.ATENDIMENTO_ESPERA_AGRUPAR_MS).toBe(12_000);
    expect(padrao.ATENDIMENTO_TETO_AGRUPAR_MS).toBe(45_000);
    const outro = carregarAmbiente({ ...process.env, ATENDIMENTO_ESPERA_AGRUPAR_MS: '0', ATENDIMENTO_TETO_AGRUPAR_MS: '30000' });
    expect([outro.ATENDIMENTO_ESPERA_AGRUPAR_MS, outro.ATENDIMENTO_TETO_AGRUPAR_MS]).toEqual([0, 30_000]);
  });

  it('o payload antigo (sem os campos novos) continua válido; os novos campos são opcionais', () => {
    const antigo = { canalTipo: 'simulado', agenteId: '00000000-0000-4000-8000-000000000001', conversaId: 'c', contato: { id: '', nome: '' }, mensagem: { id: 'm', texto: 'oi', tipo: 'texto' }, recebidoEm: iso(T0) };
    expect(payloadProcessarSchema.safeParse(antigo).success).toBe(true);
    const anteriores = Array.from({ length: MAXIMO_MENSAGENS_AGRUPADAS + 1 }, (_, i) => ({ id: `a${i}`, texto: 'x', recebidoEm: iso(T0) }));
    expect(payloadProcessarSchema.safeParse({ ...antigo, anteriores }).success).toBe(false);
  });

  it('o teto conta da primeira mensagem do grupo; sem `chegouEm` (job antigo) usa o `recebidoEm` do canal', () => {
    expect(inicioDoGrupo(payload())).toBe(T0);
    expect(inicioDoGrupo(payload({ inicioAgrupamento: iso(T0 - 5_000) }))).toBe(T0 - 5_000);
    expect(inicioDoGrupo(payload({ chegouEm: undefined, recebidoEm: iso(T0 - 1_000) }))).toBe(T0 - 1_000);
    expect(podeRepassar(payload(), T0 + 44_999, cfg)).toBe(true);
    expect(podeRepassar(payload(), T0 + 45_000, cfg)).toBe(false);
    expect(podeRepassar(payload({ inicioAgrupamento: iso(T0 - 40_000) }), T0 + 5_000, cfg)).toBe(false);
  });

  it('não repassa: reprocesso, já repassada, sem texto, áudio, teto 0 (desligado) ou grupo cheio', () => {
    const agora = T0 + 1_000;
    expect(podeRepassar(payload({ tentativaReprocesso: 1 }), agora, cfg)).toBe(false);
    expect(podeRepassar(payload({ agrupadaEm: 'm9' }), agora, cfg)).toBe(false);
    expect(podeRepassar(payload({ mensagem: { id: 'm', texto: '   ', tipo: 'texto' } }), agora, cfg)).toBe(false);
    expect(podeRepassar(payload({ mensagem: { id: 'm', texto: 'x', tipo: 'audio' } }), agora, cfg)).toBe(false);
    expect(podeRepassar(payload(), agora, { tetoMs: 0 })).toBe(false);
    const cheio = Array.from({ length: MAXIMO_MENSAGENS_AGRUPADAS - 1 }, (_, i) => ({ id: `a${i}`, texto: 'x', recebidoEm: iso(T0) }));
    expect(podeRepassar(payload({ anteriores: cheio }), agora, cfg)).toBe(false);
    expect(podeRepassar(payload({ anteriores: cheio.slice(1) }), agora, cfg)).toBe(true);
    const grande = [{ id: 'g', texto: 'x'.repeat(MAXIMO_CARACTERES_AGRUPADOS), recebidoEm: iso(T0) }];
    expect(podeRepassar(payload({ anteriores: grande }), agora, cfg)).toBe(false);
  });

  it('junta sem repetir id (retry) e na ordem de chegada', () => {
    const a = { id: 'm1', texto: 'Oi', recebidoEm: iso(T0) };
    const b = { id: 'm2', texto: 'quero saber o preço', recebidoEm: iso(T0 + 2_000) };
    expect(juntarAnteriores([b], [a])).toEqual([a, b]);
    expect(juntarAnteriores([a, b], [a])).toEqual([a, b]);
    // Mesmo instante: vale a ordem em que entraram.
    const c = { id: 'm3', texto: 'c', recebidoEm: iso(T0) };
    expect(juntarAnteriores([a], [c]).map((m) => m.id)).toEqual(['m1', 'm3']);
  });

  it('o texto que vai ao motor é o grupo inteiro, uma mensagem por linha; o id continua o da mais nova', () => {
    const d = payload({ anteriores: [{ id: 'm1', texto: 'Oi', recebidoEm: iso(T0) }, { id: 'm2', texto: 'quero saber o preço', recebidoEm: iso(T0 + 1) }] });
    expect(mensagensDoGrupo(d).map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
    expect(comTextoDoGrupo(d).mensagem).toEqual({ id: 'm3', texto: 'Oi\nquero saber o preço\ndo plano anual', tipo: 'texto' });
    // Sem anteriores, nada muda (o mesmo objeto).
    const sozinha = payload();
    expect(comTextoDoGrupo(sozinha)).toBe(sozinha);
  });
});
