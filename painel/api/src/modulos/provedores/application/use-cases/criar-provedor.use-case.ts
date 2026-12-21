import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ehPapelGestor } from '../../../../compartilhado/domain/papeis';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { CifraCredenciais, ultimosQuatro } from '../../../../compartilhado/infrastructure/cifra';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { ProvedorAdmin, TipoProvedor } from '../../domain/provedor';
import { type TabelaFaixas, validarTabelaFaixas } from '../../domain/services/faixas';
import { type ModeloEntrada, montarModelos, paraProvedorAdmin } from '../../domain/services/visoes-provedor';
import { PROVEDORES_REPOSITORIO, type ProvedoresRepositorio } from '../ports/provedores-repositorio.port';

export interface CriarProvedorEntrada {
  nome: string;
  tipo: TipoProvedor;
  credencial: string;
  modelos: ModeloEntrada[];
  faixas?: TabelaFaixas | null;
  urlPrecos: string;
}

@Injectable()
export class CriarProvedorUseCase {
  constructor(
    @Inject(PROVEDORES_REPOSITORIO) private readonly repositorio: ProvedoresRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
    private readonly cifra: CifraCredenciais,
  ) {}

  async executar(ctx: ContextoAcesso, entrada: CriarProvedorEntrada): Promise<ProvedorAdmin> {
    // SEC-3: o catálogo global é de MASTER concedido; a checagem não depende só do guard da rota.
    if (ctx.escopo === 'global' && ctx.papel !== 'MASTER') throw new ErroProibido();
    // Em escopo de tenant só a conta cliente gestora escreve; `UPP_SEM_ACESSO` também tem escopo de tenant e não passa.
    if (ctx.escopo === 'tenant' && !ehPapelGestor(ctx.papel)) throw new ErroProibido();
    const modelos = montarModelos(entrada.modelos);
    const faixas = entrada.faixas ?? null;
    if (faixas) exigirTabelaValida(faixas, modelos);
    return this.transacao.executar(ctx, async (t) => {
      const criado = await this.repositorio.criar(
        ctx,
        {
          nome: entrada.nome,
          tipo: entrada.tipo,
          credencialCifrada: this.cifra.cifrar(entrada.credencial),
          credencialFinal: ultimosQuatro(entrada.credencial),
          modelos,
          faixas,
          urlPrecos: entrada.urlPrecos,
        },
        t,
      );
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'provedor.criado',
          entidade: 'provider',
          entidadeId: criado.id,
          resumo: `Provedor "${criado.nome}" cadastrado.`,
          // Nunca a credencial: só o fato de existir.
          mudancas: { tipoProvedor: criado.tipo, modelos: criado.modelos.map((m) => m.id), temChave: true },
          tenantId: ctx.escopo === 'tenant' ? ctx.tenantId : null,
        },
        t,
      );
      return paraProvedorAdmin(criado);
    });
  }
}

/** Cada faixa tem de apontar para um modelo do provedor e um raciocínio que ele aceita. */
export function exigirTabelaValida(tabela: TabelaFaixas, modelos: ReturnType<typeof montarModelos>): void {
  const problemas = validarTabelaFaixas(tabela, modelos);
  if (problemas.length) {
    throw new ErroValidacao('Confira as faixas do Modelo de IA.', problemas.map((p) => ({ campo: `faixas.${p.faixa}`, mensagem: p.mensagem })), 'FAIXAS_INVALIDAS');
  }
}
