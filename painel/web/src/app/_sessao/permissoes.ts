// Visibilidade por papel na area da Upp. So conveniencia: a API e quem autoriza (403 nas rotas @Papeis('MASTER')).
import type { Papel } from '../_tipos/acesso';

/** Papel da sessao como o web recebe. Papel ausente ou desconhecido nunca vira MASTER. */
export function ehMaster(sessao: { papel?: Papel | string | null }): boolean {
  return sessao.papel === 'MASTER';
}

/** Papeis da conta Upp que abrem a area administrativa (lista POSITIVA: papel ausente, UPP_SEM_ACESSO ou desconhecido nao entra). */
const PAPEIS_UPP_COM_ACESSO: readonly string[] = ['MASTER', 'UPP'];

/** A conta Upp tem acesso administrativo? Qualquer papel fora da lista positiva (inclusive um valor novo que o web nao conhece) e "sem acesso". */
export function temAcessoUpp(sessao: { papel?: Papel | string | null }): boolean {
  return typeof sessao.papel === 'string' && PAPEIS_UPP_COM_ACESSO.includes(sessao.papel);
}

/** Destinos da navegacao Upp cuja tela depende de rota exclusiva do MASTER. Rota que nao esta aqui vale para MASTER e UPP. */
const ROTAS_SO_MASTER: readonly string[] = ['/upp/administradores', '/upp/perfis', '/habilidades', '/provedores'];

/** Filtra itens de menu (por `href`) conforme o papel. Sem acesso administrativo nao sobra nenhum item. */
export function filtrarPorPapel<T extends { href: string }>(itens: readonly T[], sessao: { papel?: Papel | string | null }): T[] {
  if (ehMaster(sessao)) return [...itens];
  if (!temAcessoUpp(sessao)) return [];
  return itens.filter((i) => !ROTAS_SO_MASTER.includes(i.href));
}

/**
 * Quem edita, publica, restaura e descarta os dados da empresa (DEV-364): o gestor do cliente e a Upp (MASTER e UPP). Lista POSITIVA:
 * o leitor e qualquer papel que o web nao conhece so leem.
 */
const PAPEIS_EDITAM_DADOS_EMPRESA: readonly string[] = ['CLIENTE_GESTOR', 'MASTER', 'UPP'];

export function podeEditarDadosEmpresa(sessao: { papel?: Papel | string | null }): boolean {
  return typeof sessao.papel === 'string' && PAPEIS_EDITAM_DADOS_EMPRESA.includes(sessao.papel);
}

export type AbaEmpresa = 'acesso' | 'dados' | 'bases' | 'produtos' | 'agentes' | 'webhooks' | 'falhas';

/**
 * Abas do detalhe da empresa. Dados da empresa (/tenants/:id/empresa), bases (/tenants/:id/knowledge-bases), produtos
 * (/tenants/:id/produtos-na-base) e agentes (/tenants/:id/agents): MASTER e UPP, so em empresa cliente (a conta Upp nao tem agentes nem bases de cliente). Acesso (liberar e desligar), webhooks (/tenants/:id/agent-webhooks)
 * e falhas (/tenants/:id/failed-messages): so MASTER. A primeira da lista e a que abre; para a equipe (UPP) a conta Upp nao tem aba nenhuma.
 */
export function abasDaEmpresa(empresaMaster: boolean, sessao: { papel?: Papel | string | null }): AbaEmpresa[] {
  if (ehMaster(sessao)) return empresaMaster ? ['acesso'] : ['acesso', 'dados', 'bases', 'produtos', 'agentes', 'webhooks', 'falhas'];
  return temAcessoUpp(sessao) && !empresaMaster ? ['dados', 'bases', 'produtos', 'agentes'] : [];
}
