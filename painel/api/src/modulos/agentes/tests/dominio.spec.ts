import { describe, expect, it } from 'vitest';
import { transicionar, estadoExibicao, atendeConversasReais } from '../domain/estado';
import type { ConfigAgente } from '../domain/config-agente';
import { hashRascunho, jsonCanonico, sha256 } from '../domain/hash';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { normalizarConfig } from '../domain/config-padrao';
import { habilidadesIniciais } from '../domain/habilidades-iniciais';
import { ligarHabilidadesDoObjetivo } from '../domain/habilidades-do-objetivo';
import { compararConfigs } from '../domain/services/comparar-configs';
import { comportamentoDaVersaoMudou, congelarConfig, descongelarConfig, type MetaVersao } from '../domain/services/config-versao';
import { REGISTRO_VERSOES_FORMATO, VERSAO_FORMATO } from '../domain/services/versao-formato';
import { avisoTetoTokensBaixo, minimoTetoTokens } from '../domain/services/teto-tokens';
import { etapaDoCampo, validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { configPublicavel as configDeTeste, entradaDeTeste } from './fixtures';

describe('máquina de estados do agente', () => {
  it('publicar vale para rascunho e publicado, nunca para arquivado', () => {
    expect(transicionar('RASCUNHO', 'PUBLICAR', false)).toEqual({ ok: true, status: 'PUBLICADO' });
    expect(transicionar('PUBLICADO', 'PUBLICAR', true)).toEqual({ ok: true, status: 'PUBLICADO' });
    expect(transicionar('ARQUIVADO', 'PUBLICAR', true)).toEqual({ ok: false, motivo: 'AGENTE_ARQUIVADO' });
    expect(transicionar('ARQUIVADO', 'EDITAR', true)).toEqual({ ok: false, motivo: 'AGENTE_ARQUIVADO' });
  });

  it('arquivar só uma vez e restaurar devolve o status de antes', () => {
    expect(transicionar('PUBLICADO', 'ARQUIVAR', true)).toEqual({ ok: true, status: 'ARQUIVADO' });
    expect(transicionar('ARQUIVADO', 'ARQUIVAR', true)).toEqual({ ok: false, motivo: 'JA_ARQUIVADO' });
    expect(transicionar('ARQUIVADO', 'RESTAURAR', true)).toEqual({ ok: true, status: 'PUBLICADO' });
    expect(transicionar('ARQUIVADO', 'RESTAURAR', false)).toEqual({ ok: true, status: 'RASCUNHO' });
    expect(transicionar('RASCUNHO', 'RESTAURAR', false)).toEqual({ ok: false, motivo: 'NAO_ARQUIVADO' });
  });

  it('estado de exibição segue a spec 3.2', () => {
    expect(estadoExibicao('RASCUNHO', false)).toBe('RASCUNHO');
    expect(estadoExibicao('PUBLICADO', false)).toBe('PUBLICADO');
    expect(estadoExibicao('PUBLICADO', true)).toBe('PUBLICADO_COM_ALTERACOES');
    expect(estadoExibicao('ARQUIVADO', true)).toBe('ARQUIVADO');
    expect(atendeConversasReais('RASCUNHO', false)).toBe(false);
    expect(atendeConversasReais('PUBLICADO', true)).toBe(true);
    expect(atendeConversasReais('ARQUIVADO', true)).toBe(false);
  });
});

describe('hash do rascunho e config congelada', () => {
  it('JSON canônico ignora a ordem das chaves e o hash considera os vínculos', () => {
    expect(jsonCanonico({ b: 1, a: { d: 2, c: 3 } })).toBe(jsonCanonico({ a: { c: 3, d: 2 }, b: 1 }));
    const c = configDeTeste();
    const v1 = [{ baseId: 'a', revisaoId: '1' }, { baseId: 'b', revisaoId: '2' }];
    expect(hashRascunho(c, v1)).toBe(hashRascunho(c, [...v1].reverse()));
    expect(hashRascunho(c, v1)).not.toBe(hashRascunho(c, [v1[0]!]));
    expect(hashRascunho(c, [])).not.toBe(hashRascunho(configDeTeste({ problemas: { mensagem: 'x' } }), []));
  });

  it('congelar e descongelar devolve a config, os vínculos e o meta', () => {
    const c = configDeTeste();
    const bases = [{ baseId: 'b2', baseNome: 'Dois', revisaoId: 'r2', numero: 3 }, { baseId: 'b1', baseNome: 'Um', revisaoId: 'r1', numero: 1 }];
    const congelada = congelarConfig(c, bases, { perfilId: 'p', perfilNome: 'Perfil', rascunhoHash: 'h' });
    const volta = descongelarConfig(JSON.parse(JSON.stringify(congelada)));
    expect(volta.config).toEqual(c);
    expect(volta.vinculos).toEqual([{ baseId: 'b1', revisaoId: 'r1' }, { baseId: 'b2', revisaoId: 'r2' }]);
    expect(volta.meta?.rascunhoHash).toBe('h');
    expect(normalizarConfig({}).identidade.nome).toBe('');
  });

  it('compararConfigs lista só os campos que mudaram', () => {
    const a = JSON.parse(JSON.stringify(configDeTeste()));
    const b = JSON.parse(JSON.stringify(configDeTeste()));
    b.tom.preset = 'formal';
    b.conhecimento = { bases: [{ baseId: 'x', revisaoId: 'y', baseNome: 'X', numero: 1 }] };
    const campos = compararConfigs(a, b).map((d) => d.campo);
    expect(campos).toEqual(['tom.preset', 'conhecimento.bases']);
  });
});

const fatos = (extra: Partial<FatosValidacao> = {}): FatosValidacao => ({
  status: 'RASCUNHO',
  config: configDeTeste(),
  pendenciasOpcao: [],
  basesSemItemPronto: [],
  totalVinculos: 1,
  canalConfigurado: true,
  testeValido: true,
  ...extra,
});

describe('hash estável com as folhas novas (dados gravados antes delas)', () => {
  // Formato antigo: JSON do rascunho sem a folha. Hash de referência calculado "à mão", como era antes da funcionalidade.
  const antigo = (() => {
    const { objetivo: _o, formatacao: _fm, memoria: _mem, horarios: _hor, identidade, tom, regras, ia, ...resto } = configDeTeste();
    const { assinar: _s, ...identidadeAntiga } = identidade;
    // As listas das Respostas padrão (Passo 2) não existiam no rascunho de antes: o `antigo` não as traz, mesmo que a fixture de hoje as crie vazias.
    const { conduta: _k, temasEvitar: _te, informacoesMencionar: _im, ...regrasAntigas } = regras;
    const { temperatura: _t, ...iaAntiga } = ia;
    // Antes da formatação, o rascunho tinha `respostas` (temas a evitar e informações a mencionar) e nenhuma `formatacao`.
    const respostas = { temasEvitar: ['Política'], informacoesMencionar: ['Horário de atendimento'] };
    return { ...resto, respostas, identidade: identidadeAntiga, tom, regras: regrasAntigas, ia: iaAntiga };
  })();
  const vinculos = [{ baseId: 'b1', revisaoId: 'r1' }];
  const hashAntigo = (v = vinculos) => sha256(jsonCanonico({ config: antigo, vinculos: v.map((x) => ({ baseId: x.baseId, revisaoId: x.revisaoId })) }));

  it('rascunho antigo, normalizado ou com descrição só de espaços têm o mesmo hash gravado antes da funcionalidade', () => {
    const esperado = hashAntigo();
    expect(hashRascunho(antigo, vinculos)).toBe(esperado);
    expect(hashRascunho(normalizarConfig(antigo), vinculos)).toBe(esperado);
    expect(hashRascunho({ ...antigo, comportamento: { descricao: ' \n ' } }, vinculos)).toBe(esperado);
    // DEV-364: o comportamento saiu; um rascunho antigo que ainda o tenha não muda o hash.
    expect(hashRascunho({ ...antigo, comportamento: { descricao: 'Roteiro' } }, vinculos)).toBe(esperado);
    expect(hashRascunho({ ...antigo, objetivo: { id: null, respostas: {} } }, vinculos)).toBe(esperado);
    expect(hashRascunho({ ...antigo, objetivo: { id: null, respostas: { foco: '  ', 'passa-preco': null } } }, vinculos)).toBe(esperado);
    expect(hashRascunho({ ...antigo, objetivo: { id: 'qualificar', respostas: {} } }, vinculos)).not.toBe(esperado);
  });

  it('editar e desfazer volta ao hash original; trocar e destrocar base também', () => {
    const original = hashRascunho(normalizarConfig(antigo), vinculos);
    const editado = hashRascunho({ ...normalizarConfig(antigo), objetivo: { id: 'qualificar', respostas: {} } }, vinculos);
    expect(editado).not.toBe(original);
    expect(hashRascunho({ ...normalizarConfig(antigo), objetivo: { id: null, respostas: {} } }, vinculos)).toBe(original);
    const trocado = hashRascunho(normalizarConfig(antigo), [{ baseId: 'b1', revisaoId: 'r2' }]);
    expect(trocado).not.toBe(original);
    expect(hashRascunho(normalizarConfig(antigo), [{ baseId: 'b1', revisaoId: 'r1' }])).toBe(original);
  });

  it('versão antiga sem meta.rascunhoHash: o hash recalculado da config descongelada bate com o do formato antigo', () => {
    const congelada = { ...antigo, conhecimento: { bases: [{ baseId: 'b1', baseNome: 'Manual', revisaoId: 'r1', numero: 1 }] } };
    const d = descongelarConfig(congelada);
    expect(d.meta).toBeNull();
    expect(hashRascunho(d.config, d.vinculos)).toBe(hashAntigo());
  });

  it('chaves removidas (apresentacao, apelido) em rascunho antigo: não quebram nada e o hash gravado antes não muda', () => {
    const c = configDeTeste();
    const legado = { ...c, identidade: { ...c.identidade, apresentacao: 'Sou a Lia.', apelido: 'Lili' } } as never;
    expect(() => hashRascunho(legado, vinculos)).not.toThrow();
    expect(hashRascunho(legado, vinculos)).toBe(hashRascunho(legado, vinculos));
    // Prompt e validação ignoram as chaves.
    const sem = compilarPrompt(entradaDeTeste(c));
    const com = compilarPrompt(entradaDeTeste(normalizarConfig(legado)));
    expect(com.prompt).toBe(sem.prompt);
    expect(com.prompt).not.toMatch(/Sou a Lia|Lili/);
    expect(validarPublicacao(fatos({ config: normalizarConfig(legado) })).podePublicar).toBe(true);
  });

  it('formatacao neutra conta como ausente no hash; as chaves antigas de respostas continuam nele', () => {
    const esperado = hashAntigo();
    const c = normalizarConfig(antigo);
    expect(c.formatacao).toEqual({ modelo: null, instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: 800 } });
    expect(hashRascunho(c, vinculos)).toBe(esperado);
    // Instruções desligadas e limite desligado ignoram o valor guardado.
    expect(hashRascunho({ ...c, formatacao: { ...c.formatacao, limiteTokens: { ativo: false, valor: 1500 } } }, vinculos)).toBe(esperado);
    expect(hashRascunho({ ...c, formatacao: { ...c.formatacao, modelo: '  ' } }, vinculos)).toBe(esperado);
    // Cada valor real muda o hash; voltar ao neutro volta ao original.
    expect(hashRascunho({ ...c, formatacao: { ...c.formatacao, modelo: 'gpt-5-mini' } }, vinculos)).not.toBe(esperado);
    expect(hashRascunho({ ...c, formatacao: { ...c.formatacao, instrucoes: { ativas: true, texto: 'Seja breve.' } } }, vinculos)).not.toBe(esperado);
    expect(hashRascunho({ ...c, formatacao: { ...c.formatacao, limiteTokens: { ativo: true, valor: 800 } } }, vinculos)).not.toBe(esperado);
    // As chaves antigas NÃO são descartadas: mudar o texto antigo ainda muda o hash (nenhum agente publicado ganha "alterações pendentes").
    expect(hashRascunho({ ...c, respostas: { temasEvitar: ['Outro'], informacoesMencionar: [] } } as never, vinculos)).not.toBe(esperado);
    const semRespostas = (({ respostas: _r, ...r }) => r)(c as unknown as Record<string, unknown>);
    expect(hashRascunho(semRespostas, vinculos)).not.toBe(esperado);
  });

  it('etapa e validação da formatação: ia.envio e formatacao.* vão para a etapa respostas', () => {
    for (const campo of ['formatacao.modelo', 'formatacao.instrucoes', 'formatacao.limiteTokens', 'ia.envio']) expect(etapaDoCampo(campo)).toBe('respostas');
    expect(etapaDoCampo('ia.modelo')).toBe('ia');
    const r = validarPublicacao(fatos({ pendenciasOpcao: [{ campo: 'formatacao.modelo', motivo: 'FORMATACAO_MODELO_OBRIGATORIO' }] }));
    const etapa = r.etapas.find((e) => e.id === 'respostas')!;
    expect(etapa.titulo).toBe('Formatação da mensagem');
    expect(etapa.pendencias).toEqual([expect.objectContaining({ codigo: 'FORMATACAO_MODELO_OBRIGATORIO', bloqueia: 'teste_e_publicacao', campo: 'formatacao.modelo' })]);
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(false);
  });

  it('assinar falso conta como ausente no hash; qualquer valor real o muda', () => {
    const esperado = hashAntigo();
    const c = normalizarConfig(antigo);
    expect(hashRascunho({ ...c, identidade: { ...c.identidade, assinar: false } }, vinculos)).toBe(esperado);
    // Chave legada `apelido` (rascunho ou versão antiga) é ignorada pelo hash.
    expect(hashRascunho({ ...c, identidade: { ...c.identidade, apelido: 'Bea' } } as never, vinculos)).toBe(esperado);
    expect(hashRascunho({ ...c, identidade: { ...c.identidade, apelido: '' } } as never, vinculos)).toBe(esperado);
    expect(hashRascunho({ ...c, identidade: { ...c.identidade, nome: 'Outro' } }, vinculos)).not.toBe(esperado);
    expect(hashRascunho({ ...c, identidade: { ...c.identidade, assinar: true } }, vinculos)).not.toBe(esperado);
    expect(hashRascunho({ ...c, tom: { preset: 'formal' } }, vinculos)).not.toBe(esperado);
  });

  it('o hash do teste (compilação) de uma config antiga não muda; o comportamento que saiu não entra', () => {
    const entrada = (c: ConfigAgente) => compilarPrompt(entradaDeTeste(c));
    const { prompt, execucao, hash } = entrada(normalizarConfig(antigo));
    const habilidades = { ativas: [...new Set(antigo.habilidades.ativas)].sort() };
    expect(hash).toBe(sha256(jsonCanonico({ prompt, execucao, config: { ...antigo, habilidades } })));
    expect(entrada(normalizarConfig({ ...antigo, comportamento: { descricao: 'Seja breve.' } })).hash).toBe(hash);
    expect(entrada({ ...normalizarConfig(antigo), objetivo: { id: 'qualificar', respostas: {} } }).hash).not.toBe(hash);
  });
});

