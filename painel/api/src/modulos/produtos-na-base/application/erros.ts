import { ErroAplicacao, ErroConflito } from '../../../compartilhado/domain/erros';
import type { BloqueioCorte } from '../domain/previa-corte';

// Textos aprovados pelo João em 21/12 (docs/especificacoes/dev-363-produtos-na-base.md, seção 7).

export type MotivoNaoCabe = 'MAIS_DE_UM_ITEM' | 'PASSA_DO_LIMITE' | 'SEM_O_ITEM';

export const jaNaBase = () => new ErroConflito('Esta empresa já usa os produtos e serviços da base. Reverta antes de continuar.', 'PRODUTOS_JA_NA_BASE');
export const naoCopiados = () => new ErroConflito('Os produtos e serviços desta empresa ainda não foram copiados para a base.', 'PRODUTOS_NAO_COPIADOS');
export const naoCortados = () => new ErroConflito('Esta empresa ainda não usa os produtos e serviços da base.', 'PRODUTOS_NAO_CORTADOS');
export const previaDesatualizada = () => new ErroConflito('Algo mudou depois da prévia. Veja a prévia de novo antes de continuar.', 'PREVIA_DESATUALIZADA');
export const corteBloqueado = (bloqueios: BloqueioCorte[]) => new ErroAplicacao('CORTE_BLOQUEADO', 'Ainda há pendências para usar os produtos e serviços da base.', 409, bloqueios);
export const vinculados = (agentes: Array<{ agenteId: string; nome: string }>) =>
  new ErroAplicacao('PRODUTOS_VINCULADOS', 'Há agentes usando esta base. Remova a base deles e publique antes de descartar a cópia.', 409, agentes);
export const naoCabem = (motivo: MotivoNaoCabe) =>
  new ErroAplicacao(
    'PRODUTOS_NAO_CABEM_NO_CADASTRO',
    'O conteúdo da base não cabe no cadastro da empresa. Nada foi alterado. Deixe na base só o texto de produtos e serviços, com até 5.000 caracteres, e tente de novo.',
    409,
    { motivo },
  );
