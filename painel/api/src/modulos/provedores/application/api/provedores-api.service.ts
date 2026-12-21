import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { ChaveEmbedding, Provedor, ProvedorDisponivel, ProvedorParaRespostaDeBase } from '../../domain/provedor';
import { type ConsultaUsoProvedor, RegistroConsultaUsoProvedor } from '../ports/consulta-uso-provedor.port';
import { ConsultarProvedoresUseCase } from '../use-cases/consultar-provedores.use-case';
import type { ProvedoresApi } from './provedores.api';

@Injectable()
export class ProvedoresApiService implements ProvedoresApi {
  constructor(
    private readonly consultas: ConsultarProvedoresUseCase,
    private readonly registro: RegistroConsultaUsoProvedor,
  ) {}

  obterAtivo(ctx: ContextoAcesso, provedorId: string, t?: TransacaoCtx): Promise<Provedor | null> {
    return this.consultas.obterAtivo(ctx, provedorId, t);
  }

  chaveParaEmbedding(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding> {
    return this.consultas.chaveParaEmbedding(ctx, t);
  }

  chaveParaChecagem(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding> {
    return this.consultas.chaveParaChecagem(ctx, t);
  }

  provedorParaRespostaDeBase(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ProvedorParaRespostaDeBase | null> {
    return this.consultas.provedorParaRespostaDeBase(ctx, t);
  }

  chaveProprioParaVisao(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding> {
    return this.consultas.chaveProprioParaVisao(ctx, t);
  }

  listarDisponiveis(ctx: ContextoAcesso): Promise<ProvedorDisponivel[]> {
    return this.consultas.listarDisponiveis(ctx);
  }

  registrarConsultaUso(consulta: ConsultaUsoProvedor): void {
    this.registro.registrar(consulta);
  }
}