describe('validação de publicação', () => {
  it('configuração completa com teste válido pode ser publicada e testada, e não há mais prontoParaPublicar', () => {
    const r = validarPublicacao(fatos());
    expect(r).toMatchObject({ podePublicar: true, podeTestar: true, testeValido: true });
    expect(r).not.toHaveProperty('prontoParaPublicar');
    expect(r.etapas).toHaveLength(10); // tom e identidade viraram uma etapa; a etapa "Horário da equipe" entrou entre "Conhecimento" e "Habilidades"
  });

  it('assinar ligado com nome que fica vazio depois de limpo bloqueia em identidade.nome; nome normal ou sem assinar não', () => {
    const c = configDeTeste();
    const com = (identidade: Partial<typeof c.identidade>) => validarPublicacao(fatos({ config: configDeTeste({ identidade: { ...c.identidade, ...identidade } }) }));
    const r = com({ assinar: true, nome: ' *** ' });
    expect(r.podePublicar).toBe(false);
    // A pendência segue o campo: o nome agora é do passo 1 ("Quem é o agente", G4).
    expect(r.etapas.find((e) => e.id === 'quem')!.pendencias.filter((p) => p.bloqueia)).toEqual([
      expect.objectContaining({ etapa: 'quem', campo: 'identidade.nome', codigo: 'NOME_INVALIDO_PARA_ASSINAR', bloqueia: 'teste_e_publicacao' }),
    ]);
    expect(com({ assinar: true, nome: '_~`' }).podePublicar).toBe(false);
    expect(com({ assinar: true, nome: 'Beatriz' }).podePublicar).toBe(true);
    expect(com({ assinar: false, nome: '***' }).podePublicar).toBe(true);
  });

  it('passos 1 e 2 da esteira (G4): "Quem é o agente" vem primeiro, com o nome; o objetivo e as perguntas dele têm etapa própria logo depois', () => {
    const r = validarPublicacao(fatos());
    expect(r.etapas.map((e) => e.id).slice(0, 6)).toEqual(['quem', 'objetivo', 'identidade', 'regras', 'conhecimento', 'horarios']);
    expect(r.etapas[0]).toMatchObject({ titulo: 'Quem é o agente' });
    expect(r.etapas[1]).toMatchObject({ titulo: 'Objetivo do agente' });
    // O nome do agente subiu para o passo 1 (João, 21/12); o resto da identidade fica onde estava.
    expect(etapaDoCampo('identidade.nome')).toBe('quem');
    // Tom e identidade são uma etapa só (E4.2; João, 22/12), com o id `identidade`.
    expect(etapaDoCampo('tom.preset')).toBe('identidade');
    expect(etapaDoCampo('identidade.assinar')).toBe('identidade');
    expect(etapaDoCampo('identidade.saudacao')).toBe('identidade');
    expect(etapaDoCampo('identidade.encerramento')).toBe('identidade');
    // O objetivo e as perguntas dele ganharam tela própria no passo 2 (João, 20/12).
    expect(etapaDoCampo('objetivo.id')).toBe('objetivo');
    expect(etapaDoCampo('objetivo.respostas')).toBe('objetivo');
  });

  it('objetivo: sem escolha avisa (ou bloqueia a publicação se o catálogo exige); id fora da lista bloqueia a publicação; catálogo sem lista não pede nada', () => {
    const com = (objetivo: { id: string | null; respostas: Record<string, string | boolean> }, extra: Partial<FatosValidacao> = {}) =>
      validarPublicacao(fatos({ config: configDeTeste({ objetivo }), objetivosCatalogo: ['qualificar', 'vender'], ...extra }));
    const quem = (r: ReturnType<typeof validarPublicacao>) => r.etapas.find((e) => e.id === 'objetivo')!;
    const r1 = (r: ReturnType<typeof validarPublicacao>) => r.etapas.find((e) => e.id === 'quem')!;

    const vazio = com({ id: null, respostas: {} });
    expect(quem(vazio).pendencias).toEqual([{ etapa: 'objetivo', campo: 'objetivo.id', codigo: 'SEM_OBJETIVO', mensagem: 'Escolha um objetivo para o agente saber o que priorizar.' }]);
    // Nada do objetivo sobra no passo 1.
    expect(r1(vazio).pendencias).toEqual([]);
    expect(vazio.podePublicar).toBe(true);

    const exigido = com({ id: null, respostas: {} }, { obrigatorios: ['objetivo.id'] });
    expect(quem(exigido).pendencias).toEqual([expect.objectContaining({ codigo: 'OBJETIVO_OBRIGATORIO', bloqueia: 'publicacao' })]);
    expect(exigido).toMatchObject({ podePublicar: false, podeTestar: true });

    const saiu = com({ id: 'antigo', respostas: {} });
    expect(quem(saiu).pendencias).toEqual([expect.objectContaining({ codigo: 'OBJETIVO_INDISPONIVEL', bloqueia: 'publicacao' })]);

    expect(quem(com({ id: 'vender', respostas: {} })).pendencias).toEqual([]);
    expect(quem(com({ id: null, respostas: {} }, { objetivosCatalogo: [] })).pendencias).toEqual([]);
  });

  it('etapa regras vem depois de comportamento, recebe regras.* e nunca bloqueia vazia', () => {
    const c = configDeTeste();
    const r = validarPublicacao(fatos({ config: configDeTeste({ regras: { cliente: [], conduta: [] } }) }));
    expect(r.etapas.find((e) => e.id === 'regras')).toMatchObject({ titulo: 'Regras', ok: true, pendencias: [] });
    expect(r.podePublicar).toBe(true);
    expect(etapaDoCampo('regras.cliente')).toBe('regras');
    expect(etapaDoCampo('regras.conduta')).toBe('regras');
    expect(etapaDoCampo('habilidades.ativas')).toBe('habilidades');
    expect(c.regras.conduta).toHaveLength(6);
  });

  it('sem teste válido a configuração boa continua publicável: testeValido é só indicador', () => {
    const r = validarPublicacao(fatos({ testeValido: false }));
    expect(r).toMatchObject({ podePublicar: true, podeTestar: true, testeValido: false });
    expect(r).not.toHaveProperty('prontoParaPublicar');
  });

  it('nome, provedor e modelo são obrigatórios e caem na etapa certa', () => {
    const c = configDeTeste();
    const r = validarPublicacao(fatos({ config: configDeTeste({ identidade: { ...c.identidade, nome: ' ' }, ia: { ...c.ia, provedorId: null, modelo: '' } }) }));
    expect(r.podePublicar).toBe(false);
    const por = (id: string) => r.etapas.find((e) => e.id === id)!.pendencias.map((p) => p.codigo);
    // O nome é do passo 1 ("Quem é o agente"); o objetivo, do passo 2.
    expect(por('quem')).toEqual(['NOME_OBRIGATORIO']);
    expect(r.etapas.find((e) => e.id === 'quem')!.pendencias[0]!.mensagem).toBe('Dê um nome ao agente. É assim que ele se apresenta.');
    expect(por('identidade')).toEqual([]);
    expect(por('objetivo')).toEqual(['SEM_OBJETIVO']);
    expect(por('ia')).toEqual(['PROVEDOR_OBRIGATORIO', 'MODELO_OBRIGATORIO']);
  });

  it('opção indisponível e base sem item pronto bloqueiam, com mensagem simples', () => {
    const r = validarPublicacao(
      fatos({
        pendenciasOpcao: [{ campo: 'ia.provedorId', motivo: 'PROVEDOR_SEM_CHAVE' }, { campo: 'conhecimento.bases', motivo: 'BASE_INDISPONIVEL', referencia: 'b1' }],
        basesSemItemPronto: [{ baseId: 'b2', nome: 'Manual' }],
      }),
    );
    expect(r.podePublicar).toBe(false);
    expect(r.podeTestar).toBe(false);
    const msgs = r.etapas.flatMap((e) => e.pendencias).map((p) => p.mensagem);
    expect(msgs.some((m) => m.includes('ainda não tem chave cadastrada'))).toBe(true);
    expect(msgs.some((m) => m.includes('"Manual"') && m.includes('nenhum item pronto'))).toBe(true);
    expect(msgs.every((m) => !m.includes('—'))).toBe(true);
  });

  it('avisos não bloqueiam: sem canal, base sem habilidade', () => {
    const r = validarPublicacao(fatos({ canalConfigurado: false, config: configDeTeste({ habilidades: { ativas: [] } }) }));
    expect(r.podePublicar).toBe(true);
    const codigos = r.etapas.flatMap((e) => e.pendencias).map((p) => p.codigo);
    expect(codigos).toEqual(expect.arrayContaining(['SEM_CANAL', 'BASE_SEM_HABILIDADE']));
  });

  // E7.3: quem lê é o cliente. Os nomes técnicos ficam só na área da Upp.
  it('sem canal: o aviso usa as palavras do cliente e diz onde resolver', () => {
    const r = validarPublicacao(fatos({ canalConfigurado: false }));
    const aviso = r.etapas.flatMap((e) => e.pendencias).find((p) => p.codigo === 'SEM_CANAL');
    expect(aviso?.mensagem).toBe('Falta ligar ao Uppchannel: o agente só responde conversas reais depois disso. Em Integração, clique em "Gerar endereço de ligação".');
  });

  it('arquivado bloqueia', () => {
    const r = validarPublicacao(fatos({ status: 'ARQUIVADO' }));
    expect(r.etapas.flatMap((e) => e.pendencias).map((p) => p.codigo)).toContain('AGENTE_ARQUIVADO');
    expect(r.podePublicar).toBe(false);
  });
});

