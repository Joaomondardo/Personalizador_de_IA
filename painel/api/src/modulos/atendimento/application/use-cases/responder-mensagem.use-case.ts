import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { assinarTexto } from '../../../../compartilhado/domain/assinatura';
import { CanaisApi } from '../../../canais/application/api/canais.api';
import { ErroJobPermanente } from '../../../fila/application/api/fila.api';
import { payloadResponderSchema, sufixoReprocesso } from '../../domain/atendimento';

/** Job `atendimento.responder_mensagem`: refazível sem efeito duplicado (o envio é idempotente). */
@Injectable()
export class ResponderMensagemUseCase {
  constructor(
    @Inject(CanaisApi) private readonly canais: CanaisApi,
  ) {}

  async executar(ctx: ContextoAcesso, bruto: Record<string, unknown>): Promise<void> {
    const r = payloadResponderSchema.safeParse(bruto);
    if (!r.success) throw new ErroJobPermanente('Payload de resposta inválido.');
    const p = r.data;
    ctx.exigirTenant();

    // Num reprocesso a chave ganha `:r<n>`: sem isso o envio da primeira tentativa bloquearia o novo.
    const chaveIdempotencia = `resp:${p.idExterno}${sufixoReprocesso(p.tentativaReprocesso)}`;
    const opcoes = { chaveIdempotencia, atrasoSegundos: p.atrasoSegundos, agenteId: p.agenteId };
    if (p.texto && p.partes && p.partes.length > 1) {
      // A assinatura só vai na 1ª mensagem. Falha ao enfileirar lança: o job repete e a chave `resp:` impede duplicar.
      const [primeira, ...demais] = p.partes;
      await this.canais.enfileirarSequencia(ctx, p.canalTipo, { conversaId: p.conversaId, partes: [assinarTexto(primeira!, p.assinatura ?? null), ...demais] }, opcoes);
      return;
    }
    if (p.texto) {
      // Falha aqui lança: o job é repetido pela fila e a chave `resp:` impede envio duplicado.
      await this.canais.enfileirarEnvio(ctx, p.canalTipo, { conversaId: p.conversaId, texto: assinarTexto(p.texto, p.assinatura ?? null) }, { chaveIdempotencia, atrasoSegundos: p.atrasoSegundos });
    }
  }
}
