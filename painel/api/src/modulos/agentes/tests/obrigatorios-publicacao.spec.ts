import { describe, expect, it } from 'vitest';
import { campoPreenchido, pendenciasDosObrigatorios, REGRA_DO_OBRIGATORIO } from '../domain/services/obrigatorios-publicacao';
import { bloqueiaPublicacao, bloqueiaTeste, validarPublicacao, type FatosValidacao, type PendenciaPublicacao } from '../domain/services/validacao-publicacao';
import { IDS_OBRIGAVEIS, OBRIGATORIOS_FIXOS } from '../../perfis/domain/catalogo';
import { configPublicavel as configDeTeste } from './fixtures';

// E1.4: os obrigatórios do agente do catálogo viram pendência de publicação, e o campo `bloqueia` (contrato C3) substitui `bloqueante`.

const completa = () =>
  configDeTeste({
    objetivo: { id: null, respostas: {} },
    regras: { cliente: ['Não falar de preço antes da visita.'], conduta: ['sem_promessas'] },
  });

const fatos = (extra: Partial<FatosValidacao> = {}): FatosValidacao => ({
  status: 'RASCUNHO',
  config: completa(),
  pendenciasOpcao: [],
  basesSemItemPronto: [],
  totalVinculos: 1,
  canalConfigurado: true,
  testeValido: true,
  ...extra,
});

const todas = (r: ReturnType<typeof validarPublicacao>): PendenciaPublicacao[] => r.etapas.flatMap((e) => e.pendencias);

describe('mensagem de problema em branco (QA de 21/12, achado 9)', () => {
  it('só avisa, nunca bloqueia: sem a mensagem a pessoa ficaria sem resposta quando o agente falha', () => {
    const c = completa();
    c.problemas.mensagem = '   ';
    const r = validarPublicacao(fatos({ config: c }));
    const p = todas(r).find((x) => x.codigo === 'SEM_MENSAGEM_DE_PROBLEMA');
    expect(p).toMatchObject({ campo: 'problemas.mensagem' });
    expect(p!.bloqueia).toBeUndefined();
    expect(bloqueiaPublicacao(p!)).toBe(false);
    c.problemas.mensagem = 'Tive um problema. Já volto.';
    expect(todas(validarPublicacao(fatos({ config: c }))).some((x) => x.codigo === 'SEM_MENSAGEM_DE_PROBLEMA')).toBe(false);
  });
});

describe('campoPreenchido', () => {
  it('texto conta depois do trim; lista conta com um item; base conta pelos vínculos', () => {
    const c = configDeTeste({ objetivo: { id: null, respostas: {} }, regras: { cliente: [], conduta: ['x'] } });
    expect(campoPreenchido(c, 'regras.cliente', { totalVinculos: 0 })).toBe(false);
    expect(campoPreenchido(c, 'regras.conduta', { totalVinculos: 0 })).toBe(true);
    expect(campoPreenchido(c, 'conhecimento.bases', { totalVinculos: 0 })).toBe(false);
    expect(campoPreenchido(c, 'conhecimento.bases', { totalVinculos: 2 })).toBe(true);
  });

  it('campo que ainda não existe na configuração dá undefined (quem cria o campo cria a regra dele)', () => {
    expect(campoPreenchido(completa(), 'horarios.faixas', { totalVinculos: 0 })).toBe(true);
    expect(campoPreenchido(configDeTeste({ horarios: { faixas: [], mensagemFora: '' } }), 'horarios.faixas', { totalVinculos: 0 })).toBe(false);
    expect(campoPreenchido(completa(), 'nao.existe', { totalVinculos: 0 })).toBeUndefined();
  });

  it('null conta como vazio', () => {
    const c = configDeTeste();
    c.ia.provedorId = null;
    expect(campoPreenchido(c, 'ia.provedorId', { totalVinculos: 0 })).toBe(false);
  });
});

describe('pendenciasDosObrigatorios', () => {
  it('obrigatório vazio gera CAMPO_OBRIGATORIO que bloqueia só a publicação, com o rótulo do campo', () => {
    const c = configDeTeste({ regras: { cliente: [], conduta: ['x'] } });
    expect(pendenciasDosObrigatorios(['regras.cliente'], c, { totalVinculos: 1 })).toEqual([
      { campo: 'regras.cliente', codigo: 'CAMPO_OBRIGATORIO', mensagem: 'Preencha as regras da empresa antes de publicar.', bloqueia: 'publicacao' },
    ]);
  });

  it('preenchido, ausente da configuração ou com regra própria não gera nada', () => {
    const c = configDeTeste({ objetivo: { id: null, respostas: {} } });
    c.identidade.nome = '';
    c.identidade.saudacao = '';
    expect(pendenciasDosObrigatorios(['objetivo.id', 'identidade.nome', 'identidade.saudacao', 'horarios.faixas'], c, { totalVinculos: 1 })).toEqual([]);
  });

  it('ids repetidos contam uma vez; a ordem é a da lista', () => {
    const c = configDeTeste({ regras: { cliente: [], conduta: [] } });
    const r = pendenciasDosObrigatorios(['regras.cliente', 'regras.conduta', 'regras.cliente'], c, { totalVinculos: 1 });
    expect(r.map((p) => p.campo)).toEqual(['regras.cliente', 'regras.conduta']);
  });

  it('os obrigatórios fixos (nome, saudação, horário) têm regra própria: SAU-3, HOR-3 e a validação de sempre', () => {
    for (const id of OBRIGATORIOS_FIXOS) expect(REGRA_DO_OBRIGATORIO[id], id).toBe('propria');
  });

  it('toda chave de REGRA_DO_OBRIGATORIO é um id que pode ser obrigatório (lista C2)', () => {
    for (const id of Object.keys(REGRA_DO_OBRIGATORIO)) expect(IDS_OBRIGAVEIS, id).toContain(id);
  });
});

