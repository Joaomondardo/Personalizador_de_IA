import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  type Canal,
  type CanalAcoes,
  type CanalAtendimentos,
  type CanalCatalogo,
  type CanalEntrada,
  type CanalSaida,
  type CredenciaisCanal,
  ErroPayloadInvalido,
  type MensagemEntrante,
  type ItemCatalogo,
  type PainelCanal,
  type RecursoCatalogo,
  type RequisicaoBruta,
  type ResultadoPainel,
  type ResultadoValidacao,
} from '../../../domain/canal';
import { dentroDaJanela } from '../../../domain/services/verificacoes-webhook';
import { atendimentosSimulados } from './atendimentos-simulados';
import type { RegistroCanalSimulado } from './registro-simulado';

export const CONTATO_SIMULADO = { nome: 'Contato simulado', telefone: '+55 11 90000-0000' } as const;

/** Catálogo fictício, pequeno e estável (demonstração e testes): as telas e o chat de teste funcionam sem o canal real. */
const CANAIS_SIMULADOS: readonly ItemCatalogo[] = [
  { id: 'demo-canal-principal', nome: 'WhatsApp principal' },
  { id: 'demo-canal-vendas', nome: 'WhatsApp vendas' },
];

export const CATALOGO_SIMULADO: Readonly<Record<RecursoCatalogo, readonly ItemCatalogo[]>> = {
  equipes: [
    { id: 'demo-equipe-comercial', nome: 'Comercial' },
    { id: 'demo-equipe-suporte', nome: 'Suporte' },
    { id: 'demo-equipe-financeiro', nome: 'Financeiro' },
  ],
  atendentes: [
    { id: 'demo-atendente-ana', nome: 'Ana Souza' },
    { id: 'demo-atendente-bruno', nome: 'Bruno Lima' },
  ],
  etiquetas: [
    { id: 'demo-etiqueta-interessado', nome: 'Interessado' },
    { id: 'demo-etiqueta-cliente', nome: 'Cliente' },
    { id: 'demo-etiqueta-retorno', nome: 'Retornar depois' },
  ],
  paineis: [{ id: 'demo-painel-vendas', nome: 'Vendas' }],
};

/** Painel fictício da demonstração, com etapas e motivos de perda. */
export const PAINEIS_SIMULADOS: Readonly<Record<string, PainelCanal>> = {
  'demo-painel-vendas': {
    id: 'demo-painel-vendas',
    nome: 'Vendas',
    etapas: [
      { id: 'demo-etapa-novo', nome: 'Novo' },
      { id: 'demo-etapa-negociacao', nome: 'Em negociação' },
      { id: 'demo-etapa-proposta', nome: 'Proposta enviada' },
    ],
    motivosPerda: [
      { id: 'demo-motivo-preco', nome: 'Preço' },
      { id: 'demo-motivo-sem-interesse', nome: 'Sem interesse' },
    ],
  },
};

/** O payload do canal simulado é o próprio evento normalizado, em JSON. */
const eventoSimuladoSchema = z.object({
  canalRef: z.string().min(1).max(200).nullable().optional(),
  conversaId: z.string().min(1).max(200),
  contato: z.object({ id: z.string().min(1).max(200), nome: z.string().max(200), telefone: z.string().max(40).optional() }),
  mensagem: z.object({ id: z.string().min(1).max(200), texto: z.string().max(10_000), tipo: z.enum(['texto', 'audio', 'outro']) }),
  recebidoEm: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'data inválida'),
});

class EntradaSimulada implements CanalEntrada {
  readonly tipo = 'simulado' as const;

  validar(req: RequisicaoBruta, credenciais: CredenciaisCanal, agora: Date = new Date()): ResultadoValidacao {
    let evento: MensagemEntrante;
    try {
      evento = this.normalizar(req.corpo);
    } catch {
      return { valido: false, motivo: 'PAYLOAD_INVALIDO' };
    }
    if (!dentroDaJanela(evento.recebidoEm, agora)) return { valido: false, motivo: 'FORA_DA_JANELA' };
    return { valido: true };
  }

