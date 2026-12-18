import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio, type ResumoUsoVisao } from '../ports/conhecimento-repositorio.port';

const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_PADRAO_DIAS = 30;
const JANELA_MAXIMA_DIAS = 92;
// Brasília não tem horário de verão desde 2019: o dia vai de 03:00 UTC a 03:00 UTC do dia seguinte.
const INICIO_DIA_UTC = 'T03:00:00.000Z';
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export interface UsoVisao extends ResumoUsoVisao {
  de: string;
  ate: string;
}

const hojeBrasilia = (): string => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
const somarDias = (dia: string, n: number): string => new Date(Date.parse(`${dia}T00:00:00.000Z`) + n * DIA_MS).toISOString().slice(0, 10);

/** Consumo da leitura de imagens e PDF escaneado por IA, da empresa da sessão (só gestor), no fuso de Brasília. */
@Injectable()
export class ConsultarUsoVisaoUseCase {
  constructor(@Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio) {}

  async executar(ctx: ContextoAcesso, filtro: { de?: string; ate?: string }): Promise<UsoVisao> {
    ctx.exigirTenant();
    const ate = filtro.ate ?? hojeBrasilia();
    const de = filtro.de ?? somarDias(ate, -(JANELA_PADRAO_DIAS - 1));
    if (!DATA.test(de) || !DATA.test(ate) || Number.isNaN(Date.parse(`${de}T00:00:00.000Z`)) || Number.isNaN(Date.parse(`${ate}T00:00:00.000Z`))) {
      throw new ErroValidacao('Confira os campos destacados.', [{ campo: 'de', mensagem: 'Use datas no formato AAAA-MM-DD.' }]);
    }
    if (de > ate) throw new ErroValidacao('Confira os campos destacados.', [{ campo: 'de', mensagem: 'A data inicial não pode ser depois da final.' }]);
    if ((Date.parse(ate) - Date.parse(de)) / DIA_MS + 1 > JANELA_MAXIMA_DIAS) {
      throw new ErroValidacao('Confira os campos destacados.', [{ campo: 'de', mensagem: `Consulte no máximo ${JANELA_MAXIMA_DIAS} dias por vez.` }]);
    }
    const resumo = await this.repositorio.resumirUsoVisao(ctx, new Date(`${de}${INICIO_DIA_UTC}`), new Date(`${somarDias(ate, 1)}${INICIO_DIA_UTC}`));
    return { de, ate, ...resumo };
  }
}
