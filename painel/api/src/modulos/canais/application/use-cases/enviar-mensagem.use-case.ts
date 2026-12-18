import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { ErroJobPermanente, FilaApi, type InfoJob, MAX_TENTATIVAS } from '../../../fila/application/api/fila.api';
import { type CanalFactory } from '../../domain/canal';
import { chaveDaParte, JOB_ENVIAR_MENSAGEM, payloadEnvioSchema, type SequenciaEnvio } from '../../domain/envio-job';
import { eventoSequenciaInterrompida } from '../../domain/eventos/sequencia-interrompida';
import type { TipoCanal } from '../../domain/canal';
import { CANAL_FACTORY } from '../ports/canal-factory.port';
import { EnfileirarEnvioUseCase } from './enfileirar-envio.use-case';
import { ObterCredenciaisCanalUseCase } from './obter-credenciais-canal.use-case';

const TENTATIVAS_ENCADEAR = 3;
const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/**
 * Corpo do job `canais.enviar_mensagem`. Erro transitório (rede, 5xx, 429) lança erro comum e a fila repete
 * com backoff; 4xx e payload inválido lançam `ErroJobPermanente`. As mensagens de erro nunca levam o texto
 * da mensagem: elas vão para `jobs.erro` e para a auditoria de job falho.
 *
 * Sequência (várias mensagens): depois de enviar a parte deste job, enfileira a seguinte (chave `envio:<chave>:<indice+1>`,
 * `executarApos` = agora + atraso). A ordem vem do encadeamento, não de horário.
 */
@Injectable()
export class EnviarMensagemUseCase {
  private readonly logger = new Logger('Canais');

  constructor(
    @Inject(CANAL_FACTORY) private readonly canais: CanalFactory,
    private readonly credenciais: ObterCredenciaisCanalUseCase,
    private readonly enfileirar: EnfileirarEnvioUseCase,
    private readonly eventos: EmissorEventos,
    @Inject(FilaApi) private readonly fila: FilaApi,
  ) {}

  async executar(ctx: ContextoAcesso, payload: Record<string, unknown>, job?: InfoJob): Promise<void> {
    const p = payloadEnvioSchema.safeParse(payload);
    if (!p.success) throw new ErroJobPermanente('Payload do envio inválido.');
    const { sequencia, restantes = [] } = p.data;
    // A fila só desiste do job com `ErroJobPermanente` ou na última tentativa: aí as partes seguintes não saem mais.
    const definitiva = (erro: unknown) => erro instanceof ErroJobPermanente || (job?.tentativa ?? 0) >= MAX_TENTATIVAS;

    try {
      await this.enviarParte(ctx, p.data.canalTipo as TipoCanal, p.data.conversaId, p.data.texto);
    } catch (erro) {
      if (sequencia && restantes.length > 0 && definitiva(erro)) this.interromper(ctx, sequencia, restantes.length);
      throw erro;
    }

    if (sequencia && restantes.length > 0) {
      try {
        await this.encadear(ctx, p.data.canalTipo as TipoCanal, p.data.conversaId, sequencia, restantes);
      } catch (erro) {
        if (definitiva(erro)) this.interromper(ctx, sequencia, restantes.length);
        throw erro;
      }
    }
  }

  private async enviarParte(ctx: ContextoAcesso, tipo: TipoCanal, conversaId: string, texto: string): Promise<void> {
    let cred;
    try {
      cred = await this.credenciais.executar(ctx, ctx.exigirTenant());
    } catch (erro) {
      if (erro instanceof ErroAplicacao && erro.status === 404) throw new ErroJobPermanente('Empresa do envio não encontrada.');
      throw erro;
    }
    const canal = this.canais.obter(tipo);
    const r = await canal.saida.enviarMensagem(cred, { conversaId, texto });
    if (r.sucesso) return;
    if (r.transitorio) throw new Error(r.detalhe);
    throw new ErroJobPermanente(r.detalhe);
  }

  /**
   * Enfileira a próxima parte. Se gravar falhar nas 3 tentativas internas, lança: o job repete e reenvia esta parte (janela residual
   * aceita e documentada: duplicata só em dupla falha). Se já existe atividade MAIS NOVA na conversa (mensagem do contato ou nova
   * resposta), as partes restantes saem sem o atraso de digitação, em ordem, para terminar antes da resposta nova.
   */
  private async encadear(ctx: ContextoAcesso, tipo: TipoCanal, conversaId: string, s: SequenciaEnvio, restantes: string[]): Promise<void> {
    const [proxima, ...demais] = restantes;
    const indice = s.indice + 1;
    const atraso = (await this.haAtividadeMaisNova(ctx, conversaId, s)) ? 0 : s.atrasoSegundos;
    let ultimo: unknown;
    for (let i = 1; i <= TENTATIVAS_ENCADEAR; i++) {
      try {
        await this.enfileirar.executar(ctx, tipo, { conversaId, texto: proxima! }, { chaveIdempotencia: s.chave, atrasoSegundos: atraso, ...(s.agenteId ? { agenteId: s.agenteId } : {}) }, undefined, { sequencia: { ...s, indice }, restantes: demais }, chaveDaParte(s.chave, indice));
        return;
      } catch (erro) {
        ultimo = erro;
        if (i < TENTATIVAS_ENCADEAR) await dormir(200 * i);
      }
    }
    this.logger.error(`Não foi possível enfileirar a parte ${indice + 1} da sequência.`);
    throw ultimo;
  }

  /** Falha na consulta não atrapalha o envio: sem a resposta, vale o atraso normal. */
  private async haAtividadeMaisNova(ctx: ContextoAcesso, conversaId: string, s: SequenciaEnvio): Promise<boolean> {
    if (s.atrasoSegundos <= 0) return false;
    try {
      return await this.fila.existeAtividadeNaConversa(ctx, conversaId, new Date(s.inicio), [JOB_ENVIAR_MENSAGEM]);
    } catch {
      return false;
    }
  }

  /** Só ids e contagens: `restantes` partes não sairão. */
  private interromper(ctx: ContextoAcesso, s: SequenciaEnvio, naoSairao: number): void {
    try {
      this.eventos.emitir(eventoSequenciaInterrompida({ tenantId: ctx.exigirTenant(), agenteId: s.agenteId ?? null, indice: s.indice, total: s.total, naoEnviadas: naoSairao }));
    } catch {
      this.logger.error('Não foi possível emitir a interrupção da sequência.');
    }
  }
}
