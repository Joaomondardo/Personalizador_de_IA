import { describe, expect, it } from 'vitest';
import { cardsPreenchidosComEmpresa, mensagemCardObrigatorio, pendenciasDosCards } from '../domain/services/cards-base-publicacao';
import { bloqueiaPublicacao, validarPublicacao, type FatosValidacao, type PendenciaPublicacao } from '../domain/services/validacao-publicacao';
import { configDeTeste } from './fixtures';

// E3: card obrigatório da base sem item pronto numa base vinculada vira pendência que bloqueia só a publicação (contrato C3).

const cards = [
  { id: 'produtos-servicos', titulo: 'Produtos e serviços', obrigatorio: true },
  { id: 'regioes-atendidas', titulo: 'Regiões atendidas', obrigatorio: true },
  { id: 'perguntas-frequentes', titulo: 'Perguntas frequentes', obrigatorio: false },
];

const fatos = (extra: Partial<FatosValidacao> = {}): FatosValidacao => ({
  status: 'RASCUNHO',
  config: configDeTeste({ objetivo: { id: null, descricao: 'Qualificar quem chega pelo anúncio.' } }),
  pendenciasOpcao: [],
  basesSemItemPronto: [],
  totalVinculos: 1,
  canalConfigurado: true,
  testeValido: true,
  ...extra,
});

const dosCards = (r: ReturnType<typeof validarPublicacao>): PendenciaPublicacao[] =>
  r.etapas.flatMap((e) => e.pendencias).filter((p) => p.codigo === 'CARD_BASE_OBRIGATORIO');

describe('pendenciasDosCards', () => {
  it('só os obrigatórios sem item pronto, na ordem dos cards, com o id do card na referência', () => {
    expect(pendenciasDosCards(cards, ['regioes-atendidas'])).toEqual([
      { campo: 'conhecimento.bases', codigo: 'CARD_BASE_OBRIGATORIO', referencia: 'produtos-servicos', mensagem: 'Preencha o card "Produtos e serviços" da base antes de publicar.', bloqueia: 'publicacao' },
    ]);
  });

  it('card recomendado vazio nunca gera pendência; todos preenchidos, nenhuma', () => {
    expect(pendenciasDosCards(cards, ['produtos-servicos', 'regioes-atendidas'])).toEqual([]);
    expect(pendenciasDosCards([{ id: 'faq', titulo: 'FAQ', obrigatorio: false }], [])).toEqual([]);
  });

  it('card repetido gera uma pendência só; título vazio usa a mensagem genérica', () => {
    const repetido = [{ id: 'a', titulo: ' ', obrigatorio: true }, { id: 'a', titulo: ' ', obrigatorio: true }];
    expect(pendenciasDosCards(repetido, []).map((p) => p.mensagem)).toEqual([mensagemCardObrigatorio('')]);
    expect(mensagemCardObrigatorio('')).toBe('Falta preencher um card obrigatório da base antes de publicar.');
  });
});

describe('card "Produtos e serviços" repetido (QA 19/12): o texto da etapa Produtos e serviços conta como preenchido', () => {
  it('com texto em empresa.produtos o card conta e não gera pendência; os outros obrigatórios continuam pedindo', () => {
    const preenchidos = cardsPreenchidosComEmpresa([], 'Celulares e acessórios');
    expect(preenchidos).toEqual(['produtos-servicos']);
    expect(pendenciasDosCards(cards, preenchidos).map((p) => p.referencia)).toEqual(['regioes-atendidas']);
    const r = validarPublicacao(fatos({ cardsBase: cards, cardsPreenchidos: preenchidos }));
    expect(dosCards(r).map((x) => x.referencia)).toEqual(['regioes-atendidas']);
  });
  it('sem texto (vazio ou só espaços) não muda nada; com item pronto na base não duplica', () => {
    expect(cardsPreenchidosComEmpresa([], '')).toEqual([]);
    expect(cardsPreenchidosComEmpresa(['regioes-atendidas'], '   \n')).toEqual(['regioes-atendidas']);
    expect(cardsPreenchidosComEmpresa(['produtos-servicos'], 'Celulares')).toEqual(['produtos-servicos']);
    expect(pendenciasDosCards(cards, cardsPreenchidosComEmpresa([], '')).map((p) => p.referencia)).toEqual(['produtos-servicos', 'regioes-atendidas']);
  });
  it('tudo preenchido (texto da empresa + base): publica', () => {
    const r = validarPublicacao(fatos({ cardsBase: cards, cardsPreenchidos: cardsPreenchidosComEmpresa(['regioes-atendidas'], 'Celulares') }));
    expect(dosCards(r)).toEqual([]);
    expect(r.podePublicar).toBe(true);
  });
});

describe('validarPublicacao com cards da base', () => {
  it('card obrigatório vazio: não publica, mas testa; a pendência fica na etapa Conhecimento', () => {
    const r = validarPublicacao(fatos({ cardsBase: cards, cardsPreenchidos: [] }));
    const p = dosCards(r);
    expect(p.map((x) => x.referencia)).toEqual(['produtos-servicos', 'regioes-atendidas']);
    expect(p.every((x) => x.etapa === 'conhecimento' && x.bloqueia === 'publicacao' && bloqueiaPublicacao(x))).toBe(true);
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(true);
  });

  it('com os obrigatórios preenchidos, publica', () => {
    const r = validarPublicacao(fatos({ cardsBase: cards, cardsPreenchidos: ['produtos-servicos', 'regioes-atendidas'] }));
    expect(dosCards(r)).toEqual([]);
    expect(r.podePublicar).toBe(true);
  });

  it('agente de perfil sem cards (ou fatos antigos sem o campo): nenhuma pendência de card', () => {
    expect(dosCards(validarPublicacao(fatos()))).toEqual([]);
    expect(dosCards(validarPublicacao(fatos({ cardsBase: [], cardsPreenchidos: [] })))).toEqual([]);
  });
});
