import type { PendenciaTeste } from '../teste';

/** Pendência de opção do rascunho, como o módulo `agentes` devolve ao compilar. */
export interface PendenciaOrigem {
  campo: string;
  motivo: string;
  referencia?: string;
}

/** Etapa do fluxo guiado a que o campo pertence (o front leva o usuário até ela). */
const ETAPA_POR_SECAO: Record<string, string> = {
  identidade: 'identidade',
  tom: 'identidade',
  objetivo: 'objetivo',
  respostas: 'respostas',
  formatacao: 'respostas',
  habilidades: 'habilidades',
  regras: 'regras',
  conhecimento: 'conhecimento',
  ia: 'ajustes',
  problemas: 'ajustes',
};

const MENSAGENS: Record<string, string> = {
  PROVEDOR_INDISPONIVEL: 'O provedor de IA escolhido não está mais disponível. Escolha outro nos ajustes de funcionamento.',
  PROVEDOR_SEM_CHAVE: 'O provedor de IA escolhido está sem chave cadastrada. Peça à Upp para cadastrar a chave.',
  MODELO_INDISPONIVEL: 'O modelo escolhido não está mais disponível. Escolha outro nos ajustes de funcionamento.',
  ESFORCO_INCOMPATIVEL: 'O nível de raciocínio escolhido não vale para este modelo. Ajuste nos ajustes de funcionamento.',
  FORMATACAO_MODELO_OBRIGATORIO: 'Escolha o modelo de formatação das mensagens na etapa de formatação.',
  FORMATACAO_MODELO_INDISPONIVEL: 'O modelo de formatação escolhido não está mais disponível no provedor do agente. Escolha outro.',
  HABILIDADE_INDISPONIVEL: 'Uma habilidade ativa deixou de estar disponível. Desative-a ou peça ajuda à Upp.',
  BASE_INDISPONIVEL: 'Uma base de conhecimento vinculada não está mais disponível. Troque ou remova o vínculo.',
};

const MENSAGEM_PADRAO = 'Há uma opção do rascunho que precisa ser corrigida antes de testar.';

export function etapaDoCampo(campo: string): string {
  // Passo 1 da esteira (G4): o nome do agente é da etapa "Quem é o agente"; o resto da identidade segue na etapa Identidade.
  if (campo === 'identidade.nome') return 'quem';
  const secao = campo.split('.')[0] ?? '';
  return ETAPA_POR_SECAO[secao] ?? 'revisao';
}

/** Toda pendência de opção bloqueia o teste e a publicação (spec 3.1). */
export function mapearPendencias(origem: readonly PendenciaOrigem[]): PendenciaTeste[] {
  return origem.map((p) => ({
    etapa: etapaDoCampo(p.campo),
    campo: p.campo,
    mensagem: MENSAGENS[p.motivo] ?? MENSAGEM_PADRAO,
    bloqueante: true,
  }));
}
