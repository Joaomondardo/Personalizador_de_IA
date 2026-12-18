import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import {
  type FiltroAuditoria,
  LIMITE_PAGINA_MAXIMO,
  LIMITE_PAGINA_PADRAO,
  type PaginaAuditoria,
} from '../../domain/auditoria';
import { AUDITORIA_REPOSITORIO, type AuditoriaRepositorio } from '../ports/auditoria-repositorio.port';

@Injectable()
export class ListarAuditoriaUseCase {
  constructor(@Inject(AUDITORIA_REPOSITORIO) private readonly repositorio: AuditoriaRepositorio) {}

  async executar(ctx: ContextoAcesso, filtro: FiltroAuditoria, limite = LIMITE_PAGINA_PADRAO, cursor?: string): Promise<PaginaAuditoria> {
    if (!ctx.ehUpp) throw new ErroProibido('Só a Upp consulta a auditoria.');
    return this.repositorio.listar(ctx, filtro, Math.min(Math.max(limite, 1), LIMITE_PAGINA_MAXIMO), cursor);
  }

  /** Percorre todas as páginas do filtro (exportação CSV) sem carregar tudo na memória. */
  async *percorrer(ctx: ContextoAcesso, filtro: FiltroAuditoria): AsyncGenerator<PaginaAuditoria['itens']> {
    let cursor: string | undefined;
    do {
      const pagina = await this.executar(ctx, filtro, LIMITE_PAGINA_MAXIMO, cursor);
      if (pagina.itens.length) yield pagina.itens;
      cursor = pagina.proximoCursor ?? undefined;
    } while (cursor);
  }
}
