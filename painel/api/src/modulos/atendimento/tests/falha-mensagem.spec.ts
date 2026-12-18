import { describe, expect, it } from 'vitest';
import { payloadProcessarSchema, payloadResponderSchema, sufixoReprocesso } from '../domain/atendimento';
import { CODIGOS_FALHA_REPROCESSAVEIS, ehCodigoReprocessavel, motivoDeBloqueio, payloadFalhaSchema } from '../domain/falha-mensagem';
import { listarFalhasSchema, reprocessarLoteSchema } from '../presentation/controllers/falhas-mensagem.controller';

const agora = new Date('2026-12-13T12:00:00Z');
const ha = (h: number) => new Date(agora.getTime() - h * 3_600_000);
const em = (h: number) => new Date(agora.getTime() + h * 3_600_000);
const pendente = { status: 'PENDENTE' as const, criadoEm: ha(1), expiraEm: em(23) };
const agentePublicado = { status: 'PUBLICADO', versaoPublicadaId: 'v1', webhookGeradoEm: ha(5) };

describe('falhas de mensagem: domínio', () => {
  it('só erro do provedor, tempo esgotado e erro interno são reprocessáveis', () => {
    expect([...CODIGOS_FALHA_REPROCESSAVEIS]).toEqual(['erro_provedor', 'tempo_esgotado', 'erro_interno']);
    for (const c of CODIGOS_FALHA_REPROCESSAVEIS) expect(ehCodigoReprocessavel(c)).toBe(true);
    for (const c of ['limite_iteracoes', 'teto_tokens', '', null, undefined]) expect(ehCodigoReprocessavel(c)).toBe(false);
  });

  it('sufixo do reprocesso: a primeira tentativa não muda a chave; as seguintes ganham :r<n>', () => {
    expect(sufixoReprocesso(undefined)).toBe('');
    expect(sufixoReprocesso(1)).toBe(':r1');
    expect(sufixoReprocesso(12)).toBe(':r12');
  });

  it('motivo de bloqueio: cada recusa tem a sua condição e a ordem é estado, agente, webhook', () => {
    expect(motivoDeBloqueio(pendente, agentePublicado, agora)).toBeNull();
    expect(motivoDeBloqueio({ ...pendente, status: 'REPROCESSANDO' }, agentePublicado, agora)).toBe('FALHA_JA_TRATADA');
    expect(motivoDeBloqueio({ ...pendente, status: 'REPROCESSADA' }, agentePublicado, agora)).toBe('FALHA_JA_TRATADA');
    expect(motivoDeBloqueio({ ...pendente, status: 'DESCARTADA' }, agentePublicado, agora)).toBe('FALHA_JA_TRATADA');
    expect(motivoDeBloqueio({ ...pendente, status: 'EXPIRADA' }, agentePublicado, agora)).toBe('FALHA_EXPIRADA');
    // Pendente que passou das 24 h e a limpeza ainda não rodou.
    expect(motivoDeBloqueio({ ...pendente, expiraEm: ha(0.1) }, agentePublicado, agora)).toBe('FALHA_EXPIRADA');
    expect(motivoDeBloqueio(pendente, null, agora)).toBe('AGENTE_NAO_PUBLICADO');
    expect(motivoDeBloqueio(pendente, { ...agentePublicado, status: 'RASCUNHO' }, agora)).toBe('AGENTE_NAO_PUBLICADO');
    expect(motivoDeBloqueio(pendente, { ...agentePublicado, status: 'ARQUIVADO' }, agora)).toBe('AGENTE_NAO_PUBLICADO');
    expect(motivoDeBloqueio(pendente, { ...agentePublicado, versaoPublicadaId: null }, agora)).toBe('AGENTE_NAO_PUBLICADO');
    // Webhook revogado (sem data) ou gerado de novo depois da falha.
    expect(motivoDeBloqueio(pendente, { ...agentePublicado, webhookGeradoEm: null }, agora)).toBe('WEBHOOK_TROCADO');
    expect(motivoDeBloqueio(pendente, { ...agentePublicado, webhookGeradoEm: ha(0.5) }, agora)).toBe('WEBHOOK_TROCADO');
  });

  it('o conteúdo cifrado é só {mensagem, contato, recebidoEm}', () => {
    const ok = { mensagem: { id: 'm1', texto: 'oi', tipo: 'texto' }, contato: { id: 'c', nome: 'Ana', telefone: '+55' }, recebidoEm: agora.toISOString() };
    expect(payloadFalhaSchema.safeParse(ok).success).toBe(true);
    expect(Object.keys(payloadFalhaSchema.parse({ ...ok, extra: 'x' })).sort()).toEqual(['contato', 'mensagem', 'recebidoEm']);
    expect(payloadFalhaSchema.safeParse({ mensagem: ok.mensagem }).success).toBe(false);
  });

  it('tentativaReprocesso é opcional e inteira nos payloads da cadeia', () => {
    const base = { canalTipo: 'simulado', agenteId: '7a317710-9134-4262-8bd7-eb128ac6e8f3', conversaId: 'c', contato: { id: 'c', nome: 'A' }, mensagem: { id: 'm', texto: 't', tipo: 'texto' }, recebidoEm: 'x' };
    expect(payloadProcessarSchema.safeParse(base).success).toBe(true);
    expect(payloadProcessarSchema.safeParse({ ...base, tentativaReprocesso: 2 }).success).toBe(true);
    expect(payloadProcessarSchema.safeParse({ ...base, tentativaReprocesso: 0 }).success).toBe(false);
    expect(payloadProcessarSchema.safeParse({ ...base, tentativaReprocesso: 1.5 }).success).toBe(false);
    const resp = { canalTipo: 'simulado', conversaId: 'c', idExterno: 'm', agenteId: base.agenteId, versaoId: base.agenteId, texto: null, atrasoSegundos: 0, categoria: 'falha' };
    expect(payloadResponderSchema.safeParse({ ...resp, tentativaReprocesso: 3 }).success).toBe(true);
  });
});

describe('falhas de mensagem: entradas HTTP', () => {
  const id = '7a317710-9134-4262-8bd7-eb128ac6e8f3';
  it('o lote aceita de 1 a 50 ids uuid, nada além disso', () => {
    expect(reprocessarLoteSchema.safeParse({ ids: [id] }).success).toBe(true);
    expect(reprocessarLoteSchema.safeParse({ ids: Array.from({ length: 50 }, () => id) }).success).toBe(true);
    expect(reprocessarLoteSchema.safeParse({ ids: Array.from({ length: 51 }, () => id) }).success).toBe(false);
    expect(reprocessarLoteSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(reprocessarLoteSchema.safeParse({ ids: ['x'] }).success).toBe(false);
    expect(reprocessarLoteSchema.safeParse({ ids: [id], extra: 1 }).success).toBe(false);
  });

  it('a lista aceita agenteId, status, limite e cursor; status inválido e limite alto são recusados', () => {
    expect(listarFalhasSchema.safeParse({}).success).toBe(true);
    expect(listarFalhasSchema.parse({ agenteId: id, status: 'PENDENTE', limite: '20', cursor: 'abc' })).toEqual({ agenteId: id, status: 'PENDENTE', limite: 20, cursor: 'abc' });
    expect(listarFalhasSchema.safeParse({ status: 'OUTRA' }).success).toBe(false);
    expect(listarFalhasSchema.safeParse({ limite: '101' }).success).toBe(false);
    expect(listarFalhasSchema.safeParse({ tenantId: id }).success).toBe(false);
  });
});
