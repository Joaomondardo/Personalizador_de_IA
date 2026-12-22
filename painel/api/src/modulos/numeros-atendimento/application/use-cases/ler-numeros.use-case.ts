import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { normalizarAjustes } from '../../domain/ajustes';
import type { EstadoDosNumeros, Frescor } from '../../domain/numeros';
import type { ConsultaFoto, ConsultaPeriodo, NumerosAtendimentoApi } from '../api/numeros-atendimento.api';
import type { LeituraNumerosRepositorio } from '../ports/leitura-numeros.port';

function diaValido(dia: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  const d = new Date(`${dia}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia;
}

/** Leitura dos números já coletados (contrato em `numeros-atendimento.api.ts`). Nunca chama o Uppchannel. */
export class LerNumerosUseCase implements NumerosAtendimentoApi {
  constructor(
    private readonly repositorio: LeituraNumerosRepositorio,
    private readonly agoraMesmo: () => Date = () => new Date(),
  ) {}

  async estado(ctx: ContextoAcesso): Promise<EstadoDosNumeros> {
    const ajustes = normalizarAjustes(await this.repositorio.lerAjustes(ctx));
    const m = await this.repositorio.marcos(ctx);
    const limite = this.agoraMesmo().getTime() - ajustes.desatualizadoMinutos * 60_000;
    const frescor = (em: Date | null): Frescor => ({ coletadoEm: em, desatualizado: em !== null && em.getTime() < limite });
    return {
      foto: frescor(m.fotoEm),
      periodo: frescor(m.periodoEm),
      ultimaColeta: m.ultima,
      tokenInvalido: m.ultima?.situacao === 'token_invalido',
      dadosDesde: m.dadosDesde,
    };
  }

  async agora(ctx: ContextoAcesso, consulta: ConsultaFoto = {}): ReturnType<NumerosAtendimentoApi['agora']> {
    const { filtro = {}, agruparPor = [] } = consulta;
    const { chave: _, ...total } = (await this.repositorio.foto(ctx, filtro, []))[0]!;
    return { total, grupos: agruparPor.length > 0 ? await this.repositorio.foto(ctx, filtro, agruparPor) : [] };
  }

  async periodo(ctx: ContextoAcesso, consulta: ConsultaPeriodo): ReturnType<NumerosAtendimentoApi['periodo']> {
    const { de, ate, filtro = {}, agruparPor = [] } = consulta;
    if (!diaValido(de) || !diaValido(ate) || de > ate) throw new ErroValidacao('Período inválido.', [], 'PERIODO_INVALIDO');
    const { chave: _, ...total } = (await this.repositorio.periodo(ctx, de, ate, filtro, []))[0]!;
    return { total, grupos: agruparPor.length > 0 ? await this.repositorio.periodo(ctx, de, ate, filtro, agruparPor) : [] };
  }
}
