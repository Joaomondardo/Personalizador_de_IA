import { describe, expect, it } from 'vitest';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { EstimadorConsumo } from '../application/services/estimador-consumo';
import type { Avaliacao } from '../application/services/avaliador-agente';
import type { DadosEmpresaPromptUseCase } from '../application/use-cases/dados-empresa-prompt.use-case';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { validarPublicacao } from '../domain/services/validacao-publicacao';
import { CodificadorTokensGpt } from '../infrastructure/adapters/codificador-tokens';
import { configDeTeste, entradaDeTeste } from './fixtures';

const ambiente = (extra: Partial<Ambiente> = {}) => ({ TETO_TOKENS_MODO: 'sombra', TETO_TOKENS_BLOQUEIO_MAXIMO: false, ...extra }) as Ambiente;
const dados = { executar: async () => ({ dados: 'Dados da empresa: ACME', publicoAlvo: 'Público: todos' }) } as unknown as DadosEmpresaPromptUseCase;
const dadosQuebrado = { executar: async () => { throw new Error('banco fora'); } } as unknown as DadosEmpresaPromptUseCase;

function avaliacao(limites: Record<string, number> = {}): Avaliacao {
  const config = configDeTeste();
  return {
    perfil: { id: 'p', nome: 'P', descricao: '', funcao: '', metodo: '', idioma: 'português do Brasil', regrasProtegidas: [], padroes: {}, permissoes: {}, habilidades: {}, limites, ativo: true, todasEmpresas: false, situacaoCatalogo: 'PUBLICADO', objetivos: [], obrigatorios: [], cardsBase: [] },
    config,
    vinculos: [],
    pendencias: [],
    basesSemItemPronto: [],
    compilacao: compilarPrompt(entradaDeTeste(config)),
  } as Avaliacao;
}

describe('EstimadorConsumo', () => {
  const estimador = (a = ambiente(), d = dados) => new EstimadorConsumo(new CodificadorTokensGpt(), d, a);

  it('estima com os limites do perfil (padrão do código quando ausentes)', () => {
    const e = estimador();
    const padrao = e.estimar(avaliacao(), { dados: '', publicoAlvo: '' });
    expect(padrao?.limites).toEqual({ limitePorMensagem: 5000, maximoAbsoluto: 10_000 });
    expect(padrao?.estimativa.metodo).toBe('tokenizador');
    const doPerfil = e.estimar(avaliacao({ 'consumo.limitePorMensagem': 3000, 'consumo.maximoAbsoluto': 6000 }), { dados: '', publicoAlvo: '' });
    expect(doPerfil?.limites).toEqual({ limitePorMensagem: 3000, maximoAbsoluto: 6000 });
  });

  it('os dados atuais da empresa entram na contagem', () => {
    const e = estimador();
    const sem = e.estimar(avaliacao(), { dados: '', publicoAlvo: '' })!;
    const com = e.estimar(avaliacao(), { dados: 'Dados da empresa: ' + 'produto '.repeat(200), publicoAlvo: '' })!;
    expect(com.estimativa.promptTokens).toBeGreaterThan(sem.estimativa.promptTokens + 150);
  });

  it('falha ao ler os dados da empresa não derruba: segue com dados vazios', async () => {
    await expect(estimador(ambiente(), dadosQuebrado).carregarDadosEmpresa({} as never)).resolves.toEqual({ dados: '', publicoAlvo: '' });
  });

  it('falha interna vira estimativa indisponível (null), nunca exceção', () => {
    expect(estimador().estimar({} as Avaliacao, { dados: '', publicoAlvo: '' })).toBeNull();
  });

  it('a política vem do ambiente: sombra e sem bloqueio por padrão', () => {
    expect(estimador().politica()).toEqual({ modo: 'sombra', bloqueioMaximo: false });
    expect(estimador(ambiente({ TETO_TOKENS_MODO: 'ativo', TETO_TOKENS_BLOQUEIO_MAXIMO: true })).politica()).toEqual({ modo: 'ativo', bloqueioMaximo: true });
  });
});

describe('avisos de consumo na validação (nunca bloqueiam)', () => {
  const fatos = (consumo?: { estimativa: number }) =>
    validarPublicacao({
      status: 'RASCUNHO', config: configDeTeste(), pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 0, canalConfigurado: true, testeValido: true, promptCaracteres: 4000,
      ...(consumo ? { consumo: { estimativa: consumo.estimativa, tokensDoPrompt: 1000, limites: { limitePorMensagem: 5000, maximoAbsoluto: 10_000 }, bloqueiaMaximo: false } } : {}),
    });
  const codigos = (r: ReturnType<typeof fatos>) => r.etapas.flatMap((e) => e.pendencias).map((p) => p.codigo);

  it('dentro do limite e estimativa indisponível: sem aviso de consumo', () => {
    expect(codigos(fatos({ estimativa: 5000 }))).not.toContain('CONSUMO_ACIMA_DO_LIMITE');
    expect(codigos(fatos())).not.toContain('CONSUMO_ACIMA_DO_LIMITE');
  });
  it('acima do limite: aviso na revisão, não bloqueante, sem tirar o podePublicar', () => {
    const r = fatos({ estimativa: 6200 });
    const p = r.etapas.flatMap((e) => e.pendencias).find((x) => x.codigo === 'CONSUMO_ACIMA_DO_LIMITE')!;
    expect(p).toMatchObject({ etapa: 'revisao', campo: null });
    expect(p).not.toHaveProperty('bloqueia');
    expect(p.mensagem).toContain('6.200');
    expect(r.podePublicar).toBe(true);
  });
  it('acima do máximo: outro aviso, também não bloqueante (o bloqueio é da publicação, e está desligado)', () => {
    const r = fatos({ estimativa: 12_400 });
    expect(codigos(r)).toContain('CONSUMO_ACIMA_DO_MAXIMO');
    expect(codigos(r)).not.toContain('CONSUMO_ACIMA_DO_LIMITE');
    expect(r.podePublicar).toBe(true);
  });
});