describe('validarPublicacao com obrigatórios e bloqueia (C3)', () => {
  it('sem obrigatórios no perfil: nenhuma pendência nova', () => {
    const r = validarPublicacao(fatos({ config: configDeTeste({ objetivo: { id: null, respostas: {} } }) }));
    expect(todas(r).some((p) => p.codigo === 'CAMPO_OBRIGATORIO')).toBe(false);
  });

  it('obrigatório vazio: bloqueia a publicação mas deixa testar; a etapa do campo fica com ok=false', () => {
    const r = validarPublicacao(fatos({ obrigatorios: ['regras.cliente'], config: configDeTeste({ objetivo: { id: null, respostas: {} }, regras: { cliente: [], conduta: ['x'] } }) }));
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(true);
    const regras = r.etapas.find((e) => e.id === 'regras')!;
    expect(regras.ok).toBe(false);
    expect(regras.pendencias).toEqual([
      { etapa: 'regras', campo: 'regras.cliente', codigo: 'CAMPO_OBRIGATORIO', mensagem: 'Preencha as regras da empresa antes de publicar.', bloqueia: 'publicacao' },
    ]);
  });

  it('tudo preenchido: pode publicar e testar', () => {
    const r = validarPublicacao(fatos({ obrigatorios: [...OBRIGATORIOS_FIXOS, 'regras.cliente', 'conhecimento.bases'] }));
    expect(todas(r).filter(bloqueiaPublicacao)).toEqual([]);
    expect(r.podePublicar).toBe(true);
    expect(r.podeTestar).toBe(true);
  });

  it('objetivo obrigatório tem regra própria na etapa do objetivo: OBJETIVO_OBRIGATORIO bloqueia só a publicação, sem CAMPO_OBRIGATORIO', () => {
    const r = validarPublicacao(fatos({ obrigatorios: ['objetivo.id'], objetivosCatalogo: ['qualificar'], config: configDeTeste({ objetivo: { id: null, respostas: {} } }) }));
    const pend = r.etapas.find((e) => e.id === 'objetivo')!.pendencias;
    expect(pend.map((p) => p.codigo)).toEqual(['OBJETIVO_OBRIGATORIO']);
    expect(pend[0]!.bloqueia).toBe('publicacao');
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(true);
  });

  it('base obrigatória sem vínculo vira bloqueio na etapa conhecimento, sem repetir o aviso SEM_BASES', () => {
    const r = validarPublicacao(fatos({ obrigatorios: ['conhecimento.bases'], totalVinculos: 0 }));
    const codigos = r.etapas.find((e) => e.id === 'conhecimento')!.pendencias.map((p) => p.codigo);
    expect(codigos).toContain('CAMPO_OBRIGATORIO');
    expect(codigos).not.toContain('SEM_BASES');
  });

  it('as bloqueantes de antes viram teste_e_publicacao e tiram também o podeTestar', () => {
    const c = completa();
    c.ia.modelo = '';
    const r = validarPublicacao(fatos({ config: c }));
    const modelo = todas(r).find((p) => p.codigo === 'MODELO_OBRIGATORIO')!;
    expect(modelo.bloqueia).toBe('teste_e_publicacao');
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(false);
  });

  it('nome do agente vazio bloqueia só a publicação: aparece no passo 1 ("Quem é o agente", G4) e o agente continua testável', () => {
    const c = completa();
    c.identidade.nome = '';
    const r = validarPublicacao(fatos({ config: c }));
    expect(r.etapas.find((e) => e.id === 'identidade')!.pendencias).toEqual([]);
    const nome = r.etapas.find((e) => e.id === 'quem')!.pendencias.find((p) => p.codigo === 'NOME_OBRIGATORIO')!;
    expect(nome.bloqueia).toBe('publicacao');
    expect(nome.mensagem).toBe('Dê um nome ao agente. É assim que ele se apresenta.');
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(true);
  });

  it('aviso não tem o campo bloqueia e não impede nada', () => {
    const r = validarPublicacao(fatos({ config: configDeTeste({ objetivo: { id: null, respostas: {} } }) }));
    const aviso = todas(r).find((p) => p.codigo === 'SEM_OBJETIVO')!;
    expect('bloqueia' in aviso).toBe(false);
    expect(bloqueiaPublicacao(aviso)).toBe(false);
    expect(bloqueiaTeste(aviso)).toBe(false);
  });

  it('ninguém devolve mais o booleano bloqueante', () => {
    const c = completa();
    c.identidade.nome = '';
    const r = validarPublicacao(fatos({ config: c, obrigatorios: ['regras.cliente'], canalConfigurado: false }));
    expect(todas(r).some((p) => 'bloqueante' in p)).toBe(false);
  });
});
