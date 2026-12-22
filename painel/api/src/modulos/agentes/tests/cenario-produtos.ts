// Cenário dos testes de "produtos na base" (DEV-363): `AppModule` inteiro num banco DESCARTÁVEL, provedor e vetores de demonstração. Nenhuma chamada externa.
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { type DadosSessao, RegistroValidadorSessao, type ResolucaoSessao } from '../../../compartilhado/http/sessao.service';
import { type AppDescartavel, chamar, cookieDaPessoa, cookieDeCliente, type Resposta, subirApp } from '../../acesso/tests/app-descartavel';
import { ProcessarItemUseCase } from '../../conhecimento/application/use-cases/processar-item.use-case';
import { REGRAS_PROTEGIDAS_PADRAO } from '../../perfis/domain/campos';
import { configBase, LIMITES_BASE, perfilBase } from '../../perfis/tests/fixtures';
import { HORARIO_DE_TESTE } from './fixtures';

const NOME_LEITOR = 'marcador-leitor-de-teste';
export const PESSOA_UPP = { pessoaId: 'pessoa-produtos', rotulo: 'Paula da Upp' };

export type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT';
// biome-ignore lint/suspicious/noExplicitAny: corpo JSON livre dos testes.
export type RespostaLivre = { status: number; corpo: any };

export class CenarioProdutos {
  private constructor(
    readonly a: AppDescartavel,
    /** Perfil com o card `produtos-servicos` recomendado, o mesmo com o card obrigatório e um sem card. */
    readonly perfis: { comCard: string; cardObrigatorio: string; semCard: string },
  ) {}

  static async subir(quantidadeDeClientes = 1): Promise<CenarioProdutos> {
    process.env.MODO_DEMONSTRACAO = 'true';
    const a = await subirApp({ masters: [PESSOA_UPP], quantidadeDeClientes });
    // O validador real não devolve CLIENTE_LEITOR: a conta cliente com o nome-marcador vira leitor (mesmo recurso de rotas-por-papel).
    const reg = a.app.get(RegistroValidadorSessao) as unknown as { resolvedor: (d: DadosSessao) => Promise<ResolucaoSessao | null> };
    const real = reg.resolvedor.bind(reg);
    reg.resolvedor = async (d) => {
      const r = await real(d);
      return r && d.tipo === 'CLIENTE' && d.nome === NOME_LEITOR ? { ...r, papel: 'CLIENTE_LEITOR' } : r;
    };
    const provedorId = randomUUID();
    await a.dono.query(`INSERT INTO providers (id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, 'Demonstração', 'demonstracao', true, $2::jsonb, now())`, [
      provedorId,
      JSON.stringify([{ id: 'demo', nome: 'Demonstração', raciocinio: false, esforcos: [], formatacao: true }]),
    ]);
    const base = configBase() as Record<string, any>;
    const padroes = { ...base, habilidades: { ativas: [] }, formatacao: { ...base.formatacao, modelo: 'demo' }, ia: { ...base.ia, provedorId, modelo: 'demo', esforco: null } };
    const perfil = perfilBase();
    const card = (obrigatorio: boolean) => [{ id: 'produtos-servicos', titulo: 'Produtos e serviços', paraQueServe: 'Card fictício', exemplo: '', obrigatorio, orientacoes: [] }];
    const perfis = { comCard: randomUUID(), cardObrigatorio: randomUUID(), semCard: randomUUID() };
    for (const [id, cards] of [[perfis.comCard, card(false)], [perfis.cardObrigatorio, card(true)], [perfis.semCard, []]] as const) {
      await a.dono.query(
        `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, cards_base, ativo, todas_empresas, situacao_catalogo, atualizado_em)
         VALUES ($1, $2, '', 'Função fictícia', 'português do Brasil', $3, $4, $5, $6, $7, $8, true, true, 'PUBLICADO', now())`,
        [id, `Perfil ${id.slice(0, 6)}`, JSON.stringify(REGRAS_PROTEGIDAS_PADRAO), JSON.stringify(padroes), JSON.stringify(perfil.permissoes), JSON.stringify(perfil.habilidades), JSON.stringify(LIMITES_BASE), JSON.stringify(cards)],
      );
    }
    const c = new CenarioProdutos(a, perfis);
    for (const tenantId of a.clientes) await c.publicarEmpresa(tenantId);
    return c;
  }

  encerrar = () => this.a.encerrar();
  gestor = (tenantId = this.a.clientes[0] as string) => cookieDeCliente(this.a, tenantId);
  leitor = (tenantId = this.a.clientes[0] as string) => cookieDeCliente(this.a, tenantId, NOME_LEITOR);
  upp = () => cookieDaPessoa(this.a, PESSOA_UPP.pessoaId);

  /** `chamar` só tipa GET, POST e PATCH; o PUT vai pelo mesmo caminho. */
  async http(cookie: string, metodo: Metodo, caminho: string, corpo?: unknown): Promise<RespostaLivre> {
    return (await chamar(this.a, cookie, metodo as 'PATCH', caminho, corpo)) as Resposta as RespostaLivre;
  }

  /** Chamada que precisa dar certo: devolve só o corpo. */
  async ok(cookie: string, metodo: Metodo, caminho: string, corpo?: unknown): Promise<any> {
    const r = await this.http(cookie, metodo, caminho, corpo);
    expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
    return r.corpo;
  }