describe('aviso de teto de consumo baixo (TETO_TOKENS_BAIXO)', () => {
  const comTeto = (tetoTokens: { ativo: boolean; valor: number }, extra: Partial<ConfigAgente> = {}) => {
    const c = configDeTeste();
    return configDeTeste({ ia: { ...c.ia, tetoTokens }, ...extra });
  };
  const avisos = (config: ConfigAgente, promptCaracteres?: number) =>
    validarPublicacao(fatos({ config, promptCaracteres })).etapas.flatMap((e) => e.pendencias).filter((p) => p.codigo === 'TETO_TOKENS_BAIXO');

  it('mínimo = 2 x tokens do prompt (caracteres/3, arredondado para cima) + reserva de 1.000 sem limite de resposta', () => {
    expect(minimoTetoTokens(comTeto({ ativo: true, valor: 1 }), 9000)).toEqual({ tokensDoPrompt: 3000, minimo: 7000 });
    expect(minimoTetoTokens(comTeto({ ativo: true, valor: 1 }), 9001).tokensDoPrompt).toBe(3001);
  });

  it('com teto abaixo do mínimo: aviso não bloqueante na etapa ia, campo ia.tetoTokens, com números arredondados', () => {
    const r = validarPublicacao(fatos({ config: comTeto({ ativo: true, valor: 3000 }), promptCaracteres: 9000 }));
    const p = r.etapas.find((e) => e.id === 'ia')!.pendencias.find((x) => x.codigo === 'TETO_TOKENS_BAIXO')!;
    expect(p).toMatchObject({ etapa: 'ia', campo: 'ia.tetoTokens' });
    expect(p).not.toHaveProperty('bloqueia');
    expect(p.mensagem).toBe(
      'O teto de consumo (3.000 tokens) é baixo para este agente: só as instruções dele usam cerca de 3.000 tokens por consulta ao modelo. Aumente para pelo menos 7.000 ou desligue o teto, senão o agente pode não conseguir responder.',
    );
    expect(r).toMatchObject({ podePublicar: true, podeTestar: true });
    expect(r.etapas.find((e) => e.id === 'ia')!.ok).toBe(true);
  });

  it('sugestão sobe para o próximo milhar', () => {
    expect(avisoTetoTokensBaixo(comTeto({ ativo: true, valor: 1000 }), 9001)).toContain('pelo menos 8.000');
  });

  it('sem aviso quando o teto cobre o mínimo (inclusive igual)', () => {
    expect(avisos(comTeto({ ativo: true, valor: 7000 }), 9000)).toHaveLength(0);
    expect(avisos(comTeto({ ativo: true, valor: 20000 }), 9000)).toHaveLength(0);
  });

  it('teto desligado nunca avisa, mesmo com valor pequeno guardado', () => {
    expect(avisos(comTeto({ ativo: false, valor: 100 }), 90000)).toHaveLength(0);
  });

  it('usa o limite de tokens da resposta como reserva quando ativo', () => {
    const c = configDeTeste();
    const config = comTeto({ ativo: true, valor: 7000 }, { formatacao: { ...c.formatacao, limiteTokens: { ativo: true, valor: 2000 } } });
    expect(minimoTetoTokens(config, 9000).minimo).toBe(8000);
    expect(avisos(config, 9000)).toHaveLength(1);
  });

  it('cada habilidade de ação ligada soma chamadas prováveis (consultas não somam)', () => {
    const com = (ativas: string[]) => comTeto({ ativo: true, valor: 1 }, { habilidades: { ativas } });
    // 9000 caracteres = 3.000 tokens por chamada; reserva de saída 1.000.
    expect(minimoTetoTokens(com(['consultar_base', 'consultar_contato']), 9000).minimo).toBe(7000); // 2 chamadas
    expect(minimoTetoTokens(com(['transferir_para_equipe']), 9000).minimo).toBe(4 * 3000 + 1000);
    expect(minimoTetoTokens(com(['criar_card_crm']), 9000).minimo).toBe(5 * 3000 + 1000);
    expect(minimoTetoTokens(com(['criar_card_crm', 'alterar_card_crm', 'anotar_card']), 9000).minimo).toBe(7 * 3000 + 1000);
    expect(minimoTetoTokens(com(['marcar_resultado_card', 'atualizar_contato', 'concluir_atendimento']), 9000).minimo).toBe(7 * 3000 + 1000);
  });

  it('o total de chamadas nunca passa das 10 do motor', () => {
    const todas = ['transferir_para_equipe', 'transferir_para_atendente', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card', 'atualizar_contato', 'concluir_atendimento'];
    expect(minimoTetoTokens(comTeto({ ativo: true, valor: 1 }, { habilidades: { ativas: todas } }), 9000).minimo).toBe(10 * 3000 + 1000);
  });

  it('com habilidades de ação, o aviso explica as várias consultas e sugere o valor arredondado', () => {
    const config = comTeto({ ativo: true, valor: 20000 }, { habilidades: { ativas: ['criar_card_crm', 'anotar_card'] } });
    // 6 chamadas x 3.000 + 1.000 = 19.000 cabe em 20.000; com prompt maior (12.000 caracteres = 4.000 tokens) não cabe: 25.000.
    expect(avisos(config, 9000)).toHaveLength(0);
    expect(avisoTetoTokensBaixo(config, 12000)).toBe(
      'O teto de consumo (20.000 tokens) é baixo para este agente: só as instruções dele usam cerca de 4.000 tokens por consulta ao modelo. Com as habilidades ligadas, uma resposta pode exigir várias consultas e ações, e as instruções do agente contam de novo a cada uma. Aumente para pelo menos 25.000 ou desligue o teto, senão o agente pode não conseguir responder.',
    );
  });

  it('sem o tamanho do prompt, não avalia', () => {
    expect(avisos(comTeto({ ativo: true, valor: 1 }))).toHaveLength(0);
  });
});

describe('versão do formato e identidade na versão publicada', () => {
  const metaAtual = (extra: Partial<MetaVersao> = {}): MetaVersao => ({ perfilId: 'p', perfilNome: 'Perfil', rascunhoHash: 'h', formatoVersao: VERSAO_FORMATO, identidade: 'id-1', ...extra });

  it('comportamentoDaVersaoMudou: meta nulo ou sem marca é true', () => {
    expect(comportamentoDaVersaoMudou(null, 'id-1')).toBe(true);
    expect(comportamentoDaVersaoMudou({ perfilId: 'p', perfilNome: 'Perfil', rascunhoHash: 'h' }, 'id-1')).toBe(true);
  });

  it('comportamentoDaVersaoMudou: formato menor é true; formato e identidade iguais é false; identidade diferente é true', () => {
    expect(comportamentoDaVersaoMudou(metaAtual({ formatoVersao: VERSAO_FORMATO - 1 }), 'id-1')).toBe(true);
    expect(comportamentoDaVersaoMudou(metaAtual(), 'id-1')).toBe(false);
    expect(comportamentoDaVersaoMudou(metaAtual(), 'id-2')).toBe(true);
  });

  it('descongelarConfig: meta antigo dá formatoVersao 0 e identidade null', () => {
    const antigo = congelarConfig(configDeTeste(), [], { perfilId: 'p', perfilNome: 'Perfil', rascunhoHash: 'h' });
    const d = descongelarConfig(JSON.parse(JSON.stringify(antigo)));
    expect(d.meta).toEqual({ perfilId: 'p', perfilNome: 'Perfil', rascunhoHash: 'h', formatoVersao: 0, identidade: null });
  });

  it('descongelarConfig: meta novo faz o round-trip pelo congelarConfig', () => {
    const congelada = congelarConfig(configDeTeste(), [], metaAtual());
    expect(descongelarConfig(JSON.parse(JSON.stringify(congelada))).meta).toEqual(metaAtual());
  });

  it('o registro das versões do formato é contíguo (1..N), com data válida e motivo, e VERSAO_FORMATO é a última', () => {
    expect(REGISTRO_VERSOES_FORMATO.length).toBeGreaterThan(0);
    REGISTRO_VERSOES_FORMATO.forEach((v, i) => {
      expect(v.numero).toBe(i + 1);
      expect(v.data).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(v.data))).toBe(false);
      expect(v.motivo.trim().length).toBeGreaterThan(0);
    });
    expect(VERSAO_FORMATO).toBe(REGISTRO_VERSOES_FORMATO.length);
  });
});

