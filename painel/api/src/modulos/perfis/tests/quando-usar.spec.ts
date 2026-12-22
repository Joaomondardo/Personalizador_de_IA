import { describe, expect, it } from 'vitest';
import { lerQuandoUsar } from '../domain/quando-usar';
import type { DefinicaoPerfil, PerfilCompleto } from '../domain/perfil';
import { projetarParaPapel } from '../domain/services/politica-campos';
import { paraPerfilAgente } from '../domain/services/visao-perfil';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';
import { perfilBase } from './fixtures';

// "Quando usar" de cada habilidade, por agente do catálogo (E4.8, 22/12): a Upp escreve, o cliente só lê o das habilidades que enxerga.
function corpo(extra: Record<string, unknown> = {}): Record<string, unknown> {
  const { id: _id, todasEmpresas: _todas, ...def } = perfilBase();
  return { ...def, ...extra };
}
const campos = (extra: Record<string, unknown>) => {
  const r = definicaoPerfilSchema.safeParse(corpo(extra));
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

describe('quandoUsar no corpo de POST e PUT /profiles', () => {
  it('ausente continua ausente (PUT de tela antiga não apaga os textos)', () => {
    const { quandoUsar: _q, ...sem } = corpo();
    const r = definicaoPerfilSchema.safeParse(sem);
    expect(r.success && 'quandoUsar' in r.data).toBe(false);
  });

  it('apara as pontas, junta as linhas numa só e guarda o vazio (a Upp apagou de propósito)', () => {
    const r = definicaoPerfilSchema.safeParse(corpo({ quandoUsar: { transferir_para_equipe: '  Quando pedirem\numa pessoa. ', anotar_card: ' ' } }));
    expect(r.success && (r.data as DefinicaoPerfil).quandoUsar).toEqual({ transferir_para_equipe: 'Quando pedirem uma pessoa.', anotar_card: '' });
  });

  it('recusa texto grande demais e chave inválida, apontando o campo', () => {
    expect(campos({ quandoUsar: { anotar_card: 'x'.repeat(500) } })).toEqual([]);
    expect(campos({ quandoUsar: { anotar_card: 'x'.repeat(501) } })).toEqual(['quandoUsar.anotar_card']);
    expect(campos({ quandoUsar: { 'Não é chave': 'x' } })).toEqual(['quandoUsar.Não é chave']);
  });
});

describe('leitura e visões', () => {
  it('lê só textos; valor de outro formato vira vazio', () => {
    expect(lerQuandoUsar({ a: 'Texto', b: 3, c: null, d: '' })).toEqual({ a: 'Texto', d: '' });
    for (const v of [undefined, null, [], 'x']) expect(lerQuandoUsar(v)).toEqual({});
  });

  const perfil = perfilBase({}, { transferir_para_equipe: 'edicao', concluir_atendimento: 'leitura', anotar_card: 'oculto' }, {
    quandoUsar: { transferir_para_equipe: 'Quando pedirem uma pessoa.', concluir_atendimento: 'Ao resolver.', anotar_card: 'SEGREDO', criar_card_crm: 'SEGREDO', consultar_base: '' },
  });

  it('o cliente lê só o texto das habilidades que enxerga; a Upp lê todos', () => {
    for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const) {
      expect(projetarParaPapel(perfil, papel).quandoUsar, papel).toEqual({ transferir_para_equipe: 'Quando pedirem uma pessoa.', concluir_atendimento: 'Ao resolver.' });
    }
    expect(projetarParaPapel(perfil, 'UPP').quandoUsar).toMatchObject({ anotar_card: 'SEGREDO' });
  });

  it('paraPerfilAgente leva os textos ao compilador', () => {
    const completo: PerfilCompleto = { ...perfil, tenantIds: [], criadoEm: new Date(), atualizadoEm: new Date() };
    expect(paraPerfilAgente(completo).quandoUsar).toEqual(perfil.quandoUsar);
  });
});