  private async publicarEmpresa(tenantId: string): Promise<void> {
    const g = this.gestor(tenantId);
    const e = await this.ok(g, 'GET', '/tenants/atual/empresa');
    await this.ok(g, 'PATCH', '/tenants/atual/empresa', { revisaoBase: e.rascunho.revisao, razaoSocial: 'Empresa Fictícia Ltda', nomeFantasia: 'Empresa Fictícia', cnpj: '11222333000181' });
    await this.ok(g, 'POST', '/tenants/atual/empresa/publish', { nota: 'Preparo do teste' });
  }

  definirProdutos = (texto: string, tenantId = this.a.clientes[0] as string) => this.a.dono.query('UPDATE tenants SET produtos = $2 WHERE id = $1', [tenantId, texto]);
  produtos = async (tenantId = this.a.clientes[0] as string): Promise<string> => (await this.a.dono.query('SELECT produtos FROM tenants WHERE id = $1', [tenantId])).rows[0].produtos;

  /** Roda os jobs de ingestão pendentes, como o worker faria (WORKER_ATIVO=false nos testes). */
  async processar(): Promise<void> {
    const uc = this.a.app.get(ProcessarItemUseCase, { strict: false });
    const jobs = (await this.a.dono.query(`SELECT id, tenant_id, payload FROM jobs WHERE tipo = 'conhecimento.processar_item' AND status = 'PENDENTE' ORDER BY criado_em`)).rows;
    for (const j of jobs) {
      await uc.executar(ContextoAcesso.doJob(j.tenant_id, j.id), j.payload, 1);
      await this.a.dono.query(`UPDATE jobs SET status = 'CONCLUIDO' WHERE id = $1`, [j.id]);
    }
  }

  // ---------- Agentes ----------

  async criarAgente(nome: string, perfilId = this.perfis.comCard, cookie = this.gestor()): Promise<string> {
    const r = await this.ok(cookie, 'POST', '/agents', { perfilId, nome });
    await this.ok(cookie, 'PATCH', `/agents/${r.id}/draft`, { patch: { 'horarios.faixas': HORARIO_DE_TESTE.faixas }, revisaoBase: await this.revisao(r.id, cookie) });
    return r.id as string;
  }
  agente = (id: string, cookie = this.gestor()) => this.ok(cookie, 'GET', `/agents/${id}`);
  revisao = async (id: string, cookie = this.gestor()): Promise<number> => (await this.agente(id, cookie)).revisaoRascunho;

  async tentarVincular(id: string, vinculos: Array<{ baseId: string; revisaoId?: string }>, cookie = this.gestor()): Promise<RespostaLivre> {
    return this.http(cookie, 'PUT', `/agents/${id}/knowledge`, { vinculos, revisaoBase: await this.revisao(id, cookie) });
  }
  async vincular(id: string, vinculos: Array<{ baseId: string; revisaoId?: string }>, cookie = this.gestor()): Promise<void> {
    const r = await this.tentarVincular(id, vinculos, cookie);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  }
  async publicar(id: string, nota = 'Publicação do teste', cookie = this.gestor()): Promise<number> {
    const r = await this.ok(cookie, 'POST', `/agents/${id}/publish`, { nota, revisaoBase: await this.revisao(id, cookie) });
    return r.versao.numero as number;
  }

  /** `revisoes_base` que o motor recebe na conversa real (versão publicada). */
  async revisoesPublicadas(id: string): Promise<string[]> {
    const r = await this.a.dono.query('SELECT v.execucao FROM agents a JOIN agent_versions v ON v.id = a.versao_publicada_id WHERE a.id = $1', [id]);
    return r.rows[0]?.execucao.revisoes_base ?? [];
  }
  revisoesDoRascunho = async (id: string): Promise<string[]> =>
    (await this.a.dono.query('SELECT revisao_id FROM agent_knowledge_links WHERE agent_id = $1 ORDER BY base_id', [id])).rows.map((r) => r.revisao_id);

  /** Texto que a consulta à base alcança com estas revisões: a mesma junção do motor (revisão, itens prontos, trechos). */
  async textoDasRevisoes(revisoes: string[]): Promise<string> {
    const r = await this.a.dono.query(
      `SELECT c.texto FROM knowledge_revision_items ri JOIN knowledge_items i ON i.id = ri.item_id AND i.status = 'PRONTO' JOIN knowledge_chunks c ON c.item_id = i.id
       WHERE ri.revisao_id = ANY($1::uuid[]) ORDER BY i.id, c.ordem`,
      [revisoes],
    );
    return r.rows.map((l) => l.texto).join('\n');
  }

  // ---------- Bases ----------

  async baseComFaq(nome: string, pergunta: string, resposta: string, cookie = this.gestor()): Promise<{ baseId: string; itemId: string; revisaoId: string }> {
    const b = await this.ok(cookie, 'POST', '/knowledge-bases', { nome, tipo: 'FAQ', descricao: '' });
    const i = await this.ok(cookie, 'POST', `/knowledge-bases/${b.id}/items/faq`, { pergunta, resposta });
    await this.processar();
    return { baseId: b.id, itemId: i.item.id, revisaoId: i.revisao.id };
  }

  auditoriaDe = async (tipo: string) => (await this.a.dono.query('SELECT * FROM audit_logs WHERE tipo = $1 ORDER BY criado_em, id', [tipo])).rows;
}