  normalizar(payload: unknown): MensagemEntrante {
    const r = eventoSimuladoSchema.safeParse(payload);
    if (!r.success) throw new ErroPayloadInvalido();
    const e = r.data;
    return {
      canalRef: e.canalRef ?? null,
      conversaId: e.conversaId,
      contato: { id: e.contato.id, nome: e.contato.nome, ...(e.contato.telefone ? { telefone: e.contato.telefone } : {}) },
      mensagem: e.mensagem,
      recebidoEm: new Date(e.recebidoEm),
    };
  }
}

/** Canal determinístico: nada sai da máquina. Guarda tudo em memória e responde sempre com sucesso. */
export class CanalSimulado implements Canal {
  readonly tipo = 'simulado' as const;
  readonly entrada: CanalEntrada = new EntradaSimulada();

  readonly saida: CanalSaida = {
    enviarMensagem: async (cred, envio) => {
      this.registro.registrar({ tenantId: cred.tenantId, conversaId: envio.conversaId, tipo: 'mensagem', texto: envio.texto, equipeUppchannelId: null });
      return { sucesso: true, detalhe: 'Mensagem simulada registrada. Nada foi enviado ao contato.' };
    },
  };

  readonly acoes: CanalAcoes = {
    consultarContato: async () => ({ sucesso: true, detalhe: 'Consulta de contato simulada.', dados: { ...CONTATO_SIMULADO } }),
    // Como no canal real, nenhuma mensagem sai aqui: a despedida é enviada antes pelo gateway (`saida.enviarMensagem`).
    transferir: async (cred, conversaId, destino) => {
      this.registro.registrar({ tenantId: cred.tenantId, conversaId, tipo: 'transferencia', texto: '', equipeUppchannelId: destino.id });
      return { sucesso: true, detalhe: 'Transferência simulada. Nada foi alterado no Uppchannel.' };
    },
    concluir: async (cred, conversaId) => {
      this.registro.registrar({ tenantId: cred.tenantId, conversaId, tipo: 'conclusao', texto: '', equipeUppchannelId: null });
      return { sucesso: true, detalhe: 'Conclusão simulada. Nada foi alterado no Uppchannel.' };
    },
    atualizarContato: async () => ({ sucesso: true, detalhe: 'Atualização de contato simulada. Nada foi alterado no Uppchannel.' }),
    criarCard: async () => ({ sucesso: true, detalhe: 'Card simulado criado. Nada foi alterado no Uppchannel.', cardId: `demo-card-${randomUUID()}` }),
    moverCard: async () => ({ sucesso: true, detalhe: 'Mudança de etapa simulada. Nada foi alterado no Uppchannel.' }),
    anotarCard: async () => ({ sucesso: true, detalhe: 'Anotação no card simulada. Nada foi alterado no Uppchannel.' }),
    marcarResultadoCard: async () => ({ sucesso: true, detalhe: 'Resultado do card simulado. Nada foi alterado no Uppchannel.' }),
    // O canal simulado não guarda sessões: não há de onde ler o telefone.
    telefoneDaSessao: async () => null,
  };

  readonly catalogo: CanalCatalogo = {
    listar: async (_cred, recurso) => ({ sucesso: true, itens: CATALOGO_SIMULADO[recurso].map((i) => ({ ...i })) }),
    obterPainel: async (_cred, painelId): Promise<ResultadoPainel> => {
      const p = Object.hasOwn(PAINEIS_SIMULADOS, painelId) ? PAINEIS_SIMULADOS[painelId] : undefined;
      return p ? { sucesso: true, painel: { ...p, etapas: p.etapas.map((e) => ({ ...e })), motivosPerda: p.motivosPerda.map((m) => ({ ...m })) } } : { sucesso: false, painel: null };
    },
    testarLigacao: async () => 'FUNCIONOU',
  };

  readonly atendimentos: CanalAtendimentos = {
    listar: async (_cred, filtro, pagina, agora = new Date()) => {
      const todos = atendimentosSimulados(filtro, agora);
      return { sucesso: true, itens: todos.slice((pagina - 1) * 100, pagina * 100), temMais: todos.length > pagina * 100 };
    },
    nomes: async (_cred, recurso) => ({ sucesso: true, itens: (recurso === 'canais' ? CANAIS_SIMULADOS : CATALOGO_SIMULADO.atendentes).map((i) => ({ ...i })) }),
  };

  constructor(private readonly registro: RegistroCanalSimulado) {}
}
