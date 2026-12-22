import { describe, expect, it } from 'vitest';
import { EstimadorConsumo } from '../application/services/estimador-consumo';
import type { Avaliacao } from '../application/services/avaliador-agente';
import type { DadosEmpresaPromptUseCase } from '../application/use-cases/dados-empresa-prompt.use-case';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { validarPublicacao } from '../domain/services/validacao-publicacao';
import { CodificadorTokensGpt } from '../infrastructure/adapters/codificador-tokens';
import { configPublicavel as configDeTeste, entradaDeTeste } from './fixtures';

const dados = { executar: async () => ({ dados: 'Dados da empresa: ACME', publicoAlvo: 'Público: todos' }) } as unknown as DadosEmpresaPromptUseCase;
const dadosQuebrado = { executar: async () => { throw new Error('banco fora'); } } as unknown as DadosEmpresaPromptUseCase;

function avaliacao(limites: Record<string, number> = {}): Avaliacao {
  const config = configDeTeste();
  return {
    perfil: { id: 'p', nome: 'P', descricao: '', funcao: '', metodo: '', idioma: 'português do Brasil', regrasProtegidas: [], padroes: {}, permissoes: {}, habilidades: {}, limites, ativo: true, todasEmpresas: false, situacaoCatalogo: 'PUBLICADO', objetivos: [], obrigatorios: [], cardsBase: [], selos: [], quandoUsar: {} },
    config,
    vinculos: [],
    pendencias: [],
    basesSemItemPronto: [],
    compilacao: compilarPrompt(entradaDeTeste(config)),
  } as Avaliacao;
}

describe('EstimadorConsumo', () => {
  const estimador = (d = dados) => new EstimadorConsumo(new CodificadorTokensGpt(), d);

  it('estima com o tokenizador; limite antigo gravado no perfil não muda nada', () => {
    const vazio = { dados: '', publicoAlvo: '' };
    const e = estimador().estimar(avaliacao(), vazio)!;
    expect(e.metodo).toBe('tokenizador');
    expect(estimador().estimar(avaliacao({ 'consumo.limitePorMensagem': 1000, 'consumo.maximoAbsoluto': 1000 }), vazio)).toEqual(e);
  });

  it('os dados atuais da empresa entram na contagem', () => {
    const e = estimador();
    const sem = e.estimar(avaliacao(), { dados: '', publicoAlvo: '' })!;
    const com = e.estimar(avaliacao(), { dados: 'Dados da empresa: ' + 'produto '.repeat(200), publicoAlvo: '' })!;
    expect(com.promptTokens).toBeGreaterThan(sem.promptTokens + 150);
  });

  it('falha ao ler os dados da empresa não derruba: segue com dados vazios', async () => {
    await expect(estimador(dadosQuebrado).carregarDadosEmpresa({} as never)).resolves.toEqual({ dados: '', publicoAlvo: '' });
  });

  it('falha interna vira estimativa indisponível (null), nunca exceção', () => {
    expect(estimador().estimar({} as Avaliacao, { dados: '', publicoAlvo: '' })).toBeNull();
  });

});

describe('a estimativa é só informação na validação', () => {
  // Sem `ia.tetoTokens`: esse teto é outra coisa (configurado no agente) e continua com o aviso dele.
  const semTeto = configDeTeste({ ia: { ...configDeTeste().ia, tetoTokens: { ativo: false, valor: 0 } } });
  const validar = (estimativa: number) =>
    validarPublicacao({
      status: 'RASCUNHO', config: semTeto, pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 0, canalConfigurado: true, testeValido: true, promptCaracteres: 4000,
      consumo: { estimativa, tokensDoPrompt: 1000 },
    });

  it('estimativa alta (acima dos antigos 5.000 e 10.000) não gera aviso nem bloqueia', () => {
    expect(validar(51_897)).toEqual(validar(1000));
    expect(validar(51_897).podePublicar).toBe(true);
    expect(validar(51_897).etapas.flatMap((e) => e.pendencias).filter((p) => p.codigo.startsWith('CONSUMO_'))).toEqual([]);
  });
});
