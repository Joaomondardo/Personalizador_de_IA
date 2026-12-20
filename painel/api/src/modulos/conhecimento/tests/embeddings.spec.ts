import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { ChaveEmbedding, ProvedoresApi } from '../../provedores/application/api/provedores.api';
import { ErroConflito } from '../../../compartilhado/domain/erros';
import { ErroProcessamento } from '../domain/erros-item';
import { MENSAGEM_SEM_CHAVE } from '../domain/tipos';
import { EmbeddingDemoStrategy } from '../infrastructure/embeddings/embedding-demo.strategy';
import { embeddingDemo } from '../infrastructure/embeddings/embedding-demo';
import { EmbeddingFactoryImpl } from '../infrastructure/embeddings/embedding.factory';
import { EmbeddingOpenAiStrategy } from '../infrastructure/embeddings/embedding-openai.strategy';

const ctx = ContextoAcesso.doJob('11111111-1111-4111-8111-111111111111', 'job-1');
const vetor = (valor: number) => Array.from({ length: 1536 }, () => valor);

function provedores(resposta: () => Promise<ChaveEmbedding>): ProvedoresApi {
  return { obterAtivo: vi.fn(), chaveParaEmbedding: vi.fn(resposta) } as unknown as ProvedoresApi;
}

describe('EmbeddingFactory', () => {
  it('demo-hash-v1 não consulta o provedor e gera o vetor do contrato', async () => {
    const api = provedores(async () => {
      throw new Error('não deveria ser chamado');
    });
    const estrategia = await new EmbeddingFactoryImpl(api).obter(ctx, 'demo-hash-v1');
    expect(estrategia).toBeInstanceOf(EmbeddingDemoStrategy);
    expect(api.chaveParaEmbedding).not.toHaveBeenCalled();
    expect(await estrategia.gerar(['prazo de entrega'])).toEqual([embeddingDemo('prazo de entrega')]);
  });

  it('text-embedding-3-small usa a chave do provedor', async () => {
    const api = provedores(async () => ({ modelo: 'text-embedding-3-small', chave: 'sk-teste' }));
    const estrategia = await new EmbeddingFactoryImpl(api).obter(ctx, 'text-embedding-3-small');
    expect(estrategia).toBeInstanceOf(EmbeddingOpenAiStrategy);
    expect(estrategia.modelo).toBe('text-embedding-3-small');
  });

  it.each([
    ['sem chave', async () => ({ modelo: 'text-embedding-3-small' as const, chave: null })],
    ['provedor devolve só a demonstração', async () => ({ modelo: 'demo-hash-v1' as const, chave: null })],
    ['provedor sem chave cadastrada (erro de regra)', async (): Promise<ChaveEmbedding> => { throw new ErroConflito('sem chave', 'PROVEDOR_SEM_CHAVE'); }],
  ])('modelo da OpenAI %s vira erro definitivo em linguagem simples', async (_nome, resposta) => {
    const erro = await new EmbeddingFactoryImpl(provedores(resposta)).obter(ctx, 'text-embedding-3-small').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroProcessamento);
    expect((erro as ErroProcessamento).message).toBe(MENSAGEM_SEM_CHAVE);
    expect((erro as ErroProcessamento).transitorio).toBe(false);
  });

  it('🔵-6: erro transitório (banco, rede) ao resolver a chave PROPAGA, não vira "sem chave" definitivo', async () => {
    const api = provedores(async (): Promise<ChaveEmbedding> => {
      throw new Error('conexão perdida');
    });
    const erro = await new EmbeddingFactoryImpl(api).obter(ctx, 'text-embedding-3-small').catch((e: unknown) => e);
    expect(erro).not.toBeInstanceOf(ErroProcessamento);
    expect((erro as Error).message).toBe('conexão perdida');
  });

  it('modelo desconhecido é recusado', () => {
    expect(() => new EmbeddingFactoryImpl(provedores(async () => ({ modelo: 'demo-hash-v1', chave: null }))).obter(ctx, 'outro')).toThrow(ErroProcessamento);
  });
});

