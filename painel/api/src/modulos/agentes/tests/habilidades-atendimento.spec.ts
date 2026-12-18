import { describe, expect, it } from 'vitest';
import { HABILIDADES_RETIRADAS, habilidadesAtivas } from '../domain/config-agente';
import { validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { mascararValidacao } from '../application/use-cases/obter-validacao.use-case';
import { campoVisivel } from '../application/services/visibilidade';
import type { PerfilProjetado } from '../../perfis/application/api/perfis.api';
import { configDeTeste } from './fixtures';

const fatos = (config = configDeTeste()): FatosValidacao => ({
  status: 'RASCUNHO', config, pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 1, canalConfigurado: true, testeValido: true,
});
const comHabilidades = (ativas: string[], acoes?: Record<string, unknown>) => configDeTeste({ habilidades: { ativas, ...(acoes ? { acoes } : {}) } as never });
const bloqueios = (c: ReturnType<typeof configDeTeste>) =>
  validarPublicacao(fatos(c)).etapas.flatMap((e) => e.pendencias).filter((p) => p.bloqueante && p.campo === 'habilidades.acoes');

const DESTINOS = { destinos: [{ chave: 'comercial', tipo: 'equipe', id: 'eq-1', nome: 'Comercial' }] };

describe('pendências de configuração das habilidades de atendimento', () => {
  it('transferir_atendimento é habilidade retirada: um rascunho antigo que a lista a ignora, sem pendência e sem bloquear a publicação', () => {
    expect(HABILIDADES_RETIRADAS).toEqual(['transferir_atendimento']);
    const antigo = comHabilidades(['consultar_base', 'transferir_atendimento', 'concluir_atendimento'], { transferir_atendimento: { destinos: [{ ...DESTINOS.destinos[0] }, { ...DESTINOS.destinos[0] }] } });
    expect(bloqueios(antigo)).toEqual([]);
    expect(validarPublicacao(fatos(antigo)).podePublicar).toBe(true);
    expect(habilidadesAtivas(['consultar_base', 'transferir_atendimento', 'concluir_atendimento'])).toEqual(['concluir_atendimento', 'consultar_base']);
  });

  it('configurada, a habilidade libera testar e publicar; sem estar ativa a configuração faltando não pesa', () => {
    const ok = comHabilidades(['transferir_para_equipe', 'concluir_atendimento', 'atualizar_contato'], {
      transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial' }] },
      concluir_atendimento: { csat: 'NEVER' },
      atualizar_contato: { permitirEmail: true },
    });
    expect(bloqueios(ok)).toEqual([]);
    expect(validarPublicacao(fatos(ok)).podePublicar).toBe(true);
    expect(bloqueios(comHabilidades(['consultar_base']))).toEqual([]);
  });

  it('transferir sem destino, concluir sem CSAT e atualizar contato sem nada liberado NÃO bloqueiam: configuração ausente ou vazia = sem limite', () => {
    const casos: Array<[string, unknown]> = [
      ['transferir_para_equipe', { destinos: [] }],
      ['transferir_para_atendente', {}],
      ['concluir_atendimento', {}],
      ['atualizar_contato', {}],
      ['atualizar_contato', { permitirNome: false, etiquetas: [], campos: [] }],
      ['criar_card_crm', {}],
    ];
    for (const [chave, valor] of casos) expect(bloqueios(comHabilidades([chave], { [chave]: valor })), chave).toEqual([]);
    for (const chave of ['transferir_para_equipe', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm']) expect(bloqueios(comHabilidades([chave])), chave).toEqual([]);
  });

  it('configuração com formato inválido bloqueia com código próprio (chave repetida, CSAT desconhecido, campo de opção sem opções)', () => {
    const destino = { chave: 'comercial', id: 'eq-1', nome: 'Comercial' };
    const repetida = { destinos: [destino, { ...destino, id: 'eq-2' }] };
    const casos: Array<[string, unknown]> = [
      ['transferir_para_equipe', repetida],
      ['concluir_atendimento', { csat: 'TALVEZ' }],
      ['atualizar_contato', { campos: [{ chave: 'plano', nome: 'Plano', tipo: 'opcao' }] }],
    ];
    for (const [chave, valor] of casos) {
      const p = bloqueios(comHabilidades([chave], { [chave]: valor }));
      expect(p.map((x) => x.codigo), chave).toEqual(['ACAO_CONFIGURACAO_INVALIDA']);
    }
  });

  it('o cliente vê a pendência da habilidade que enxerga e uma mensagem interna para a que o perfil oculta', () => {
    const destino = { chave: 'comercial', id: 'eq-1', nome: 'Comercial' };
    const invalida = comHabilidades(['transferir_para_equipe'], { transferir_para_equipe: { destinos: [destino, destino] } });
    const r = validarPublicacao(fatos(invalida));
    const perfil = (habilidades: Record<string, string>) => ({ permissoes: { 'habilidades.ativas': 'edicao' }, habilidades }) as unknown as PerfilProjetado;
    const visivel = mascararValidacao(r, perfil({ transferir_para_equipe: 'edicao' }), false).etapas.flatMap((e) => e.pendencias).find((p) => p.referencia === 'transferir_para_equipe');
    expect(visivel?.codigo).toBe('ACAO_CONFIGURACAO_INVALIDA');
    const oculta = mascararValidacao(r, perfil({}), false).etapas.flatMap((e) => e.pendencias).find((p) => p.codigo === 'CONFIGURACAO_INTERNA');
    expect(oculta).toBeDefined();
    expect(campoVisivel(perfil({ transferir_para_equipe: 'leitura' }), false, 'habilidades.acoes', 'transferir_para_equipe')).toBe(true);
    expect(campoVisivel(perfil({}), false, 'habilidades.acoes', 'transferir_para_equipe')).toBe(false);
    expect(campoVisivel(perfil({}), true, 'habilidades.acoes', 'transferir_para_equipe')).toBe(true);
  });
});
