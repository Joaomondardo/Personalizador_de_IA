// PASSO 3 (João, 21/12/2026): saudação vazia (SAU-3) e empresa nunca publicada (EMP-5) bloqueiam só a publicação; o teste segue liberado.
import { describe, expect, it } from 'vitest';
import { validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { configPublicavel } from './fixtures';

const base = (extra: Partial<FatosValidacao> = {}): FatosValidacao => ({
  status: 'RASCUNHO', config: configPublicavel(), pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 1, canalConfigurado: true, testeValido: true, ...extra,
});
const pendencias = (f: FatosValidacao, codigo: string) =>
  validarPublicacao(f).etapas.flatMap((e) => e.pendencias.map((p) => ({ ...p, etapaDaLista: e.id }))).filter((p) => p.codigo === codigo);
const comSaudacao = (saudacao: string) => {
  const c = configPublicavel();
  return { ...c, identidade: { ...c.identidade, saudacao } };
};

describe('SAU-3: saudação vazia', () => {
  it('vazia ou só espaços: pendência na etapa identidade, campo identidade.saudacao, só a publicação', () => {
    for (const s of ['', '   ']) {
      const f = base({ config: comSaudacao(s) });
      const [p] = pendencias(f, 'SAUDACAO_OBRIGATORIA');
      expect([p?.etapaDaLista, p?.etapa, p?.campo, p?.bloqueia]).toEqual(['identidade', 'identidade', 'identidade.saudacao', 'publicacao']);
      const r = validarPublicacao(f);
      expect(r.podePublicar).toBe(false);
      expect(r.podeTestar).toBe(true);
    }
  });
  it('com saudação: sem pendência, e o agente publica', () => {
    const f = base({ config: comSaudacao('Olá! Como posso ajudar?') });
    expect(pendencias(f, 'SAUDACAO_OBRIGATORIA')).toEqual([]);
    expect(validarPublicacao(f).podePublicar).toBe(true);
  });
});

describe('EMP-5: empresa nunca publicada', () => {
  it('nunca publicada: pendência geral (revisao), sem campo, só a publicação, com a referência da empresa', () => {
    const f = base({ empresaPublicada: false });
    const [p] = pendencias(f, 'EMPRESA_NAO_PUBLICADA');
    expect([p?.etapa, p?.campo, p?.bloqueia, p?.referencia]).toEqual(['revisao', null, 'publicacao', 'empresa']);
    expect(p?.mensagem).toBe('Publique os dados da empresa antes de publicar o agente.');
    const r = validarPublicacao(f);
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(true);
  });
  it('publicada, ou fato desconhecido: sem pendência', () => {
    expect(pendencias(base({ empresaPublicada: true }), 'EMPRESA_NAO_PUBLICADA')).toEqual([]);
    expect(pendencias(base(), 'EMPRESA_NAO_PUBLICADA')).toEqual([]);
    expect(validarPublicacao(base({ empresaPublicada: true })).podePublicar).toBe(true);
  });
});
