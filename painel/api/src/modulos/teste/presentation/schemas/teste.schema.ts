import { z } from 'zod';
import type { EntradaTeste, MensagemTeste, ResultadoMensagemTeste } from '../../domain/teste';

const contatoTesteSchema = z
  .object({
    nome: z.string().trim().min(1).max(80).regex(/^[^\r\n]+$/),
    telefone: z.string().trim().min(5).max(30).regex(/^[+\d\s().-]+$/),
  })
  .strict();

export const enviarMensagemSchema = z
  .object({
    mensagem: z.string().trim().min(1).max(4000),
    conversaId: z.string().uuid().nullish(),
    /** ISO 8601 com fuso (ex.: `2026-12-25T22:30:00-03:00`). Só no teste. */
    agoraSimulado: z.string().datetime({ offset: true }).nullish(),
    contatoTeste: contatoTesteSchema.nullish(),
  })
  .strict();
export type EnviarMensagemEntrada = z.infer<typeof enviarMensagemSchema>;

export function paraEntradaTeste(corpo: EnviarMensagemEntrada): EntradaTeste {
  return {
    mensagem: corpo.mensagem,
    ...(corpo.conversaId ? { conversaId: corpo.conversaId } : {}),
    ...(corpo.agoraSimulado ? { agoraSimulado: new Date(corpo.agoraSimulado) } : {}),
    ...(corpo.contatoTeste ? { contatoTeste: corpo.contatoTeste } : {}),
  };
}

export const idAgenteSchema = z.string().uuid();

/**
 * Serializador da conta cliente (spec 4.3 e SEC-08): ela nunca recebe `detalhes` nem `trecho`.
 * O nome da equipe nas ações simuladas aparece: o gestor já vê as equipes no editor (decisão de 16/12/2026).
 */
export function serializarMensagem(m: MensagemTeste): MensagemTeste {
  const { detalhes: _detalhes, ...resto } = m;
  return {
    ...resto,
    ...(m.fontes ? { fontes: m.fontes.map((f) => ({ ...f, trecho: '' })) } : {}),
  };
}

export function serializarResultado(r: ResultadoMensagemTeste): ResultadoMensagemTeste {
  // O modelo usado é informação interna da Upp (SEC-08).
  const { modelo: _modelo, ...consumoSemModelo } = r.consumo;
  return {
    ...r,
    consumo: consumoSemModelo as ResultadoMensagemTeste['consumo'],
    mensagemUsuario: serializarMensagem(r.mensagemUsuario),
    mensagemAgente: serializarMensagem(r.mensagemAgente),
    mensagensAgente: r.mensagensAgente.map(serializarMensagem),
  };
}
