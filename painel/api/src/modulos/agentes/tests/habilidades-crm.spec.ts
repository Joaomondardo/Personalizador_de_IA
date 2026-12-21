import { describe, expect, it } from 'vitest';
import { formatoConfigAcaoValido, pendenciaDeConfigAcao, resultadosLiberados } from '../../../compartilhado/domain/config-acoes';
import { validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { configPublicavel as configDeTeste, entradaDeTeste } from './fixtures';

const ETAPAS = [
  { chave: 'novo', id: 'et-1', nome: 'Novo' },
  { chave: 'proposta', id: 'et-3', nome: 'Proposta enviada' },
];
const PAINEL = { id: 'painel-9', nome: 'Vendas' };
const MOTIVOS = [{ chave: 'preco', id: 'mot-5', nome: 'Preço' }];

const fatos = (config = configDeTeste()): FatosValidacao => ({
  status: 'RASCUNHO', config, pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 1, canalConfigurado: true, testeValido: true,
});
const com = (ativas: string[], acoes?: Record<string, unknown>) => configDeTeste({ habilidades: { ativas, ...(acoes ? { acoes } : {}) } as never });
const bloqueios = (c: ReturnType<typeof configDeTeste>) =>
  validarPublicacao(fatos(c)).etapas.flatMap((e) => e.pendencias).filter((p) => p.bloqueia && p.campo === 'habilidades.acoes');
const compilar = (ativas: string[], acoes?: Record<string, unknown>) => compilarPrompt(entradaDeTeste(com(['consultar_base', ...ativas], acoes)));

describe('configuração das habilidades do CRM e da transferência (formato do rascunho)', () => {
  it('criar card: painel e etapas opcionais; recusa o que não é do formato, inclusive os campos de "Registrar no CRM"', () => {
    expect(formatoConfigAcaoValido('criar_card_crm', {})).toBe(true);
    expect(formatoConfigAcaoValido('criar_card_crm', { painel: PAINEL, etapas: ETAPAS })).toBe(true);
    // O formato "Registrar no CRM" (mover, anotar e resultado dentro de criar) e `quandoUsar` na etapa não são aceitos.
    expect(formatoConfigAcaoValido('criar_card_crm', { painel: PAINEL, etapas: ETAPAS, permitirMover: true, permitirAnotar: true, resultado: { permitirGanho: true, motivos: MOTIVOS } })).toBe(false);
    for (const campo of [{ permitirMover: true }, { permitirAnotar: true }, { resultado: { motivos: MOTIVOS } }]) {
      expect(formatoConfigAcaoValido('criar_card_crm', { painel: PAINEL, etapas: ETAPAS, ...campo }), JSON.stringify(campo)).toBe(false);
    }
    expect(formatoConfigAcaoValido('criar_card_crm', { etapas: [{ ...ETAPAS[0], quandoUsar: 'Primeiro contato' }] })).toBe(false);
    expect(formatoConfigAcaoValido('criar_card_crm', { painel: 'texto' })).toBe(false);
    expect(formatoConfigAcaoValido('criar_card_crm', { etapas: [ETAPAS[0], { ...ETAPAS[1], chave: 'novo' }] })).toBe(false);
    expect(formatoConfigAcaoValido('criar_card_crm', { etapas: [{ chave: 'Novo Lead', id: 'x', nome: 'N' }] })).toBe(false);
    const muitas = Array.from({ length: 21 }, (_, i) => ({ chave: `e${i}`, id: `id${i}`, nome: `E${i}` }));
    expect(formatoConfigAcaoValido('criar_card_crm', { etapas: muitas })).toBe(false);
    expect(formatoConfigAcaoValido('criar_card_crm', { etapas: muitas.slice(0, 20) })).toBe(true);
  });

  it('resultado: permitirGanho e permitirPerdido opcionais (ausente = liberado); os dois false é configuração inválida (restrição restaurada em 18/12)', () => {
    for (const ok of [{}, { permitirGanho: true }, { permitirPerdido: false }, { permitirGanho: false }, { permitirGanho: true, permitirPerdido: true, motivos: MOTIVOS }, { permitirGanho: false, motivos: MOTIVOS }]) {
      expect(formatoConfigAcaoValido('marcar_resultado_card', ok), JSON.stringify(ok)).toBe(true);
    }
    expect(formatoConfigAcaoValido('marcar_resultado_card', { permitirGanho: false, permitirPerdido: false })).toBe(false);
    expect(formatoConfigAcaoValido('marcar_resultado_card', { permitirGanho: 'sim' })).toBe(false);
    expect(pendenciaDeConfigAcao('marcar_resultado_card', { permitirGanho: false, permitirPerdido: false })?.codigo).toBe('ACAO_CONFIGURACAO_INVALIDA');
    expect(resultadosLiberados({})).toEqual(['ganho', 'perdido']);
    expect(resultadosLiberados({ permitirGanho: true, permitirPerdido: true })).toEqual(['ganho', 'perdido']);
    expect(resultadosLiberados({ permitirGanho: false })).toEqual(['perdido']);
    expect(resultadosLiberados({ permitirPerdido: false })).toEqual(['ganho']);
  });

  it('manifesto: `resultados_card` só quando o resultado está restrito e a habilidade ligada; o padrão (os dois) não muda o manifesto', () => {
    expect(compilar(['marcar_resultado_card']).execucao.resultados_card).toBeUndefined();
    expect(compilar(['marcar_resultado_card'], { marcar_resultado_card: { permitirGanho: true, permitirPerdido: true } }).execucao.resultados_card).toBeUndefined();
    expect(compilar(['marcar_resultado_card'], { marcar_resultado_card: { permitirPerdido: false } }).execucao.resultados_card).toEqual(['ganho']);
    expect(compilar(['marcar_resultado_card'], { marcar_resultado_card: { permitirGanho: false, motivos: MOTIVOS } }).execucao.resultados_card).toEqual(['perdido']);
    // Configuração guardada sem a habilidade ligada não pesa.
    expect(compilar(['criar_card_crm'], { marcar_resultado_card: { permitirPerdido: false } }).execucao.resultados_card).toBeUndefined();
  });

  it('mover e resultado: só `etapas`; no resultado, `motivos` (até 30, chave única) e os dois liberadores', () => {
    expect(formatoConfigAcaoValido('alterar_card_crm', {})).toBe(true);
    expect(formatoConfigAcaoValido('alterar_card_crm', { etapas: ETAPAS })).toBe(true);
    expect(formatoConfigAcaoValido('alterar_card_crm', { etapas: [{ chave: 'a', id: '', nome: 'A' }] })).toBe(false);
    expect(formatoConfigAcaoValido('alterar_card_crm', { etapas: ETAPAS, painel: PAINEL })).toBe(false);
    expect(formatoConfigAcaoValido('marcar_resultado_card', { motivos: MOTIVOS, permitirMover: true })).toBe(false);
    expect(formatoConfigAcaoValido('marcar_resultado_card', { motivos: MOTIVOS, etapas: ETAPAS })).toBe(false);
    expect(formatoConfigAcaoValido('marcar_resultado_card', { motivos: MOTIVOS })).toBe(true);
    expect(formatoConfigAcaoValido('marcar_resultado_card', { motivos: [...MOTIVOS, ...MOTIVOS] })).toBe(false);
    const muitos = Array.from({ length: 31 }, (_, i) => ({ chave: `m${i}`, id: `id${i}`, nome: `M${i}` }));
    expect(formatoConfigAcaoValido('marcar_resultado_card', { motivos: muitos })).toBe(false);
    expect(formatoConfigAcaoValido('marcar_resultado_card', { motivos: muitos.slice(0, 30) })).toBe(true);
    // `anotar_card` não tem configuração: nada a conferir.
    expect(formatoConfigAcaoValido('anotar_card', { qualquer: 1 })).toBe(true);
  });

  it('transferir para equipe e para atendente: destinos de 0 a 20 com chave única; recusa `tipo` e `quandoUsar` no destino', () => {
    const d = (chave: string, mais: Record<string, unknown> = {}) => ({ chave, id: `id-${chave}`, nome: chave, ...mais });
    for (const chave of ['transferir_para_equipe', 'transferir_para_atendente']) {
      expect(formatoConfigAcaoValido(chave, {})).toBe(true);
      expect(formatoConfigAcaoValido(chave, { destinos: [] })).toBe(true);
      expect(formatoConfigAcaoValido(chave, { destinos: [d('a')] })).toBe(true);
      expect(formatoConfigAcaoValido(chave, { destinos: [d('a', { tipo: 'equipe' })] })).toBe(false);
      expect(formatoConfigAcaoValido(chave, { destinos: [d('a', { quandoUsar: 'x' })] })).toBe(false);
      expect(formatoConfigAcaoValido(chave, { destinos: [d('a'), d('a')] })).toBe(false);
      expect(formatoConfigAcaoValido(chave, { destinos: Array.from({ length: 21 }, (_, i) => d(`d${i}`)) })).toBe(false);
      expect(formatoConfigAcaoValido(chave, { destinos: [d('Comercial Geral')] })).toBe(false);
    }
  });
});

describe('pendências de publicação das habilidades por ação', () => {
  const CHAVES = ['transferir_para_equipe', 'transferir_para_atendente', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card'];

  it('ligadas sem configuração (ou com ela vazia) não bloqueiam: a configuração é só limite', () => {
    for (const chave of CHAVES) {
      expect(bloqueios(com([chave])), chave).toEqual([]);
      expect(bloqueios(com([chave], { [chave]: {} })), chave).toEqual([]);
    }
    expect(bloqueios(com(['criar_card_crm'], { criar_card_crm: { painel: PAINEL } }))).toEqual([]);
  });

  it('formato fora do esquema: ACAO_CONFIGURACAO_INVALIDA; configurada libera publicar; desligada não pesa', () => {
    expect(bloqueios(com(['criar_card_crm'], { criar_card_crm: { painel: 'texto' } })).map((x) => x.codigo)).toEqual(['ACAO_CONFIGURACAO_INVALIDA']);
    expect(bloqueios(com(['alterar_card_crm'], { alterar_card_crm: { etapas: 'x' } })).map((x) => x.codigo)).toEqual(['ACAO_CONFIGURACAO_INVALIDA']);
    expect(bloqueios(com(['marcar_resultado_card'], { marcar_resultado_card: { motivos: 3 } })).map((x) => x.codigo)).toEqual(['ACAO_CONFIGURACAO_INVALIDA']);
    expect(bloqueios(com(['transferir_para_equipe'], { transferir_para_equipe: { destinos: 'x' } })).map((x) => x.codigo)).toEqual(['ACAO_CONFIGURACAO_INVALIDA']);
    expect(pendenciaDeConfigAcao('criar_card_crm', { painel: PAINEL, etapas: ETAPAS })).toBeNull();
    expect(validarPublicacao(fatos(com(['criar_card_crm'], { criar_card_crm: { painel: PAINEL, etapas: ETAPAS } }))).podePublicar).toBe(true);
    expect(bloqueios(com(['consultar_base'], { criar_card_crm: { painel: 'texto' } }))).toEqual([]);
  });
});

describe('prompt e manifesto das habilidades do CRM', () => {
  it('cada habilidade ligada traz só o seu trecho e a sua ferramenta: criar não libera mover, anotar nem resultado', () => {
    const r = compilar(['criar_card_crm']);
    expect(r.prompt).toContain('- criar_card_crm:');
    expect(r.prompt).toContain('ids em "listar_paineis_crm" e "consultar_painel_crm"');
    expect(r.prompt).not.toContain('- alterar_card_crm:');
    expect(r.prompt).not.toContain('- anotar_card:');
    expect(r.prompt).not.toContain('- marcar_resultado_card:');
    expect(r.execucao.habilidades).toEqual(['consultar_base', 'criar_card_crm']);
    // O manifesto não leva marca de formato: só existe o formato por habilidade.
    for (const campo of ['acoes_por_habilidade', 'acoes_crm']) expect(campo in r.execucao, campo).toBe(false);
    expect(r.execucao.ferramentas_consulta).toEqual(['listar_paineis_crm', 'consultar_painel_crm']);
  });

  it('mover, anotar e marcar resultado dizem que o card precisa ter sido criado por este agente na conversa ', () => {
    for (const chave of ['alterar_card_crm', 'anotar_card', 'marcar_resultado_card']) {
      const r = compilar([chave]);
      expect(r.prompt, chave).toContain(`- ${chave}:`);
      // `CARD_INEXISTENTE` e "só funciona depois de o card existir" vivem na definição da ferramenta e no resultado dela, não no prompt.
      expect(r.prompt, chave).toContain('ESTE agente criou');
      expect(r.prompt, chave).not.toContain('- criar_card_crm:');
    }
    expect(compilar(['anotar_card']).execucao.ferramentas_consulta).toBeUndefined();
    expect(compilar(['alterar_card_crm']).execucao.ferramentas_consulta).toEqual(['listar_paineis_crm', 'consultar_painel_crm']);
    expect(compilar(['marcar_resultado_card']).execucao.ferramentas_consulta).toEqual(['listar_paineis_crm', 'consultar_painel_crm']);
    expect(compilar(['marcar_resultado_card']).prompt).toContain('motivo da perda em "consultar_painel_crm"');
  });

  it('com limite o prompt avisa que só valem os itens das consultas; nenhum id, nome, etapa ou motivo vai ao prompt', () => {
    const acoes = {
      criar_card_crm: { painel: PAINEL, etapas: ETAPAS },
      alterar_card_crm: { etapas: ETAPAS },
      marcar_resultado_card: { motivos: MOTIVOS },
      transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-9', nome: 'Comercial' }] },
    };
    const r = compilar(['criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card', 'transferir_para_equipe'], acoes);
    expect(r.prompt.match(/Só os itens que as consultas listarem podem ser usados\./g)).toHaveLength(4);
    for (const naoVai of ['et-1', 'et-3', 'mot-5', 'painel-9', 'eq-9', 'Proposta enviada', 'Vendas', 'preco', 'Comercial']) expect(r.prompt).not.toContain(naoVai);
  });

  it('sem limite (configuração ausente, vazia ou só com o painel) nenhuma frase de limite', () => {
    for (const acoes of [undefined, { criar_card_crm: {} }, { criar_card_crm: { painel: PAINEL } }]) {
      const r = compilar(['criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card'], acoes);
      expect(r.prompt).not.toContain('Só os itens que as consultas listarem');
    }
  });

  it('quem não liga nenhuma tem o mesmo prompt e o mesmo manifesto (sem as consultas); configuração guardada não pesa sem a habilidade', () => {
    const sem = compilarPrompt(entradaDeTeste(configDeTeste({ habilidades: { ativas: ['consultar_base'] } })));
    const guardada = compilarPrompt(entradaDeTeste(com(['consultar_base'], { criar_card_crm: { painel: PAINEL, etapas: ETAPAS } })));
    expect(guardada.prompt).toBe(sem.prompt);
    expect(guardada.execucao).toEqual(sem.execucao);
    expect('ferramentas_consulta' in guardada.execucao).toBe(false);
  });
});
