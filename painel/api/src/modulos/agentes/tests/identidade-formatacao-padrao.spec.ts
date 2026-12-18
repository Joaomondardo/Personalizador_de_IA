import { describe, expect, it, vi } from 'vitest';
import { entradaDeTeste } from './fixtures';

// Reescrever o texto PADRÃO do formatador muda o prompt e o hash completo, mas não o comportamento escolhido pelo cliente:
// não pode gerar aviso de "prompt desatualizado" nem invalidar o teste.
describe('identidade de comportamento e o texto padrão de formatação', () => {
  it('trocar INSTRUCOES_FORMATACAO_PADRAO muda o hash completo, não a identidade', async () => {
    vi.resetModules();
    const antes = await import('../domain/services/prompt-compiler');
    const a = antes.compilarPrompt(entradaDeTeste());
    expect(a.execucao.formatacao).not.toBeNull();

    vi.resetModules();
    vi.doMock('../../../compartilhado/domain/formatacao-mensagem', async (original) => ({
      ...(await original<typeof import('../../../compartilhado/domain/formatacao-mensagem')>()),
      INSTRUCOES_FORMATACAO_PADRAO: 'Texto padrão fictício, reescrito.',
    }));
    const depois = await import('../domain/services/prompt-compiler');
    const b = depois.compilarPrompt(entradaDeTeste());
    vi.doUnmock('../../../compartilhado/domain/formatacao-mensagem');
    vi.resetModules();

    expect(b.execucao.formatacao?.instrucoes).toBe('Texto padrão fictício, reescrito.');
    expect(b.hash).not.toBe(a.hash);
    expect(b.identidade).toBe(a.identidade);
  });
});

describe('identidade e instruções próprias de formatação idênticas ao padrão', () => {
  it('texto próprio igual ao padrão entra na identidade como texto próprio (decide pela origem, não pela igualdade)', async () => {
    const { compilarPrompt } = await import('../domain/services/prompt-compiler');
    const { INSTRUCOES_FORMATACAO_PADRAO } = await import('../../../compartilhado/domain/formatacao-mensagem');
    const { configDeTeste } = await import('./fixtures');
    const base = configDeTeste();
    const padrao = compilarPrompt(entradaDeTeste(base));
    const proprio = compilarPrompt(entradaDeTeste(configDeTeste({ formatacao: { ...base.formatacao, instrucoes: { ativas: true, texto: INSTRUCOES_FORMATACAO_PADRAO } } })));
    expect(proprio.execucao.formatacao?.instrucoes).toBe(padrao.execucao.formatacao?.instrucoes);
    expect(proprio.identidade).not.toBe(padrao.identidade);
  });
});
