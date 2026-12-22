// Chat de teste do agente (GET/POST /agents/:id/test...). Formato conforme painel/api/src/modulos/teste.
import { http } from './agentes-http';

export interface AcaoSimulada {
  acao: string;
  sucesso: boolean;
  simulada: boolean;
  detalhe: string | null;
}

/** `baseNome` e o tipo da fonte em linguagem simples ("Documento", "Link" ou "FAQ"); `titulo`, o nome da fonte. `trecho` vem vazio para o cliente. */
export interface FonteConsultada {
  baseNome: string;
  titulo: string;
  trecho: string;
}

/** So MASTER e UPP recebem. */
export interface DetalhesMensagem {
  ferramentas: Array<{ nome: string; argumentos: unknown; resultado: unknown }>;
  trechos: Array<{ fonte: string; texto: string }>;
  duracaoMs: number;
}

export interface MensagemTeste {
  id: string;
  papel: 'usuario' | 'agente' | 'sistema';
  texto: string;
  criadoEm: string;
  status?: 'ok' | 'falha';
  acoes?: AcaoSimulada[];
  fontes?: FonteConsultada[];
  detalhes?: DetalhesMensagem;
}

export interface PendenciaTeste {
  etapa?: string;
  campo?: string | null;
  mensagem: string;
  /** Sem o campo, a pendencia conta como bloqueante. */
  bloqueante?: boolean;
}

export interface EstadoTeste {
  /** `null` quando nao ha sessao aberta (inclui o caso de a API ter reiniciado: as mensagens ficam so em memoria no servidor). */
  conversaId: string | null;
  hashRascunho: string;
  hashDaSessao: string | null;
  desatualizada: boolean;
  testeValido: boolean;
  mensagens: MensagemTeste[];
  pendencias: PendenciaTeste[];
  /** Contato de teste da sessao; o padrao vem da API quando nada foi escolhido. */
  contatoTeste: ContatoTeste;
  /** Horário simulado da última mensagem (ISO) ou `null` (vale o relógio real). */
  agoraSimulado?: string | null;
}

export interface ContatoTeste {
  nome: string;
  telefone: string;
}

export type Encerramento = 'transferido' | 'concluido' | 'nao_confirmado' | 'falhou_apos_despedida';

export interface ConsumoTeste {
  tokensEntrada: number;
  tokensSaida: number;
  chamadasModelo: number;
  /** So a Upp recebe o modelo; para o cliente o campo nao vem. */
  modelo?: string | null;
}

export interface RespostaTeste {
  conversaId: string;
  mensagemUsuario: MensagemTeste;
  /** A primeira bolha do agente (compatibilidade). */
  mensagemAgente: MensagemTeste | null;
  /** Todas as bolhas do agente, em ordem (a formatacao pode dividir a resposta). Ausente = so `mensagemAgente`. */
  mensagensAgente?: MensagemTeste[];
  /** Resultado do segundo modelo; `falhou`/`ignorada` = a resposta iria em uma mensagem so. */
  formatacao?: { status: 'desligada' | 'aplicada' | 'ignorada' | 'falhou'; motivo: string | null };
  status: 'ok' | 'falha';
  codigoFalha: string | null;
  mensagemFalha: string | null;
  encerramento: Encerramento | null;
  consumo: ConsumoTeste | null;
  demonstracao: boolean;
  testeValido: boolean;
  hashRascunho: string;
}

/**
 * Rotas do teste. Sem `tenantId`, a conta cliente nos próprios agentes (`/agents`); com `tenantId`, a equipe Upp nos de uma empresa
 * (`/tenants/:id/agents`, DEV-361), com cota própria. A Upp recebe também `detalhes` e `trecho`.
 */
export function testeApiDe(tenantId?: string) {
  const raiz = tenantId ? `/tenants/${encodeURIComponent(tenantId)}/agents` : '/agents';
  return {
    obter: (id: string, sinal?: AbortSignal) => http.get<EstadoTeste>(`${raiz}/${id}/test`, sinal),
    enviar: (id: string, mensagem: string, conversaId?: string | null, simulacao?: { contatoTeste?: ContatoTeste; agoraSimulado?: string }) =>
      http.post<RespostaTeste>(`${raiz}/${id}/test/messages`, {
        mensagem,
        ...(conversaId ? { conversaId } : {}),
        ...(simulacao?.agoraSimulado ? { agoraSimulado: simulacao.agoraSimulado } : {}),
        ...(simulacao?.contatoTeste ? { contatoTeste: { nome: simulacao.contatoTeste.nome.trim(), telefone: simulacao.contatoTeste.telefone.trim() } } : {}),
      }),
    reiniciar: (id: string) => http.post<unknown>(`${raiz}/${id}/test/restart`),
  };
}
export type TesteApi = ReturnType<typeof testeApiDe>;

/** O teste dos agentes da própria empresa (conta cliente). A tela usa `useAmbienteAgentes().teste`, que também serve à Upp. */
export const testeApi = testeApiDe();

/** Nomes das acoes em linguagem simples (vem do gateway de acoes). */
export const NOMES_ACAO: Record<string, string> = {
  transferir_atendimento: 'Transferir atendimento',
  transferir_para_equipe: 'Transferir para equipe',
  transferir_para_atendente: 'Transferir para atendente',
  concluir_atendimento: 'Concluir atendimento',
  consultar_base: 'Consultar a base de conhecimento',
  atualizar_contato: 'Atualizar contato',
  criar_card_crm: 'Criar card no CRM',
  alterar_card_crm: 'Mover card no CRM',
  anotar_card: 'Anotar no card',
  marcar_resultado_card: 'Marcar ganho ou perdido',
  consultar_contato: 'Consultar informações do contato',
  interpretar_datas: 'Interpretar datas e horas',
  listar_equipes: 'Consultar equipes',
  listar_atendentes: 'Consultar atendentes',
  listar_etiquetas: 'Consultar etiquetas',
  listar_paineis_crm: 'Consultar painéis do CRM',
  consultar_painel_crm: 'Consultar etapas do painel',
  ler_atividade_agentes: 'Ler o que os agentes de IA fizeram',
  ler_numeros_atendimento: 'Ler os números do atendimento',
};

export const TEXTO_ENCERRAMENTO: Record<Encerramento, string> = {
  transferido: 'O atendimento foi encerrado (simulado). Reinicie a conversa para testar de novo.',
  concluido: 'O agente concluiu o atendimento (simulado). Reinicie a conversa para testar de novo.',
  nao_confirmado: 'O agente tentou encerrar o atendimento, mas a ação não foi confirmada. Você pode continuar a conversa.',
  falhou_apos_despedida: 'O agente se despediu, mas o encerramento do atendimento não foi concluído. Você pode continuar a conversa.',
};
