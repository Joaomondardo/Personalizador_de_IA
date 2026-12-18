import { Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../../compartilhado/domain/erros';
import { CODIGO_EQUIPES_INDISPONIVEIS } from '../../../application/api/canais.api';
import type { ListarEquipes } from '../../../application/ports/listar-equipes.port';
import { ObterCredenciaisCanalUseCase } from '../../../application/use-cases/obter-credenciais-canal.use-case';
import type { CredenciaisCanal, EquipeCanal } from '../../../domain/canal';
import { ClienteUppchannel } from './cliente-uppchannel';
import { lerPaginaEquipes, requisicaoListarEquipes } from './mapeamento-uppchannel';

/** Teto de segurança da leitura: no máximo 10 páginas e 500 equipes por empresa (a paginação real é A CONFIRMAR). */
export const MAX_PAGINAS_EQUIPES = 10;
export const MAX_EQUIPES = 500;

const MENSAGEM_INDISPONIVEL = 'A lista de equipes não está disponível no momento. Tente novamente mais tarde.';

/**
 * Equipes (departamentos) lidas da API do Uppchannel: `GET /core/v2/department` com o token da empresa. Só vale com
 * `EQUIPES_FONTE=uppchannel` (o padrão é `local`). O formato da resposta e a paginação são A CONFIRMAR (ver
 * `mapeamento-uppchannel.ts`): lê a primeira página e só segue se a resposta indicar com clareza que há mais, até o teto.
 * Qualquer falha (sem token, rede, tempo, status que não seja 2xx, formato inesperado) vira "equipes indisponíveis" (503), nunca erro interno.
 */
@Injectable()
export class EquipesUppchannelAdapter implements ListarEquipes {
  private readonly logger = new Logger('EquipesUppchannel');

  constructor(
    private readonly credenciais: ObterCredenciaisCanalUseCase,
    private readonly cliente: ClienteUppchannel,
  ) {}

  async listar(ctx: ContextoAcesso): Promise<EquipeCanal[]> {
    const tenantId = ctx.exigirTenant();
    let cred: CredenciaisCanal;
    try {
      cred = await this.credenciais.executar(ctx, tenantId);
    } catch {
      this.logger.warn('Não foi possível ler a configuração do Uppchannel para listar as equipes.');
      throw this.indisponivel();
    }
    if (!cred.uppchannelToken) throw this.indisponivel();

    const equipes: EquipeCanal[] = [];
    for (let pagina = 1; pagina <= MAX_PAGINAS_EQUIPES; pagina++) {
      const r = await this.cliente.chamar(cred, requisicaoListarEquipes(pagina));
      if (r.status === null || r.status < 200 || r.status >= 300) {
        this.logger.warn(`Listagem de equipes recusada ou sem resposta (${r.falhaRede ?? `HTTP ${r.status}`}).`);
        throw this.indisponivel();
      }
      const lida = lerPaginaEquipes(r.corpo, pagina);
      // Lista que veio com itens mas nenhum reconhecido: o formato mudou ou foi mal suposto. Vazia de verdade é válida.
      if (!lida || (lida.itensRecebidos > 0 && lida.equipes.length === 0 && equipes.length === 0)) {
        this.logger.warn('A listagem de equipes veio em formato inesperado.');
        throw this.indisponivel();
      }
      for (const e of lida.equipes) {
        if (equipes.length >= MAX_EQUIPES) break;
        if (!equipes.some((x) => x.id === e.id)) equipes.push({ id: e.id, tenantId, nome: e.nome, uppchannelId: e.id, ativa: true });
      }
      if (!lida.temMais || equipes.length >= MAX_EQUIPES || lida.itensRecebidos === 0) break;
    }
    return equipes;
  }

  async obter(ctx: ContextoAcesso, equipeId: string): Promise<EquipeCanal | null> {
    return (await this.listar(ctx)).find((e) => e.id === equipeId) ?? null;
  }

  /** Tratado como "equipes indisponíveis" (503 com mensagem clara), nunca como erro interno. */
  private indisponivel(): ErroAplicacao {
    return new ErroAplicacao(CODIGO_EQUIPES_INDISPONIVEIS, MENSAGEM_INDISPONIVEL, 503);
  }
}
