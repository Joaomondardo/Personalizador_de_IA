import { Inject, Injectable, Logger } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { type MotivoConversaEncerrada, PRAZO_CONVERSA_ENCERRADA_MS } from '../../domain/atendimento';
import { type ChaveConversaEncerrada, CONVERSAS_ENCERRADAS_REPOSITORIO, type ConversasEncerradasRepositorio } from '../ports/conversas-encerradas-repositorio.port';

/**
 * Guarda de conversa encerrada pelo agente (decisão de 13/12/2026). Nada aqui lança: a guarda é uma proteção, e falhar ao gravar ou ao
 * ler nunca derruba o atendimento (ao ler, na dúvida a conversa é atendida; o log leva só o nome do erro, nunca ids de conversa).
 */
@Injectable()
export class GuardaConversaEncerrada {
  private readonly logger = new Logger('Atendimento');

  constructor(@Inject(CONVERSAS_ENCERRADAS_REPOSITORIO) private readonly repositorio: ConversasEncerradasRepositorio) {}

  async registrar(ctx: ContextoAcesso, chave: ChaveConversaEncerrada, motivo: MotivoConversaEncerrada): Promise<void> {
    try {
      await this.repositorio.registrar(ctx, chave, motivo);
    } catch (erro) {
      this.logger.error(`Não foi possível guardar a conversa encerrada pelo agente (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
  }

  /** `true` = a conversa foi encerrada pelo agente há menos de 24 h: a mensagem é aceita e descartada. */
  async estaEncerrada(ctx: ContextoAcesso, chave: ChaveConversaEncerrada, agora: Date = new Date()): Promise<boolean> {
    try {
      return await this.repositorio.encerradaDesde(ctx, chave, new Date(agora.getTime() - PRAZO_CONVERSA_ENCERRADA_MS));
    } catch (erro) {
      this.logger.error(`Não foi possível consultar a guarda de conversa encerrada (${erro instanceof Error ? erro.name : 'erro'}).`);
      return false;
    }
  }

  /** Limpeza periódica de todas as empresas (escopo de sistema): apaga o que já passou do prazo. */
  apagarVencidas(agora: Date = new Date()): Promise<number> {
    return this.repositorio.apagarAnterioresA(ContextoAcesso.sistema('limpeza-conversas-encerradas'), new Date(agora.getTime() - PRAZO_CONVERSA_ENCERRADA_MS));
  }
}