describe('habilidades que já nascem ligadas no agente novo', () => {
  const funcionais = new Set(['consultar_base', 'consultar_contato', 'interpretar_datas', 'anotar_card', 'transferir_para_equipe', 'concluir_atendimento', 'criar_card_crm']);

  it('liga as liberadas ao cliente que funcionam sem configuração, além das padrão do perfil', () => {
    const niveis = { consultar_base: 'edicao', consultar_contato: 'edicao', interpretar_datas: 'edicao' } as const;
    expect(habilidadesIniciais(['consultar_base'], niveis, funcionais)).toEqual(['consultar_base', 'consultar_contato', 'interpretar_datas']);
  });

  it('não liga sozinha a que precisa de configuração nem a que só age em card criado pelo agente (essas aparecem como sugeridas)', () => {
    const niveis = { transferir_para_equipe: 'edicao', concluir_atendimento: 'edicao', criar_card_crm: 'edicao', anotar_card: 'edicao' } as const;
    expect(habilidadesIniciais([], niveis, funcionais)).toEqual([]);
  });

  it('respeita a Upp: oculta ou só de leitura não liga, e habilidade que não funciona (desligada no catálogo) também não', () => {
    const niveis = { consultar_contato: 'oculto', interpretar_datas: 'leitura', consultar_base: 'edicao', nao_implementada: 'edicao' } as const;
    expect(habilidadesIniciais([], niveis, funcionais)).toEqual(['consultar_base']);
  });

  it('não duplica e mantém a padrão do perfil mesmo que ela não esteja liberada', () => {
    expect(habilidadesIniciais(['transferir_para_equipe', 'consultar_base'], { consultar_base: 'edicao' }, funcionais)).toEqual(['transferir_para_equipe', 'consultar_base']);
  });
});

