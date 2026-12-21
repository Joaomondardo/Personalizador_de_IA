// PR T2: as pendências que o "obrigatório se" gera na validação de publicação (função pura; o levantamento dos fatos é testado na integração).
import { describe, expect, it } from 'vitest';
import { validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { configDeTeste } from './fixtures';

const base: FatosValidacao = { status: 'RASCUNHO', config: configDeTeste(), pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 1, canalConfigurado: true, testeValido: true };
const doObjetivo = (f: FatosValidacao) => validarPublicacao(f).etapas.flatMap((e) => e.pendencias.map((p) => ({ ...p, etapaDaLista: e.id }))).filter((p) => p.codigo === 'EXIGENCIA_DO_OBJETIVO');

describe('exigências do objetivo', () => {
  it('sem exigência, nenhuma pendência', () => {
    expect(doObjetivo(base)).toEqual([]);
    expect(doObjetivo({ ...base, exigencias: [] })).toEqual([]);
  });

  it('base: bloqueia só a publicação, na etapa do conhecimento', () => {
    const [p] = doObjetivo({ ...base, exigencias: [{ campo: 'conhecimento.bases' }] });
    expect([p?.etapaDaLista, p?.campo, p?.bloqueia]).toEqual(['conhecimento', 'conhecimento.bases', 'publicacao']);
    expect(p?.mensagem).toContain('base de conhecimento');
  });

  it('site da empresa: aponta para "Sobre a empresa" e bloqueia só a publicação', () => {
    const [p] = doObjetivo({ ...base, exigencias: [{ campo: 'empresa.site' }] });
    expect([p?.referencia, p?.bloqueia]).toEqual(['empresa.site', 'publicacao']);
    expect(p?.mensagem).toContain('Sobre a empresa');
  });

  it('habilidade: pendência na etapa das habilidades, com o nome da habilidade e a chave como referência', () => {
    const [p] = doObjetivo({ ...base, exigencias: [{ campo: 'habilidade:criar_card_crm', rotulo: 'Criar card no CRM' }] });
    expect([p?.etapaDaLista, p?.campo, p?.referencia, p?.bloqueia]).toEqual(['habilidades', 'habilidades.ativas', 'criar_card_crm', 'publicacao']);
    expect(p?.mensagem).toContain('"Criar card no CRM"');
  });

  it('o card obrigatório (já resolvido pela condição) sem item pronto gera a pendência de card; o recomendado não', () => {
    const cards = [{ id: 'juros-multa', titulo: 'Juros', obrigatorio: true }];
    const sem = validarPublicacao({ ...base, cardsBase: cards, cardsPreenchidos: [] }).etapas.flatMap((e) => e.pendencias).filter((p) => p.codigo === 'CARD_BASE_OBRIGATORIO');
    expect(sem.map((p) => p.referencia)).toEqual(['juros-multa']);
    const com = validarPublicacao({ ...base, cardsBase: [{ ...cards[0]!, obrigatorio: false }], cardsPreenchidos: [] }).etapas.flatMap((e) => e.pendencias).filter((p) => p.codigo === 'CARD_BASE_OBRIGATORIO');
    expect(com).toEqual([]);
  });

  it('a mensagem diz o motivo quando o card ou a pergunta é obrigatória pela condição', () => {
    const r = validarPublicacao({
      ...base,
      cardsBase: [{ id: 'juros-multa', titulo: 'Juros', obrigatorio: true, motivo: 'a resposta de "Pode informar?" é "Sim"' }],
      cardsPreenchidos: [],
      perguntasSemResposta: [{ id: 'p1', texto: 'Qual o prazo?', motivo: 'a resposta de "Tem prazo?" é "Sim"' }],
    }).etapas.flatMap((e) => e.pendencias);
    expect(r.find((p) => p.codigo === 'CARD_BASE_OBRIGATORIO')?.mensagem).toBe(
      'Preencha o card "Juros" da base antes de publicar. Ele é obrigatório porque a resposta de "Pode informar?" é "Sim".',
    );
    expect(r.find((p) => p.codigo === 'PERGUNTA_OBRIGATORIA')?.mensagem).toBe(
      'Responda "Qual o prazo?" antes de continuar. É obrigatória porque a resposta de "Tem prazo?" é "Sim".',
    );
  });
});