describe('EmbeddingOpenAiStrategy (fetch simulado)', () => {
  const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

  it('envia em lotes de 64, com a chave no cabeçalho, e reordena pelo índice', async () => {
    const chamadas: Array<{ init: RequestInit; entradas: string[] }> = [];
    const requisitar = vi.fn(async (_url: string, init: RequestInit) => {
      const corpo = JSON.parse(String(init.body)) as { input: string[]; model: string };
      chamadas.push({ init, entradas: corpo.input });
      expect(corpo.model).toBe('text-embedding-3-small');
      // devolve fora de ordem
      return resposta({ data: corpo.input.map((t, index) => ({ index, embedding: vetor(Number(t)) })).reverse() });
    });
    const textos = Array.from({ length: 130 }, (_, i) => String(i));
    const vetores = await new EmbeddingOpenAiStrategy('sk-teste', requisitar).gerar(textos);
    expect(chamadas.map((c) => c.entradas.length)).toEqual([64, 64, 2]);
    expect((chamadas[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer sk-teste');
    expect(vetores.map((v) => v[0])).toEqual(textos.map(Number));
  });

  it('classifica erros: 401 definitivo; 429, 500 e rede transitórios', async () => {
    const com = (r: () => Promise<Response>) => new EmbeddingOpenAiStrategy('sk', r).gerar(['a']).catch((e: ErroProcessamento) => e) as Promise<ErroProcessamento>;
    expect((await com(async () => resposta({}, 401))).transitorio).toBe(false);
    expect((await com(async () => resposta({}, 400))).transitorio).toBe(false);
    expect((await com(async () => resposta({}, 429))).transitorio).toBe(true);
    expect((await com(async () => resposta({}, 502))).transitorio).toBe(true);
    expect((await com(async () => { throw new TypeError('fetch failed'); })).transitorio).toBe(true);
    expect((await com(async () => resposta({ data: [] }))).transitorio).toBe(true);
  });

  describe('401 e 403 do provedor (chave da Upp x chave da empresa)', () => {
    const casos = [
      { status: 401 as const, daEmpresa: false, texto: 'Não conseguimos processar este item agora. A equipe da Upp já foi avisada.' },
      { status: 403 as const, daEmpresa: false, texto: 'O provedor de IA não liberou este recurso para a chave cadastrada. A equipe da Upp já foi avisada.' },
      { status: 401 as const, daEmpresa: true, texto: 'O provedor de IA recusou a chave cadastrada. Revise a chave OpenAI da sua empresa em Provedores.' },
      { status: 403 as const, daEmpresa: true, texto: 'O provedor de IA recusou a chave cadastrada. Revise a chave OpenAI da sua empresa em Provedores.' },
    ];
    it.each(casos)('$status, chave da empresa=$daEmpresa: mensagem certa, definitivo e aviso com status e provedorId, sem a chave', async ({ status, daEmpresa, texto }) => {
      const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      try {
        const e = (await new EmbeddingOpenAiStrategy('sk-segredo-123', async () => resposta({}, status), { provedorId: 'prov-1', chaveDaEmpresa: daEmpresa }).gerar(['a']).catch((x: unknown) => x)) as ErroProcessamento;
        expect(e.message).toBe(texto);
        expect(e.transitorio).toBe(false);
        expect(aviso).toHaveBeenCalledTimes(1);
        const linha = String(aviso.mock.calls[0]![0]);
        expect(linha).toContain(`status=${status}`);
        expect(linha).toContain('provedorId=prov-1');
        expect(linha).not.toContain('sk-segredo-123');
      } finally {
        aviso.mockRestore();
      }
    });
  });

  it('a mensagem de erro nunca contém a chave', async () => {
    const erro = await new EmbeddingOpenAiStrategy('sk-segredo-123', async () => resposta({}, 401)).gerar(['a']).catch((e: Error) => e);
    expect((erro as Error).message).not.toContain('sk-segredo-123');
  });
});