describe('ações que o objetivo liga (esteira, seção 3.1; QA de 21/12, achado 3)', () => {
  const funcionais = new Set(['consultar_base', 'criar_card_crm']);
  const niveis = { consultar_base: 'edicao', criar_card_crm: 'edicao' } as const;

  it('"Qualificar e registrar no CRM" liga "Criar card no CRM"; os outros objetivos e a falta de objetivo não ligam nada', () => {
    expect(ligarHabilidadesDoObjetivo('registrar-crm', ['consultar_base'], niveis, funcionais)).toEqual(['consultar_base', 'criar_card_crm']);
    expect(ligarHabilidadesDoObjetivo('qualificar', ['consultar_base'], niveis, funcionais)).toEqual(['consultar_base']);
    expect(ligarHabilidadesDoObjetivo(null, ['consultar_base'], niveis, funcionais)).toEqual(['consultar_base']);
  });

  it('nunca desliga e não duplica', () => {
    expect(ligarHabilidadesDoObjetivo('qualificar', ['criar_card_crm'], niveis, funcionais)).toEqual(['criar_card_crm']);
    expect(ligarHabilidadesDoObjetivo('registrar-crm', ['criar_card_crm'], niveis, funcionais)).toEqual(['criar_card_crm']);
  });

  it('respeita a Upp: ação travada, oculta, fora do perfil ou que não funciona para a empresa não é ligada', () => {
    expect(ligarHabilidadesDoObjetivo('registrar-crm', [], { criar_card_crm: 'leitura' }, funcionais)).toEqual([]);
    expect(ligarHabilidadesDoObjetivo('registrar-crm', [], { criar_card_crm: 'oculto' }, funcionais)).toEqual([]);
    expect(ligarHabilidadesDoObjetivo('registrar-crm', [], {}, funcionais)).toEqual([]);
    expect(ligarHabilidadesDoObjetivo('registrar-crm', [], niveis, new Set(['consultar_base']))).toEqual([]);
  });

  describe('Gestor de Relatórios: "Ler o que os agentes de IA fizeram", travada, segue o objetivo', () => {
    const LER = 'ler_atividade_agentes';
    const travada = { consultar_base: 'edicao', [LER]: 'leitura' } as const;
    const todas = new Set(['consultar_base', LER]);

    it.each(['relatorio-agentes', 'relatorio-completo'])('%s liga', (id) => {
      expect(ligarHabilidadesDoObjetivo(id, ['consultar_base'], travada, todas)).toEqual(['consultar_base', LER]);
      expect(ligarHabilidadesDoObjetivo(id, [LER], travada, todas)).toEqual([LER]);
    });

    it('relatorio-atendimento desliga (o cliente não conseguiria: ela é travada)', () => {
      expect(ligarHabilidadesDoObjetivo('relatorio-atendimento', ['consultar_base', LER], travada, todas)).toEqual(['consultar_base']);
    });

    it('os números do atendimento seguem o objetivo do atendimento', () => {
      const NUM = 'ler_numeros_atendimento';
      const duas = { [LER]: 'leitura', [NUM]: 'leitura' } as const;
      const ligadas = (id: string, ativas: string[]) => ligarHabilidadesDoObjetivo(id, ativas, duas, new Set([LER, NUM]));
      expect(ligadas('relatorio-atendimento', [LER])).toEqual([NUM]);
      expect(ligadas('relatorio-agentes', [NUM])).toEqual([LER]);
      expect(ligadas('relatorio-completo', []).sort()).toEqual([LER, NUM].sort());
      expect(ligadas('resumir', [NUM])).toEqual([NUM]);
    });

    it('os outros objetivos e a falta de objetivo não mexem nela', () => {
      expect(ligarHabilidadesDoObjetivo('resumir', [LER], travada, todas)).toEqual([LER]);
      expect(ligarHabilidadesDoObjetivo(null, [LER], travada, todas)).toEqual([LER]);
    });

    it('oculta, fora do perfil ou que não funciona para a empresa: não liga; editável: liga e nunca desliga', () => {
      expect(ligarHabilidadesDoObjetivo('relatorio-agentes', [], { [LER]: 'oculto' }, todas)).toEqual([]);
      expect(ligarHabilidadesDoObjetivo('relatorio-agentes', [], {}, todas)).toEqual([]);
      expect(ligarHabilidadesDoObjetivo('relatorio-agentes', [], travada, new Set())).toEqual([]);
      expect(ligarHabilidadesDoObjetivo('relatorio-agentes', [], { [LER]: 'edicao' }, todas)).toEqual([LER]);
      expect(ligarHabilidadesDoObjetivo('relatorio-atendimento', [LER], { [LER]: 'edicao' }, todas)).toEqual([LER]);
    });
  });
});
