import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type PerguntaObjetivo, validarCards, validarCatalogo, validarSelos } from '../domain/catalogo';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';

interface PerfilSeed {
  chave: string;
  nome: string;
  descricao: string;
  funcao: string;
  padroes: Record<string, unknown>;
  permissoes: Record<string, string>;
  habilidades: Record<string, string>;
  limites: Record<string, number>;
  situacaoCatalogo?: string;
  objetivos?: unknown[];
  obrigatorios?: string[];
  selos?: string[];
  quandoUsar?: Record<string, string>;
  cardsBase?: Array<{ id: string; titulo: string; paraQueServe: string; exemplo: string; obrigatorio: boolean; obrigatorioSe?: unknown; orientacoes: string[] }>;
}
interface Seed {
  perfisDeProducao(): PerfilSeed[];
  catalogoHabilidades(o: { apenasImplementadas: boolean }): Array<{ chave: string }>;
  REGRAS_PROTEGIDAS: unknown[];
  perfis(p: { provedorId: string | null; modelo: string; esforco: string | null }): PerfilSeed[];
}

describe('perfis padrão do bootstrap de produção', () => {
  it('passam na mesma validação do POST /profiles e só citam habilidades do catálogo de produção', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const catalogo = new Set(seed.catalogoHabilidades({ apenasImplementadas: true }).map((h) => h.chave));
    const perfis = seed.perfisDeProducao();
    expect(perfis.map((p) => p.nome)).toEqual([
      'Atendimento geral', 'Pré-vendas',
      'Financeiro', 'SDR', 'SDR consultivo', 'Recepcionista / Triagem', 'Vendedor', 'Customer Success', 'Suporte', 'Gestor de Atendimento',
      'Gestor de Relatórios',
    ]);
    for (const p of perfis) {
      const corpo = {
        nome: p.nome, descricao: p.descricao, funcao: p.funcao, idioma: 'português do Brasil',
        regrasProtegidas: seed.REGRAS_PROTEGIDAS, padroes: p.padroes, permissoes: p.permissoes, habilidades: p.habilidades, limites: p.limites, ativo: true,
        situacaoCatalogo: p.situacaoCatalogo, objetivos: p.objetivos, obrigatorios: p.obrigatorios, cardsBase: p.cardsBase, selos: p.selos, quandoUsar: p.quandoUsar,
      };
      const r = definicaoPerfilSchema.safeParse(corpo);
      expect(r.success, JSON.stringify(r.success ? [] : r.error.issues)).toBe(true);
      expect(Object.keys(p.habilidades).every((k) => catalogo.has(k))).toBe(true);
      const ativas = (p.padroes.habilidades as { ativas: string[] }).ativas;
      expect(ativas.every((k) => catalogo.has(k))).toBe(true);
      expect((p.padroes.ia as { tetoTokens: unknown }).tetoTokens).toEqual({ ativo: true, valor: 20000 });
    }
  });

  it('catálogo (esteira por agente, 21/12): 8 modelos publicados e o SDR consultivo em rascunho; em produção a demonstração fica fora', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const publicados = ['Financeiro', 'SDR', 'Recepcionista / Triagem', 'Vendedor', 'Customer Success', 'Suporte', 'Gestor de Atendimento', 'Gestor de Relatórios'];
    const producao = seed.perfisDeProducao();
    const catalogo = producao.filter((p) => p.chave.startsWith('catalogo-'));
    expect(catalogo).toHaveLength(9);
    expect(producao.filter((p) => p.situacaoCatalogo === 'PUBLICADO').map((p) => p.nome)).toEqual(publicados);
    expect(producao.find((p) => p.chave === 'catalogo-sdr-consultivo')?.situacaoCatalogo).toBe('RASCUNHO');
    // Atendimento geral e Pré-vendas são de demonstração: no seed (desenvolvimento e e2e) continuam publicados; em produção, em rascunho.
    expect(producao.filter((p) => !p.chave.startsWith('catalogo-')).map((p) => p.situacaoCatalogo)).toEqual(['RASCUNHO', 'RASCUNHO']);
    const doSeed = seed.perfis({ provedorId: null, modelo: 'm', esforco: null });
    expect(doSeed.filter((p) => p.chave.startsWith('catalogo-') && p.situacaoCatalogo === 'PUBLICADO').map((p) => p.nome)).toEqual(publicados);
    for (const p of catalogo) {
      expect(p.obrigatorios?.slice(0, 3)).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas']);
      expect(p.obrigatorios).not.toContain('identidade.encerramento');
      expect(p.objetivos?.length).toBeGreaterThan(0);
      expect(validarCatalogo({ objetivos: p.objetivos as never, obrigatorios: p.obrigatorios, cardsBase: p.cardsBase as never, situacaoCatalogo: p.situacaoCatalogo as never }), p.nome).toEqual([]);
    }
  });

  it('cartão do catálogo (esteira por agente, seção 3): a descrição é o Cartão e os selos são os da esteira, palavra por palavra', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const doCatalogo = seed.perfisDeProducao().filter((p) => p.chave.startsWith('catalogo-') && p.situacaoCatalogo === 'PUBLICADO');
    const GESTOR = ['Fala com o gestor', 'Não atende clientes'];
    expect(Object.fromEntries(doCatalogo.map((p) => [p.nome, { cartao: p.descricao, selos: p.selos }]))).toEqual({
      SDR: { cartao: 'Recebe quem chega interessado, faz as primeiras perguntas e passa para o seu time de vendas.', selos: ['Não fecha venda'] },
      Vendedor: { cartao: 'Conversa com quem quer comprar, apresenta os produtos, responde dúvidas e objeções e manda o link de compra quando o cliente diz sim.', selos: ['Fecha a venda'] },
      'Recepcionista / Triagem': { cartao: 'É o primeiro atendimento: entende o que a pessoa precisa e passa para o setor certo da sua empresa, com uma pergunta por vez.', selos: ['Encaminha, não resolve'] },
      Financeiro: { cartao: 'Atende dúvidas de boleto, nota fiscal e comprovante, confirma quem é a pessoa antes de falar de valores e passa para a sua equipe o que precisa de decisão.', selos: ['Não negocia'] },
      Suporte: { cartao: 'Ajuda quem está com dúvida ou problema no seu produto ou serviço, orienta o passo a passo da sua base e passa para um técnico o que não resolver.', selos: ['Primeiro atendimento técnico'] },
      'Customer Success': { cartao: 'Acompanha quem já é cliente: tira dúvidas de uso, ajuda na implantação, ouve a opinião do cliente e passa para a equipe o que for reclamação ou risco.', selos: ['Depois da venda'] },
      'Gestor de Atendimento': { cartao: 'Conversa com você, gestor. Mostra como está o atendimento agora, aponta filas, atendimentos parados e gargalos, e sugere o que fazer. Quem decide é você.', selos: GESTOR },
      'Gestor de Relatórios': { cartao: 'Conversa com você, gestor, e entrega o relatório de um período: como foi o atendimento e o que os seus agentes de IA fizeram, com comparação e destaques. Quem decide é você.', selos: GESTOR },
    });
    // O SDR consultivo (rascunho, sai do catálogo) e a demonstração não têm Cartão na esteira: ficam sem selos.
    const chavesDoCartao = new Set(doCatalogo.map((p) => p.chave));
    const fora = seed.perfisDeProducao().filter((p) => !chavesDoCartao.has(p.chave));
    expect(fora).toHaveLength(3);
    expect(fora.map((p) => p.selos ?? [])).toEqual(fora.map(() => []));
    for (const p of doCatalogo) expect(validarSelos(p.selos ?? []), p.nome).toEqual([]);
  });

  it('cards da base (esteira por agente): os publicados têm de 3 a 4 cards, ao menos 1 obrigatório, e passam na regra de publicar', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const publicados = seed.perfis({ provedorId: null, modelo: 'm', esforco: null }).filter((p) => p.chave.startsWith('catalogo-') && p.situacaoCatalogo === 'PUBLICADO');
    const titulos = Object.fromEntries(publicados.map((p) => [p.nome, (p.cardsBase ?? []).map((c) => `${c.titulo}${c.obrigatorio ? ' *' : c.obrigatorioSe ? ' *se' : ''}`)]));
    expect(titulos).toEqual({
      // "*se" = obrigatório se (PR T2): Financeiro e Customer Success pela resposta, Gestor de Relatórios pelo objetivo.
      Financeiro: ['Como atender cada pedido *', 'Regras de juros, multa e parcelamento *se', 'Perguntas frequentes'],
      SDR: ['Produtos e serviços *', 'Regiões atendidas *', 'Perguntas frequentes'],
      'Recepcionista / Triagem': ['O que a empresa faz e seus setores *', 'Assuntos que chegam *', 'O que perguntar em cada assunto', 'Perguntas frequentes'],
      Vendedor: ['Produtos e serviços *', 'Condições de compra *', 'Objeções e respostas', 'Perguntas frequentes'],
      'Customer Success': ['O que o cliente contratou *', 'Dúvidas de uso *', 'Implantação *se', 'Jeito da empresa e cultura'],
      Suporte: ['Produtos e serviços atendidos *', 'Procedimentos de solução *', 'Perguntas frequentes'],
      'Gestor de Atendimento': ['Equipes e o que cada uma atende *', 'Como vocês leem os números', 'Critérios de qualidade'],
      'Gestor de Relatórios': ['Equipes e o que cada uma atende *se', 'Como vocês leem os números', 'Para que vocês usam os relatórios'],
    });
    for (const p of publicados) {
      expect(validarCards(p.cardsBase as never, 'PUBLICADO'), p.nome).toEqual([]);
      expect(p.cardsBase?.every((c) => c.orientacoes.length > 0)).toBe(true);
    }
    // Fora da base (respostas, item 53): dados da empresa, horários, transferência e follow-up.
    const todos = publicados.flatMap((p) => p.cardsBase ?? []).map((c) => c.titulo.toLowerCase());
    expect(todos.some((t) => /horário|transfer|follow/.test(t))).toBe(false);
  });

  it('perguntas (esteira por agente): as obrigatórias de cada agente e o aviso de cada opcional', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const lista = seed.perfisDeProducao().filter((p) => p.situacaoCatalogo === 'PUBLICADO');
    const resumo = Object.fromEntries(lista.map((p) => {
      const perguntas = (p.objetivos as Array<{ perguntas: PerguntaObjetivo[] }>).flatMap((o) => o.perguntas);
      const unicas = [...new Map(perguntas.map((q) => [q.id, q])).values()];
      return [p.nome, unicas.map((q) => `${q.id}${q.obrigatoria ? ' *' : ''}`)];
    }));
    expect(resumo).toEqual({
      Financeiro: ['pedidos-atendidos *', 'juros-parcelamento *', 'pede-antes', 'prazo-retorno'],
      SDR: ['passa-preco *', 'o-que-descobre *', 'fora-da-area *', 'interessado-pronto'],
      'Recepcionista / Triagem': ['setor-padrao *', 'prazo-retorno'],
      Vendedor: ['como-compra *', 'passa-preco *', 'desconto *', 'antes-de-oferecer', 'quando-chamar-equipe'],
      'Customer Success': ['tem-implantacao *', 'indicar-produtos *', 'cancelamento *', 'pedir-opiniao', 'prazo-retorno'],
      Suporte: ['o-que-pergunta *', 'tentativas *', 'pagina-status', 'prazo-retorno'],
      'Gestor de Atendimento': ['quem-pode *', 'equipes-acompanhadas', 'por-atendente *', 'mais-importa'],
      'Gestor de Relatórios': ['quem-pode *', 'periodo-padrao *', 'equipes-acompanhadas', 'por-atendente *', 'comparar-anterior', 'agentes-incluidos'],
    });
    for (const p of lista) {
      for (const q of (p.objetivos as Array<{ perguntas: PerguntaObjetivo[] }>).flatMap((o) => o.perguntas)) {
        // Obrigatória não tem aviso (não dá para seguir sem ela); a múltipla tem máximo dentro das opções.
        if (q.obrigatoria) expect(q.aviso, `${p.nome}: ${q.id}`).toBeUndefined();
        if (q.tipo === 'multipla') expect(q.maximo ?? 0, `${p.nome}: ${q.id}`).toBeLessThanOrEqual(q.opcoes?.length ?? 0);
      }
    }
    // A pergunta opcional que muda o atendimento tem aviso ("Estou ciente"); as listas "deixe vazio para todas" não.
    const semAviso = lista.flatMap((p) => (p.objetivos as Array<{ perguntas: PerguntaObjetivo[] }>).flatMap((o) => o.perguntas))
      .filter((q) => !q.obrigatoria && !q.aviso).map((q) => q.id);
    expect([...new Set(semAviso)].sort()).toEqual(['agentes-incluidos', 'equipes-acompanhadas']);
  });

  it('Customer Success: "Encerrar o atendimento" travada e ligada; "Criar card" e "Anotar no card" desligadas (João, 22/12)', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const cs = seed.perfisDeProducao().find((p) => p.chave === 'catalogo-customer-success');
    expect(cs?.habilidades.concluir_atendimento).toBe('leitura');
    expect(cs?.habilidades.criar_card_crm).toBe('edicao');
    expect(cs?.habilidades.anotar_card).toBe('edicao');
    expect((cs?.padroes.habilidades as { ativas: string[] }).ativas).toEqual(['consultar_base', 'transferir_para_equipe', 'concluir_atendimento']);
  });

  it('"Ler o que os agentes de IA fizeram": travada só no Gestor de Relatórios, e quem a liga é o objetivo (João, 21/12)', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const perfis = seed.perfisDeProducao();
    const com = perfis.filter((p) => 'ler_atividade_agentes' in p.habilidades);
    expect(com.map((p) => [p.chave, p.habilidades.ler_atividade_agentes])).toEqual([['catalogo-gestor-relatorios', 'leitura']]);
    const ativas = (chave: string) => (perfis.find((p) => p.chave === chave)!.padroes.habilidades as { ativas: string[] }).ativas;
    expect(ativas('catalogo-gestor')).toEqual(['consultar_base', 'ler_numeros_atendimento']);
    expect(ativas('catalogo-gestor-relatorios')).toEqual(['consultar_base']);
  });

  it('"Ler os números do atendimento": travada nos dois Gestores; já ligada no de Atendimento, e pelo objetivo no de Relatórios', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const com = seed.perfisDeProducao().filter((p) => 'ler_numeros_atendimento' in p.habilidades);
    expect(com.map((p) => [p.chave, p.habilidades.ler_numeros_atendimento])).toEqual([['catalogo-gestor', 'leitura'], ['catalogo-gestor-relatorios', 'leitura']]);
  });
});
