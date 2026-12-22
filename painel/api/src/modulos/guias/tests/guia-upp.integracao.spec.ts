import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, subirApp } from '../../acesso/tests/app-descartavel';

/**
 * O texto do guia da equipe Upp não fica no código do painel: sai só daqui, e só para uma conta da Upp com acesso. Quem não é da Upp recebe a
 * recusa do guard, sem nenhum trecho do guia.
 */
const ROTA = '/upp-guide';

/** As tarefas do guia, na ordem da página (UPP-01 a UPP-15). */
const TAREFAS_NA_ORDEM = [
  'upp-caminho-da-mensagem',
  'upp-quem-pode-o-que',
  'upp-dar-acesso-de-administrador',
  'upp-cadastrar-empresa',
  'upp-publicar-dados-da-empresa',
  'upp-criar-modelo',
  'upp-objetivos-e-obrigatorios',
  'upp-publicar-modelo',
  'upp-cadastrar-provedor',
  'upp-testar-chave',
  'upp-token-da-empresa',
  'upp-gerar-webhook',
  'upp-trocar-ou-revogar-webhook',
  'upp-liberar-habilidade',
  'upp-ligar-e-simular-habilidade',
  'upp-conferir-processamento',
  'upp-revisao-usada-pelo-agente',
  'upp-rodar-regua',
  'upp-ver-consumo',
  'upp-limitar-leitura-de-imagens',
  'upp-historico-de-acessos',
  'upp-quem-publicou',
  'upp-mensagem-sem-resposta',
  'upp-voltar-versao-do-agente',
  'upp-voltar-dados-da-empresa',
  'upp-checklist-producao',
];

interface TarefaDoGuia {
  id: string;
  titulo: string;
  sinonimos: string[];
  publico: string;
  blocos: Array<{ tipo: string; passos: string[] }>;
}

let a: AppDescartavel;
beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: 'pessoa-guia', rotulo: 'Paula Admin' }], quantidadeDeClientes: 1 });
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

describe('GET /upp-guide: guia da equipe Upp', () => {
  it('sem sessão: 401, sem o guia', async () => {
    const r = await chamar(a, undefined, 'GET', ROTA);
    expect(r.status).toBe(401);
    expect(Object.keys(r.corpo).sort()).toEqual(['codigo', 'mensagem']);
  });

  it('conta de cliente: 403 ACESSO_NEGADO, sem o guia', async () => {
    const r = await chamar(a, cookieDeCliente(a, a.clientes[0] as string), 'GET', ROTA);
    expect(r).toMatchObject({ status: 403, corpo: { codigo: 'ACESSO_NEGADO' } });
    expect(Object.keys(r.corpo).sort()).toEqual(['codigo', 'mensagem']);
  });

  it('conta da Upp sem acesso administrativo: 403 ACESSO_NEGADO, sem o guia', async () => {
    const r = await chamar(a, cookieRestrito(a), 'GET', ROTA);
    expect(r).toMatchObject({ status: 403, corpo: { codigo: 'ACESSO_NEGADO' } });
    expect(Object.keys(r.corpo).sort()).toEqual(['codigo', 'mensagem']);
  });

  it('conta da Upp: a descrição e as 26 tarefas, na ordem da página e no formato que ela lê, sem ir para cache', async () => {
    const r = await fetch(`${a.base}${ROTA}`, { headers: { cookie: cookieDaPessoa(a, 'pessoa-guia') } });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const corpo = (await r.json()) as { descricao: string; tarefas: TarefaDoGuia[] };
    expect(corpo.descricao).toBe('Guias de uso para a equipe da Upp.');
    expect(corpo.tarefas.map((t) => t.id)).toEqual(TAREFAS_NA_ORDEM);
    for (const t of corpo.tarefas) {
      expect(Object.keys(t).sort(), t.id).toEqual(['blocos', 'id', 'publico', 'sinonimos', 'titulo']);
      expect(t.publico, t.id).toBe('upp');
      expect(t.blocos.map((b) => b.tipo), t.id).toEqual(['passos']);
      expect(t.blocos[0]?.passos.length, t.id).toBeGreaterThanOrEqual(3);
    }
  });
});
