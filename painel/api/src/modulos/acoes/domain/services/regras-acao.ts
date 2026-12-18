import { assinarTexto } from '../../../../compartilhado/domain/assinatura';
import {
  alterarCardTemLimite,
  CHAVE_CAMPO_CANAL,
  type CampoConfig,
  type ConfigRegistrarCrm,
  contatoTemLimite,
  criarCardTemLimite,
  crmTemLimite,
  CSAT_PADRAO,
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_ANOTAR_CARD,
  HABILIDADE_ATUALIZAR_CONTATO,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_CRM,
  HABILIDADE_RESULTADO_CARD,
  HABILIDADE_TRANSFERIR,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_TRANSFERIR_EQUIPE,
  LIMITES_CONFIG_ACAO,
  lerConfigAlterarCard,
  lerConfigAtualizarContato,
  lerConfigCriarCard,
  lerConfigRegistrarCrm,
  lerConfigConcluir,
  lerConfigResultadoCard,
  lerConfigTransferir,
  lerConfigTransferirPara,
  type RegraCsat,
  resultadoCardTemLimite,
  transferirParaTemLimite,
  transferirTemLimite,
} from '../../../../compartilhado/domain/config-acoes';
import { idDoCanalSeguro } from '../../../../compartilhado/domain/id-canal-seguro';
import { type AcaoGateway, DEFINICOES_ACAO, type DefinicaoAcao, type PedidoAcao, type ResultadoAcao } from '../acao';
import { type ItemBruto, MAXIMO_BUSCA } from './lista-catalogo';
import { emailValido, limparLinha, limparMensagem, neutralizarFormula, normalizarNumero, tamanhoCodePoints } from './texto-acao';

/** Configuração das ações no agente (`config.habilidades.acoes`), congelada na versão: uma entrada por chave de habilidade. */
export type ConfigAcoesSnapshot = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/** O que a regra precisa do snapshot. `SnapshotAcao` (módulo `agentes`) é compatível com esta forma. */
export interface SnapshotDaAcao {
  tenantId: string;
  agenteId: string;
  modo: 'producao' | 'teste';
  habilidades: readonly string[];
  /** Nome do agente que assina as mensagens fixas (já limpo), ou ausente/nulo. Para as ações futuras que enviam mensagem. */
  assinatura: string | null;
  /** Config das ações da versão congelada. Define os ids permitidos (equipe, atendente, funil...): o modelo escolhe dentro deles e o id escolhido é conferido contra ela. */
  configAcoes: ConfigAcoesSnapshot;
  /**
   * `true` quando a versão foi compilada no formato por habilidade (15/12/2026: manifesto com `acoes_por_habilidade`): cada ação do CRM tem a
   * habilidade e a configuração PRÓPRIAS. Ausente ou `false` = versão publicada antes disso, em que `criar_card_crm` ("Registrar no CRM")
   * liberava as quatro ações e `transferir_atendimento` cobria equipe e atendente: essas versões seguem valendo exatamente como foram publicadas.
   */
  acoesPorHabilidade?: boolean;
}

/** O que a regra decidiu fazer. Regras futuras acrescentam aqui os ids já resolvidos a partir de `configAcoes`. */
export interface PlanoAcao {
  readonly acao: AcaoGateway;
  /** Chave da configuração (ou o tipo do destino, sem limite) que vai à auditoria. Nunca nome, id enviado pelo modelo nem texto do contato. */
  readonly destinoChave?: string;
  readonly [campo: string]: unknown;
}

/**
 * `repetivel`: a recusa veio ANTES de agir (parâmetro inválido, id fora do limite): nada foi chamado no canal, nada é gravado em
 * `action_logs` e a tentativa da ação não é gasta, então o modelo pode corrigir e chamar de novo. Sem `repetivel` (habilitação ausente,
 * configuração fora do formato, versão de outra empresa) a recusa é definitiva e fica registrada.
 */
export type DecisaoPlano = { ok: true; plano: PlanoAcao } | { ok: false; detalhe: string; repetivel?: boolean };

/** Resultado simulado (modo teste e demonstração): nada muda no UppChannel. */
export interface ResultadoSimulado {
  sucesso: true;
  /** Aviso de simulação: vai só à tela do chat de teste e ao `action_logs`. */
  detalhe: string;
  /** O que o MODELO recebe: o mesmo texto de sucesso da produção (`textoSucesso`), para a conversa de teste se comportar como a real. */
  detalheModelo: string;
  dados: ResultadoAcao['dados'];
}

/**
 * Textos de recusa. NUNCA usar "não confirmada": essa expressão sinaliza ação possivelmente efetivada
 * (o motor e a `ExecucaoApi` reconhecem o texto).
 */
export const RECUSAS = {
  snapshotInvalido: 'A versão do agente não pertence a esta empresa, a este agente ou a este modo de execução.',
  habilidadeAusente: 'Esta ação não está liberada para este agente.',
  parametrosInvalidos: 'Os parâmetros da ação estão fora do formato permitido.',
  configuracaoInvalida: 'Esta ação não está configurada corretamente para este agente.',
  atendimentoEncerrado: 'O atendimento já foi encerrado nesta execução. Nenhuma outra ação pode ser feita agora.',
  encerramentoJaFeito: 'Só é possível uma ação de encerramento por execução, e uma já foi feita.',
  tetoDeAcoes: 'O limite de ações por execução foi atingido. Nenhuma outra ação pode ser feita agora.',
  acaoJaFeita: 'Esta ação já foi pedida nesta execução e não pode ser repetida.',
  consultaEsgotada: 'O limite de consultas desta lista nesta execução foi atingido. Use o que já foi devolvido ou siga a conversa.',
} as const;

/**
 * Regra de UMA habilidade do gateway (Strategy, docs/architecture.md, seção 9). Pura: só pedido e snapshot.
 * O modelo só pode mandar parâmetros da ação (strings curtas), nunca destinos: ids vêm de `snapshot.configAcoes`.
 */
export interface RegraAcao extends DefinicaoAcao {
  readonly acao: AcaoGateway;
  /** Recebe o pedido com `parametros` JÁ VALIDADOS contra `parametros` (esquema estrito da ação) e o snapshot com a config. */
  planejar(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano;
  /** Resultado do modo teste. Recebe o plano: a validação (parâmetros, config, habilidade) já rodou inteira, e o canal nunca é chamado. */
  simular(plano: PlanoAcao): ResultadoSimulado;
  /** Texto de SUCESSO da ação (produção). Fonte única: as estratégias o usam no sucesso real e o teste o devolve ao modelo. Cita só chaves da configuração. */
  textoSucesso(plano: PlanoAcao): string;
}

const recusa = (detalhe: string): DecisaoPlano => ({ ok: false, detalhe });
/** Recusa de parâmetro ou de limite: o modelo pode corrigir e tentar de novo (ver `DecisaoPlano.repetivel`). */
const corrigir = (detalhe: string): DecisaoPlano => ({ ok: false, detalhe, repetivel: true });

/** Simulação do modo teste: `aviso` para a tela, `modelo` (o texto de sucesso real) para o agente. */
const simulado = (aviso: string, modelo: string): ResultadoSimulado => ({ sucesso: true, detalhe: aviso, detalheModelo: modelo, dados: null });

export const regraConsultarContato: RegraAcao = {
  acao: 'consultar_contato',
  ...DEFINICOES_ACAO.consultar_contato,
  planejar: (pedido, snapshot) => (snapshot.habilidades.includes(pedido.acao) ? { ok: true, plano: { acao: pedido.acao } } : recusa(RECUSAS.habilidadeAusente)),
  // Sem dados: o motor usa o contato do chat de teste que ele mesmo recebeu.
  simular: () => simulado('Consulta de contato simulada (teste).', 'Contato consultado.'),
  textoSucesso: () => 'Contato consultado.',
};


// ---------- ações de atendimento (13/12/2026; contrato/README.md, seção 3.2) ----------
// Desde 14/12/2026 o modelo manda ids obtidos pelas consultas (`listar_*`); a configuração da habilidade é só um LIMITE opcional.

/** Limites de negócio dos textos do modelo. */
export const LIMITES_TEXTO_ACAO = { despedida: 300, nome: 120, email: 254, valorCampo: 200, anotacao: 1000, tituloCard: 120, descricaoCard: 1000 } as const;

/** Plano de `concluir_atendimento`: `mensagem` é a despedida JÁ assinada (ou `null`: nada a enviar). */
export interface PlanoConcluir extends PlanoAcao {
  readonly acao: 'concluir_atendimento';
  readonly csat: RegraCsat;
  readonly mensagem: string | null;
}

/** Plano de `transferir_atendimento`. `chave` só existe quando o destino saiu da lista da configuração (limite). */
export interface PlanoTransferir extends PlanoAcao {
  readonly acao: 'transferir_atendimento';
  readonly destino: { readonly chave: string | null; readonly tipo: 'equipe' | 'atendente'; readonly id: string };
  readonly mensagem: string | null;
}

/** O que muda no contato: só o que o modelo pediu (e a configuração, se houver limite, liberou), já limpo. Dado pessoal: nunca vai a log. */
export interface PlanoAtualizarContato extends PlanoAcao {
  readonly acao: 'atualizar_contato';
  readonly alteracoes: {
    nome?: string;
    email?: string;
    anotacao?: string;
    etiquetaId?: string;
    campo?: { chave: string; valor: string };
  };
}

const naoVazio = (v: string | undefined): v is string => v !== undefined && v.trim() !== '';
const lista = (chaves: readonly string[]): string => chaves.join(', ');
const minuscula = (t: string): string => t.trim().toLowerCase();

type Preparada = { ok: true; mensagem: string | null } | { ok: false; detalhe: string };

/** Despedida escrita pelo agente: limpa, até 300 caracteres e assinada como as demais mensagens. Vazia = não envia nada. */
function prepararDespedida(bruta: string | undefined, assinatura: string | null): Preparada {
  const limpa = limparMensagem(bruta ?? '');
  if (!limpa) return { ok: true, mensagem: null };
  if (tamanhoCodePoints(limpa) > LIMITES_TEXTO_ACAO.despedida) {
    return { ok: false, detalhe: `A despedida passa de ${LIMITES_TEXTO_ACAO.despedida} caracteres. Escreva uma mais curta.` };
  }
  return { ok: true, mensagem: assinarTexto(limpa, assinatura) };
}

type IdLido = { ok: true; id: string } | { ok: false; detalhe: string };

/**
 * Id do canal que o modelo devolve (vindo de uma consulta). Só o formato é conferido aqui: ele entra em URL do canal, então precisa
 * passar por `idDoCanalSeguro`. O `detalhe` nunca repete o valor enviado.
 */
function lerId(bruto: string | undefined, de: string, consulta: string): IdLido {
  const id = (bruto ?? '').trim();
  if (!id) return { ok: false, detalhe: `Informe o id ${de}. Use ${consulta} para obtê-lo pelo nome e nunca invente um id.` };
  if (id.length > LIMITES_CONFIG_ACAO.idMax || !idDoCanalSeguro(id)) {
    return { ok: false, detalhe: `O id ${de} informado não é válido. Use exatamente o id devolvido por ${consulta}.` };
  }
  return { ok: true, id };
}

export const regraConcluirAtendimento: RegraAcao = {
  acao: 'concluir_atendimento',
  ...DEFINICOES_ACAO.concluir_atendimento,
  planejar: (pedido, snapshot) => {
    if (!snapshot.habilidades.includes(pedido.acao)) return recusa(RECUSAS.habilidadeAusente);
    const config = lerConfigConcluir(snapshot.configAcoes[pedido.acao]);
    if (!config) return recusa(RECUSAS.configuracaoInvalida);
    const despedida = prepararDespedida(pedido.parametros.despedida, snapshot.assinatura);
    if (!despedida.ok) return corrigir(despedida.detalhe);
    // Sem configuração a pesquisa de satisfação é a padrão (só se houve interação).
    const plano: PlanoConcluir = { acao: 'concluir_atendimento', csat: config.csat ?? CSAT_PADRAO, mensagem: despedida.mensagem };
    return { ok: true, plano };
  },
  simular: () => simulado('Conclusão simulada (teste). Nada foi alterado no UppChannel.', 'Atendimento concluído.'),
  textoSucesso: () => 'Atendimento concluído.',
};

const CONSULTA_EQUIPES_OU_ATENDENTES = 'listar_equipes ou listar_atendentes';

function rotuloDestino(p: PlanoTransferir): string {
  return p.destino.chave ? `para o destino "${p.destino.chave}"` : p.destino.tipo === 'equipe' ? 'para a equipe' : 'para o atendente';
}

/** Tipo do destino → a habilidade que o libera (formato por habilidade) e o texto das consultas. */
const TRANSFERIR_POR_TIPO = {
  equipe: { habilidade: HABILIDADE_TRANSFERIR_EQUIPE, de: 'da equipe', consulta: 'listar_equipes' },
  atendente: { habilidade: HABILIDADE_TRANSFERIR_ATENDENTE, de: 'do atendente', consulta: 'listar_atendentes' },
} as const;

/** VERSÕES PUBLICADAS ANTES DE 15/12/2026: a habilidade `transferir_atendimento` cobre equipe e atendente. Mantido como foi publicado. */
function planejarTransferirLegado(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  const config = lerConfigTransferir(snapshot.configAcoes[HABILIDADE_TRANSFERIR]);
  if (!config) return recusa(RECUSAS.configuracaoInvalida);
  const destinos = config.destinos ?? [];
  const limite = transferirTemLimite(config);
  const despedida = prepararDespedida(pedido.parametros.despedida, snapshot.assinatura);
  if (!despedida.ok) return corrigir(despedida.detalhe);
  const p = pedido.parametros;

  // Formato antigo (versão publicada antes de 14/12/2026): o modelo manda a CHAVE do destino da configuração, sem id.
  if (!naoVazio(p.id) && naoVazio(p.destino)) {
    if (!limite) return corrigir(`Informe o tipo e o id do destino. Use ${CONSULTA_EQUIPES_OU_ATENDENTES} para obter o id pelo nome.`);
    // A chave vem do modelo e é só comparada: o `detalhe` nunca a repete, só lista as chaves da configuração.
    const antigo = destinos.find((d) => d.chave === minuscula(p.destino!));
    if (!antigo) return corrigir(`Destino fora da lista. Destinos válidos: ${lista(destinos.map((d) => d.chave))}.`);
    const plano: PlanoTransferir = { acao: 'transferir_atendimento', destinoChave: antigo.chave, destino: { chave: antigo.chave, tipo: antigo.tipo, id: antigo.id }, mensagem: despedida.mensagem };
    return { ok: true, plano };
  }

  const tipo = minuscula(p.tipo ?? '');
  if (tipo !== 'equipe' && tipo !== 'atendente') return corrigir('Informe o tipo do destino: "equipe" ou "atendente".');
  const id = lerId(p.id, tipo === 'equipe' ? 'da equipe' : 'do atendente', tipo === 'equipe' ? 'listar_equipes' : 'listar_atendentes');
  if (!id.ok) return corrigir(id.detalhe);
  // Com limite, só vale o que a configuração lista (mesmo id e mesmo tipo).
  const doLimite = limite ? destinos.find((d) => d.id === id.id && d.tipo === tipo) : undefined;
  if (limite && !doLimite) {
    return corrigir(`Este agente só pode transferir para os destinos permitidos. Consulte ${tipo === 'equipe' ? 'listar_equipes' : 'listar_atendentes'} e use um item da lista.`);
  }
  const chave = doLimite?.chave ?? null;
  const plano: PlanoTransferir = { acao: 'transferir_atendimento', destinoChave: chave ?? tipo, destino: { chave, tipo, id: id.id }, mensagem: despedida.mensagem };
  return { ok: true, plano };
}

/**
 * Formato por habilidade (15/12/2026): `transferir_para_equipe` libera `tipo = "equipe"` e `transferir_para_atendente` libera `tipo = "atendente"`;
 * cada uma com o seu limite opcional (`destinos`). O motor monta uma ferramenta por habilidade e fixa o `tipo`; o gateway confere de novo.
 */
function planejarTransferirPorHabilidade(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  if (!snapshot.habilidades.includes(HABILIDADE_TRANSFERIR_EQUIPE) && !snapshot.habilidades.includes(HABILIDADE_TRANSFERIR_ATENDENTE)) return recusa(RECUSAS.habilidadeAusente);
  const p = pedido.parametros;
  const tipo = minuscula(p.tipo ?? '');
  if (tipo !== 'equipe' && tipo !== 'atendente') return corrigir('Informe o tipo do destino: "equipe" ou "atendente".');
  const alvo = TRANSFERIR_POR_TIPO[tipo];
  if (!snapshot.habilidades.includes(alvo.habilidade)) return recusa(RECUSAS.habilidadeAusente);
  const config = lerConfigTransferirPara(snapshot.configAcoes[alvo.habilidade]);
  if (!config) return recusa(RECUSAS.configuracaoInvalida);
  const despedida = prepararDespedida(p.despedida, snapshot.assinatura);
  if (!despedida.ok) return corrigir(despedida.detalhe);
  const id = lerId(p.id, alvo.de, alvo.consulta);
  if (!id.ok) return corrigir(id.detalhe);
  const limite = transferirParaTemLimite(config);
  const doLimite = limite ? (config.destinos ?? []).find((d) => d.id === id.id) : undefined;
  if (limite && !doLimite) return corrigir(`Este agente só pode transferir para os destinos permitidos. Consulte ${alvo.consulta} e use um item da lista.`);
  const chave = doLimite?.chave ?? null;
  const plano: PlanoTransferir = { acao: 'transferir_atendimento', destinoChave: chave ?? tipo, destino: { chave, tipo, id: id.id }, mensagem: despedida.mensagem };
  return { ok: true, plano };
}

export const regraTransferirAtendimento: RegraAcao = {
  acao: 'transferir_atendimento',
  ...DEFINICOES_ACAO.transferir_atendimento,
  planejar: (pedido, snapshot) =>
    snapshot.habilidades.includes(HABILIDADE_TRANSFERIR) ? planejarTransferirLegado(pedido, snapshot) : planejarTransferirPorHabilidade(pedido, snapshot),
  // O `detalhe` cita só a chave configurada ou o tipo (nunca nome, id nem o que o modelo escreveu).
  simular: (plano) =>
    simulado(`Transferência simulada ${rotuloDestino(plano as PlanoTransferir)} (teste). Nada foi alterado no UppChannel.`, regraTransferirAtendimento.textoSucesso(plano)),
  textoSucesso: (plano) => `Atendimento transferido ${rotuloDestino(plano as PlanoTransferir)}.`,
};

function valorLivre(limpo: string): { ok: true; valor: string } | { ok: false; detalhe: string } {
  if (tamanhoCodePoints(limpo) > LIMITES_TEXTO_ACAO.valorCampo) return { ok: false, detalhe: `O valor do campo passa de ${LIMITES_TEXTO_ACAO.valorCampo} caracteres.` };
  return { ok: true, valor: neutralizarFormula(limpo) };
}

/** Valor de um campo personalizado conforme o tipo: texto limpo e neutralizado, número, ou uma das opções da configuração. */
function valorDoCampo(campo: CampoConfig, bruto: string): { ok: true; valor: string } | { ok: false; detalhe: string } {
  const limpo = limparLinha(bruto);
  if (campo.tipo === 'numero') {
    const n = normalizarNumero(limpo);
    return n === null ? { ok: false, detalhe: 'O valor deste campo precisa ser um número.' } : { ok: true, valor: n };
  }
  if (campo.tipo === 'opcao') {
    const opcoes = campo.opcoes ?? [];
    const escolhida = opcoes.find((o) => o === limpo) ?? opcoes.find((o) => o.toLowerCase() === limpo.toLowerCase());
    // A opção gravada é a da configuração (texto do cliente), nunca o que o modelo escreveu.
    return escolhida === undefined ? { ok: false, detalhe: `Valor fora das opções deste campo. Opções válidas: ${lista(opcoes)}.` } : { ok: true, valor: escolhida };
  }
  return valorLivre(limpo);
}

export const regraAtualizarContato: RegraAcao = {
  acao: 'atualizar_contato',
  ...DEFINICOES_ACAO.atualizar_contato,
  planejar: (pedido, snapshot) => {
    if (!snapshot.habilidades.includes(pedido.acao)) return recusa(RECUSAS.habilidadeAusente);
    const config = lerConfigAtualizarContato(snapshot.configAcoes[pedido.acao]);
    if (!config) return recusa(RECUSAS.configuracaoInvalida);
    // Sem configuração (nada liberado) não há limite: nome, e-mail, anotação, qualquer etiqueta e qualquer campo. Com configuração vale ela inteira.
    const limite = contatoTemLimite(config);
    const p = pedido.parametros;
    const alteracoes: PlanoAtualizarContato['alteracoes'] = {};

    if (naoVazio(p.nome)) {
      if (limite && config.permitirNome !== true) return corrigir('Este agente não pode alterar o nome do contato.');
      const nome = limparLinha(p.nome);
      if (!nome) return corrigir('O nome informado está vazio.');
      if (tamanhoCodePoints(nome) > LIMITES_TEXTO_ACAO.nome) return corrigir(`O nome passa de ${LIMITES_TEXTO_ACAO.nome} caracteres.`);
      alteracoes.nome = neutralizarFormula(nome);
    }
    if (naoVazio(p.email)) {
      if (limite && config.permitirEmail !== true) return corrigir('Este agente não pode alterar o e-mail do contato.');
      const email = limparLinha(p.email);
      if (!emailValido(email)) return corrigir(`O e-mail informado não tem um formato válido (até ${LIMITES_TEXTO_ACAO.email} caracteres).`);
      alteracoes.email = email;
    }
    if (naoVazio(p.anotacao)) {
      if (limite && config.permitirAnotacao !== true) return corrigir('Este agente não pode alterar a anotação do contato.');
      const anotacao = limparLinha(p.anotacao);
      if (!anotacao) return corrigir('A anotação informada está vazia.');
      if (tamanhoCodePoints(anotacao) > LIMITES_TEXTO_ACAO.anotacao) return corrigir(`A anotação passa de ${LIMITES_TEXTO_ACAO.anotacao} caracteres.`);
      alteracoes.anotacao = neutralizarFormula(anotacao);
    }
    if (naoVazio(p.etiqueta_id) || naoVazio(p.etiqueta)) {
      const etiquetas = config.etiquetas ?? [];
      if (limite && etiquetas.length === 0) return corrigir('Este agente não pode aplicar etiquetas no contato.');
      if (naoVazio(p.etiqueta_id)) {
        const id = lerId(p.etiqueta_id, 'da etiqueta', 'listar_etiquetas');
        if (!id.ok) return corrigir(id.detalhe);
        if (limite && !etiquetas.some((e) => e.id === id.id)) return corrigir('Este agente só pode aplicar as etiquetas permitidas. Consulte listar_etiquetas e use um item da lista.');
        alteracoes.etiquetaId = id.id;
      } else {
        // Formato antigo: a CHAVE da etiqueta da configuração. Sem limite não há chave a resolver.
        if (!limite) return corrigir('Informe o id da etiqueta. Use listar_etiquetas para obtê-lo pelo nome e nunca invente um id.');
        const etiqueta = etiquetas.find((e) => e.chave === minuscula(p.etiqueta!));
        if (!etiqueta) return corrigir(`Etiqueta fora da lista. Etiquetas válidas: ${lista(etiquetas.map((e) => e.chave))}.`);
        alteracoes.etiquetaId = etiqueta.id;
      }
    }
    const temCampo = naoVazio(p.campo);
    const temValor = naoVazio(p.valor);
    if (temCampo || temValor) {
      const campos = config.campos ?? [];
      if (limite && campos.length === 0) return corrigir('Este agente não pode alterar campos do contato.');
      if (!temCampo) return corrigir(limite ? `Informe qual campo receberá o valor. Campos válidos: ${lista(campos.map((c) => c.chave))}.` : 'Informe qual campo receberá o valor.');
      const chavePedida = p.campo!.trim();
      if (!temValor) return corrigir('Informe o valor do campo.');
      if (limite) {
        const campo = campos.find((c) => c.chave === chavePedida) ?? campos.find((c) => c.chave.toLowerCase() === chavePedida.toLowerCase());
        if (!campo) return corrigir(`Campo fora da lista. Campos válidos: ${lista(campos.map((c) => c.chave))}.`);
        const valor = valorDoCampo(campo, p.valor!);
        if (!valor.ok) return corrigir(valor.detalhe);
        alteracoes.campo = { chave: campo.chave, valor: valor.valor };
      } else {
        // Sem limite: qualquer campo personalizado (chave do canal + valor em texto).
        if (!CHAVE_CAMPO_CANAL.test(chavePedida)) return corrigir('O nome do campo informado não é válido.');
        const valor = valorLivre(limparLinha(p.valor!));
        if (!valor.ok) return corrigir(valor.detalhe);
        alteracoes.campo = { chave: chavePedida, valor: valor.valor };
      }
    }

    if (Object.keys(alteracoes).length === 0) return corrigir('Nenhum dado foi informado para atualizar o contato.');
    const plano: PlanoAtualizarContato = { acao: 'atualizar_contato', alteracoes };
    return { ok: true, plano };
  },
  simular: () => simulado('Atualização de contato simulada (teste). Nada foi alterado no UppChannel.', 'Contato atualizado.'),
  textoSucesso: () => 'Contato atualizado.',
};

// ---------- ações do CRM (14/12/2026; contrato/README.md, seção 3.4) ----------

/** Plano de `criar_card_crm`. `chave` da etapa só existe quando ela saiu da lista da configuração (limite). */
export interface PlanoCriarCard extends PlanoAcao {
  readonly acao: 'criar_card_crm';
  readonly titulo: string;
  readonly descricao: string | null;
  readonly etapa: { readonly chave: string | null; readonly id: string };
  /** Painel do card: vai ao vínculo da conversa (id do canal). */
  readonly painelId: string;
}

export interface PlanoAlterarCard extends PlanoAcao {
  readonly acao: 'alterar_card_crm';
  readonly etapa: { readonly chave: string | null; readonly id: string };
}

export interface PlanoAnotarCard extends PlanoAcao {
  readonly acao: 'anotar_card';
  readonly texto: string;
}

export interface PlanoResultadoCard extends PlanoAcao {
  readonly acao: 'marcar_resultado_card';
  readonly resultado: 'ganho' | 'perdido';
  readonly motivo?: { readonly chave: string | null; readonly id: string };
}

type ConfigCrmLida = { ok: true; config: ConfigRegistrarCrm; limite: boolean } | { ok: false; detalhe: string };

/** LEGADO: uma habilidade (`criar_card_crm`) libera as quatro ações: a habilidade precisa estar no snapshot e a configuração, se houver, no formato. */
function lerConfigCrmDoSnapshot(snapshot: SnapshotDaAcao): ConfigCrmLida {
  if (!snapshot.habilidades.includes(HABILIDADE_CRM)) return { ok: false, detalhe: RECUSAS.habilidadeAusente };
  const config = lerConfigRegistrarCrm(snapshot.configAcoes[HABILIDADE_CRM]);
  if (!config) return { ok: false, detalhe: RECUSAS.configuracaoInvalida };
  return { ok: true, config, limite: crmTemLimite(config) };
}

type ConfigLida<T> = { ok: true; config: T } | { ok: false; detalhe: string };

/** Formato por habilidade: a habilidade PRÓPRIA da ação precisa estar no snapshot e a configuração dela, se houver, no formato. */
function lerConfigDaHabilidade<T>(snapshot: SnapshotDaAcao, habilidade: string, ler: (valor: unknown) => T | null): ConfigLida<T> {
  if (!snapshot.habilidades.includes(habilidade)) return { ok: false, detalhe: RECUSAS.habilidadeAusente };
  const config = ler(snapshot.configAcoes[habilidade]);
  if (!config) return { ok: false, detalhe: RECUSAS.configuracaoInvalida };
  return { ok: true, config };
}

/** As versões compiladas no formato por habilidade (manifesto com `acoes_por_habilidade`) usam as regras novas; as demais, as legadas. */
const porHabilidade = (snapshot: SnapshotDaAcao): boolean => snapshot.acoesPorHabilidade === true;

const CONSULTA_ETAPAS = 'consultar_painel_crm';

const chaveEntreAspas = (chave: string | null): string => (chave ? ` para "${chave}"` : '');

type TextoCard = { ok: true; titulo: string; descricao: string } | { ok: false; detalhe: string };

/** Título (1 a 120) e descrição (até 1000) do card, já limpos. Mensagens iguais nos dois formatos. */
function lerTextoCard(p: PedidoAcao['parametros']): TextoCard {
  const titulo = limparLinha(p.titulo ?? '');
  if (!titulo) return { ok: false, detalhe: 'Informe o título do card.' };
  if (tamanhoCodePoints(titulo) > LIMITES_TEXTO_ACAO.tituloCard) return { ok: false, detalhe: `O título passa de ${LIMITES_TEXTO_ACAO.tituloCard} caracteres. Escreva um mais curto.` };
  const descricao = limparMensagem(p.descricao ?? '');
  if (tamanhoCodePoints(descricao) > LIMITES_TEXTO_ACAO.descricaoCard) return { ok: false, detalhe: `A descrição passa de ${LIMITES_TEXTO_ACAO.descricaoCard} caracteres. Escreva uma mais curta.` };
  return { ok: true, titulo, descricao };
}

function planoCriarCard(texto: { titulo: string; descricao: string }, etapa: { chave: string | null; id: string }, painelId: string): DecisaoPlano {
  const plano: PlanoCriarCard = {
    acao: 'criar_card_crm',
    ...(etapa.chave ? { destinoChave: etapa.chave } : {}),
    titulo: neutralizarFormula(texto.titulo),
    descricao: texto.descricao ? neutralizarFormula(texto.descricao) : null,
    etapa,
    painelId,
  };
  return { ok: true, plano };
}

/** LEGADO (versões publicadas com "Registrar no CRM"). */
function planejarCriarCardLegado(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  const lida = lerConfigCrmDoSnapshot(snapshot);
  if (!lida.ok) return recusa(lida.detalhe);
  const p = pedido.parametros;
  const texto = lerTextoCard(p);
  if (!texto.ok) return corrigir(texto.detalhe);

  const { config, limite } = lida;
  const etapas = config.etapas ?? [];
  let painelId: string;
  let etapa: { chave: string | null; id: string };
  if (limite) {
    painelId = config.painel!.id;
    if (naoVazio(p.painel_id) && p.painel_id.trim() !== painelId) return corrigir('Este agente só pode criar cards no painel permitido. Consulte listar_paineis_crm e use o painel da lista.');
    if (!naoVazio(p.etapa_id)) {
      // Formato antigo: sem etapa informada o card nasce na PRIMEIRA etapa da configuração (a etapa de entrada).
      if (etapas.length === 0) return corrigir(`Informe o id da etapa. Use ${CONSULTA_ETAPAS} para obtê-lo pelo nome e nunca invente um id.`);
      etapa = { chave: etapas[0]!.chave, id: etapas[0]!.id };
    } else {
      const id = lerId(p.etapa_id, 'da etapa', CONSULTA_ETAPAS);
      if (!id.ok) return corrigir(id.detalhe);
      const daLista = etapas.find((e) => e.id === id.id);
      if (etapas.length > 0 && !daLista) return corrigir(`Este agente só pode usar as etapas permitidas. Consulte ${CONSULTA_ETAPAS} e use um item da lista.`);
      etapa = { chave: daLista?.chave ?? null, id: id.id };
    }
  } else {
    const painel = lerId(p.painel_id, 'do painel', 'listar_paineis_crm');
    if (!painel.ok) return corrigir(painel.detalhe);
    const id = lerId(p.etapa_id, 'da etapa', CONSULTA_ETAPAS);
    if (!id.ok) return corrigir(id.detalhe);
    painelId = painel.id;
    etapa = { chave: null, id: id.id };
  }
  return planoCriarCard(texto, etapa, painelId);
}

/** Formato por habilidade: `criar_card_crm` só cria. Com painel E etapas configurados o card nasce nesse painel e numa dessas etapas. */
function planejarCriarCard(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  const lida = lerConfigDaHabilidade(snapshot, HABILIDADE_CRIAR_CARD, lerConfigCriarCard);
  if (!lida.ok) return recusa(lida.detalhe);
  const p = pedido.parametros;
  const texto = lerTextoCard(p);
  if (!texto.ok) return corrigir(texto.detalhe);

  const { config } = lida;
  const limite = criarCardTemLimite(config);
  const painel = limite ? ({ ok: true, id: config.painel!.id } as const) : lerId(p.painel_id, 'do painel', 'listar_paineis_crm');
  if (!painel.ok) return corrigir(painel.detalhe);
  if (limite && naoVazio(p.painel_id) && p.painel_id.trim() !== painel.id) {
    return corrigir('Este agente só pode criar cards no painel permitido. Consulte listar_paineis_crm e use o painel da lista.');
  }
  const id = lerId(p.etapa_id, 'da etapa', CONSULTA_ETAPAS);
  if (!id.ok) return corrigir(id.detalhe);
  const daLista = limite ? (config.etapas ?? []).find((e) => e.id === id.id) : undefined;
  if (limite && !daLista) return corrigir(`Este agente só pode usar as etapas permitidas. Consulte ${CONSULTA_ETAPAS} e use um item da lista.`);
  return planoCriarCard(texto, { chave: daLista?.chave ?? null, id: id.id }, painel.id);
}

export const regraCriarCard: RegraAcao = {
  acao: 'criar_card_crm',
  ...DEFINICOES_ACAO.criar_card_crm,
  planejar: (pedido, snapshot) => (porHabilidade(snapshot) ? planejarCriarCard(pedido, snapshot) : planejarCriarCardLegado(pedido, snapshot)),
  simular: (plano) => simulado('Criação de card simulada (teste). Nada foi alterado no UppChannel.', regraCriarCard.textoSucesso(plano)),
  textoSucesso: (plano) => {
    const chave = (plano as PlanoCriarCard).etapa.chave;
    return chave ? `Card criado na etapa "${chave}".` : 'Card criado no CRM.';
  },
};

function planoAlterarCard(etapa: { chave: string | null; id: string }): DecisaoPlano {
  const plano: PlanoAlterarCard = { acao: 'alterar_card_crm', ...(etapa.chave ? { destinoChave: etapa.chave } : {}), etapa };
  return { ok: true, plano };
}

/** LEGADO. */
function planejarAlterarCardLegado(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  const lida = lerConfigCrmDoSnapshot(snapshot);
  if (!lida.ok) return recusa(lida.detalhe);
  const { config, limite } = lida;
  if (limite && config.permitirMover !== true) return corrigir('Este agente não pode mover o card de etapa.');
  const etapas = config.etapas ?? [];
  const p = pedido.parametros;
  let etapa: { chave: string | null; id: string };
  if (!naoVazio(p.etapa_id) && naoVazio(p.etapa)) {
    // Formato antigo: a CHAVE da etapa da configuração. A chave vem do modelo e é só comparada: o `detalhe` nunca a repete.
    if (!limite) return corrigir(`Informe o id da etapa. Use ${CONSULTA_ETAPAS} para obtê-lo pelo nome e nunca invente um id.`);
    const antiga = etapas.find((e) => e.chave === minuscula(p.etapa!));
    if (!antiga) return corrigir(`Etapa fora da lista. Etapas válidas: ${lista(etapas.map((e) => e.chave))}.`);
    etapa = { chave: antiga.chave, id: antiga.id };
  } else {
    const id = lerId(p.etapa_id, 'da etapa', CONSULTA_ETAPAS);
    if (!id.ok) return corrigir(id.detalhe);
    const daLista = limite ? etapas.find((e) => e.id === id.id) : undefined;
    if (limite && etapas.length > 0 && !daLista) return corrigir(`Este agente só pode usar as etapas permitidas. Consulte ${CONSULTA_ETAPAS} e use um item da lista.`);
    etapa = { chave: daLista?.chave ?? null, id: id.id };
  }
  return planoAlterarCard(etapa);
}

/** Formato por habilidade: `alterar_card_crm` move o card; com `etapas` configuradas só para uma delas. */
function planejarAlterarCard(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  const lida = lerConfigDaHabilidade(snapshot, HABILIDADE_ALTERAR_CARD, lerConfigAlterarCard);
  if (!lida.ok) return recusa(lida.detalhe);
  const limite = alterarCardTemLimite(lida.config);
  const id = lerId(pedido.parametros.etapa_id, 'da etapa', CONSULTA_ETAPAS);
  if (!id.ok) return corrigir(id.detalhe);
  const daLista = limite ? (lida.config.etapas ?? []).find((e) => e.id === id.id) : undefined;
  if (limite && !daLista) return corrigir(`Este agente só pode usar as etapas permitidas. Consulte ${CONSULTA_ETAPAS} e use um item da lista.`);
  return planoAlterarCard({ chave: daLista?.chave ?? null, id: id.id });
}

export const regraAlterarCard: RegraAcao = {
  acao: 'alterar_card_crm',
  ...DEFINICOES_ACAO.alterar_card_crm,
  planejar: (pedido, snapshot) => (porHabilidade(snapshot) ? planejarAlterarCard(pedido, snapshot) : planejarAlterarCardLegado(pedido, snapshot)),
  simular: (plano) => simulado(`Mudança de etapa simulada${chaveEntreAspas((plano as PlanoAlterarCard).etapa.chave)} (teste). Nada foi alterado no UppChannel.`, regraAlterarCard.textoSucesso(plano)),
  textoSucesso: (plano) => {
    const chave = (plano as PlanoAlterarCard).etapa.chave;
    return chave ? `Card movido para a etapa "${chave}".` : 'Card movido de etapa.';
  },
};

function planoAnotarCard(parametros: PedidoAcao['parametros']): DecisaoPlano {
  const texto = limparMensagem(parametros.texto ?? '');
  if (!texto) return corrigir('Informe o texto da anotação.');
  if (tamanhoCodePoints(texto) > LIMITES_TEXTO_ACAO.anotacao) return corrigir(`A anotação passa de ${LIMITES_TEXTO_ACAO.anotacao} caracteres. Escreva uma mais curta.`);
  const plano: PlanoAnotarCard = { acao: 'anotar_card', texto: neutralizarFormula(texto) };
  return { ok: true, plano };
}

export const regraAnotarCard: RegraAcao = {
  acao: 'anotar_card',
  ...DEFINICOES_ACAO.anotar_card,
  planejar: (pedido, snapshot) => {
    if (porHabilidade(snapshot)) {
      // Formato por habilidade: `anotar_card` não tem configuração; basta a habilidade própria.
      return snapshot.habilidades.includes(HABILIDADE_ANOTAR_CARD) ? planoAnotarCard(pedido.parametros) : recusa(RECUSAS.habilidadeAusente);
    }
    const lida = lerConfigCrmDoSnapshot(snapshot);
    if (!lida.ok) return recusa(lida.detalhe);
    if (lida.limite && lida.config.permitirAnotar !== true) return corrigir('Este agente não pode anotar no card.');
    return planoAnotarCard(pedido.parametros);
  },
  simular: () => simulado('Anotação no card simulada (teste). Nada foi alterado no UppChannel.', 'Anotação registrada no card.'),
  textoSucesso: () => 'Anotação registrada no card.',
};

/** LEGADO. */
function planejarResultadoCardLegado(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  const lida = lerConfigCrmDoSnapshot(snapshot);
  if (!lida.ok) return recusa(lida.detalhe);
  const { config, limite } = lida;
  const r = config.resultado;
  const liberados: ('ganho' | 'perdido')[] = limite
    ? [r?.permitirGanho === true && 'ganho', r?.permitirPerdido === true && 'perdido'].filter((x): x is 'ganho' | 'perdido' => typeof x === 'string')
    : ['ganho', 'perdido'];
  if (liberados.length === 0) return corrigir('Este agente não pode marcar o resultado do card.');
  const pedido1 = minuscula(pedido.parametros.resultado ?? '');
  const resultado = liberados.find((x) => x === pedido1);
  if (!resultado) return corrigir(`${pedido1 ? 'Resultado não liberado.' : 'Informe o resultado.'} Resultados válidos: ${lista(liberados)}.`);
  if (resultado === 'ganho') return { ok: true, plano: { acao: 'marcar_resultado_card', resultado } satisfies PlanoResultadoCard };

  const motivos = limite ? (r?.motivos ?? []) : [];
  const p = pedido.parametros;
  let motivo: { chave: string | null; id: string };
  if (!naoVazio(p.motivo_id) && naoVazio(p.motivo)) {
    // Formato antigo: a CHAVE do motivo da configuração.
    if (!limite) return corrigir('Informe o id do motivo da perda. Use consultar_painel_crm para obtê-lo pelo nome e nunca invente um id.');
    const antigo = motivos.find((m) => m.chave === minuscula(p.motivo!));
    if (!antigo) return corrigir(`Motivo fora da lista. Motivos válidos: ${lista(motivos.map((m) => m.chave))}.`);
    motivo = { chave: antigo.chave, id: antigo.id };
  } else {
    const id = lerId(p.motivo_id, 'do motivo da perda', CONSULTA_ETAPAS);
    if (!id.ok) return corrigir(id.detalhe);
    const daLista = motivos.find((m) => m.id === id.id);
    if (motivos.length > 0 && !daLista) return corrigir(`Este agente só pode usar os motivos de perda permitidos. Consulte ${CONSULTA_ETAPAS} e use um item da lista.`);
    motivo = { chave: daLista?.chave ?? null, id: id.id };
  }
  const plano: PlanoResultadoCard = { acao: 'marcar_resultado_card', ...(motivo.chave ? { destinoChave: motivo.chave } : {}), resultado, motivo };
  return { ok: true, plano };
}

/** Formato por habilidade: ganho e perdido valem os dois. Perdido exige `motivo_id`, que com `motivos` configurados precisa ser um deles. */
function planejarResultadoCard(pedido: PedidoAcao, snapshot: SnapshotDaAcao): DecisaoPlano {
  const lida = lerConfigDaHabilidade(snapshot, HABILIDADE_RESULTADO_CARD, lerConfigResultadoCard);
  if (!lida.ok) return recusa(lida.detalhe);
  const p = pedido.parametros;
  const pedido1 = minuscula(p.resultado ?? '');
  if (pedido1 !== 'ganho' && pedido1 !== 'perdido') return corrigir(`${pedido1 ? 'Resultado fora das opções.' : 'Informe o resultado.'} Resultados válidos: ganho, perdido.`);
  if (pedido1 === 'ganho') return { ok: true, plano: { acao: 'marcar_resultado_card', resultado: 'ganho' } satisfies PlanoResultadoCard };

  const motivos = lida.config.motivos ?? [];
  const id = lerId(p.motivo_id, 'do motivo da perda', CONSULTA_ETAPAS);
  if (!id.ok) return corrigir(id.detalhe);
  const daLista = resultadoCardTemLimite(lida.config) ? motivos.find((m) => m.id === id.id) : undefined;
  if (resultadoCardTemLimite(lida.config) && !daLista) return corrigir(`Este agente só pode usar os motivos de perda permitidos. Consulte ${CONSULTA_ETAPAS} e use um item da lista.`);
  const motivo = { chave: daLista?.chave ?? null, id: id.id };
  const plano: PlanoResultadoCard = { acao: 'marcar_resultado_card', ...(motivo.chave ? { destinoChave: motivo.chave } : {}), resultado: 'perdido', motivo };
  return { ok: true, plano };
}

export const regraResultadoCard: RegraAcao = {
  acao: 'marcar_resultado_card',
  ...DEFINICOES_ACAO.marcar_resultado_card,
  planejar: (pedido, snapshot) => (porHabilidade(snapshot) ? planejarResultadoCard(pedido, snapshot) : planejarResultadoCardLegado(pedido, snapshot)),
  simular: (plano) =>
    simulado(`Resultado "${(plano as PlanoResultadoCard).resultado}" simulado no card (teste). Nada foi alterado no UppChannel.`, regraResultadoCard.textoSucesso(plano)),
  // O `detalhe` cita só o resultado e a chave do motivo da configuração (quando há limite).
  textoSucesso: (plano) => {
    const p = plano as PlanoResultadoCard;
    if (!p.motivo) return 'Card marcado como ganho.';
    return p.motivo.chave ? `Card marcado como perdido (motivo "${p.motivo.chave}").` : 'Card marcado como perdido.';
  },
};

// ---------- consultas ao catálogo do canal (14/12/2026; contrato/README.md, seção 3.5) ----------
// Leitura sem efeito: o agente consulta pelo nome para obter o id antes de agir. Cada consulta só existe com a habilidade dona ligada.

export type RecursoConsulta = 'equipes' | 'atendentes' | 'etiquetas' | 'paineis';

/** Plano de uma listagem. `limite` = os itens permitidos pela configuração (a listagem devolve SÓ eles, sem chamar o canal); `null` = sem limite. */
export interface PlanoListar extends PlanoAcao {
  readonly recurso: RecursoConsulta;
  readonly busca: string;
  readonly limite: readonly ItemBruto[] | null;
}

/** Plano de `consultar_painel_crm`. Cada limite é `null` quando aquela lista não é restrita pela configuração. */
export interface PlanoConsultarPainel extends PlanoAcao {
  readonly acao: 'consultar_painel_crm';
  readonly painelId: string;
  readonly busca: string;
  /** Painel da configuração (com nome) quando há limite; só ele pode ser consultado. */
  readonly painelLimite: ItemBruto | null;
  readonly limiteEtapas: readonly ItemBruto[] | null;
  readonly limiteMotivos: readonly ItemBruto[] | null;
}

const SIMULA_CONSULTA = 'Consulta simulada (teste). Nada foi alterado no UppChannel.';

/** Busca digitada pelo modelo: uma linha, até `MAXIMO_BUSCA` caracteres. Acima disso é recusa corrigível. */
function lerBusca(bruta: string | undefined): { ok: true; busca: string } | { ok: false; detalhe: string } {
  const busca = limparLinha(bruta ?? '');
  if (tamanhoCodePoints(busca) > MAXIMO_BUSCA) return { ok: false, detalhe: `A busca passa de ${MAXIMO_BUSCA} caracteres. Use só um pedaço do nome.` };
  return { ok: true, busca };
}

const doLimiteConfig = (itens: readonly { id: string; nome: string }[]): ItemBruto[] => itens.map((i) => ({ id: i.id, nome: i.nome }));

function regraListar(
  acao: 'listar_equipes' | 'listar_atendentes' | 'listar_etiquetas' | 'listar_paineis_crm',
  recurso: RecursoConsulta,
  rotulo: string,
  liberada: (snapshot: SnapshotDaAcao) => boolean,
  limiteDe: (snapshot: SnapshotDaAcao) => readonly ItemBruto[] | null | 'invalida',
): RegraAcao {
  return {
    acao,
    ...DEFINICOES_ACAO[acao],
    planejar: (pedido, snapshot) => {
      if (!liberada(snapshot)) return recusa(RECUSAS.habilidadeAusente);
      const limite = limiteDe(snapshot);
      if (limite === 'invalida') return recusa(RECUSAS.configuracaoInvalida);
      const busca = lerBusca(pedido.parametros.busca);
      if (!busca.ok) return corrigir(busca.detalhe);
      const plano: PlanoListar = { acao, recurso, busca: busca.busca, limite };
      return { ok: true, plano };
    },
    simular: () => simulado(SIMULA_CONSULTA, `Lista de ${rotulo} consultada.`),
    textoSucesso: () => `Lista de ${rotulo} consultada.`,
  };
}

/**
 * Equipes e atendentes: a consulta existe com a habilidade da própria transferência (formato por habilidade) ou com a legada
 * `transferir_atendimento`. Com limite, a lista devolve só os destinos configurados do tipo.
 */
function limiteDeDestinos(snapshot: SnapshotDaAcao, tipo: 'equipe' | 'atendente'): readonly ItemBruto[] | null | 'invalida' {
  if (snapshot.habilidades.includes(HABILIDADE_TRANSFERIR)) {
    const config = lerConfigTransferir(snapshot.configAcoes[HABILIDADE_TRANSFERIR]);
    if (!config) return 'invalida';
    return transferirTemLimite(config) ? doLimiteConfig((config.destinos ?? []).filter((d) => d.tipo === tipo)) : null;
  }
  const config = lerConfigTransferirPara(snapshot.configAcoes[TRANSFERIR_POR_TIPO[tipo].habilidade]);
  if (!config) return 'invalida';
  return transferirParaTemLimite(config) ? doLimiteConfig(config.destinos ?? []) : null;
}

const liberaTransferir = (snapshot: SnapshotDaAcao, tipo: 'equipe' | 'atendente'): boolean =>
  snapshot.habilidades.includes(HABILIDADE_TRANSFERIR) || snapshot.habilidades.includes(TRANSFERIR_POR_TIPO[tipo].habilidade);

export const regraListarEquipes = regraListar('listar_equipes', 'equipes', 'equipes', (s) => liberaTransferir(s, 'equipe'), (s) => limiteDeDestinos(s, 'equipe'));

export const regraListarAtendentes = regraListar('listar_atendentes', 'atendentes', 'atendentes', (s) => liberaTransferir(s, 'atendente'), (s) => limiteDeDestinos(s, 'atendente'));

export const regraListarEtiquetas = regraListar(
  'listar_etiquetas',
  'etiquetas',
  'etiquetas',
  (s) => s.habilidades.includes(HABILIDADE_ATUALIZAR_CONTATO),
  (snapshot) => {
    const config = lerConfigAtualizarContato(snapshot.configAcoes[HABILIDADE_ATUALIZAR_CONTATO]);
    if (!config) return 'invalida';
    return contatoTemLimite(config) ? doLimiteConfig(config.etiquetas ?? []) : null;
  },
);

/** Habilidades do formato por habilidade que usam as consultas do CRM: criar e mover precisam do painel e da etapa; marcar resultado, dos motivos. */
const DONAS_DAS_CONSULTAS_CRM: readonly string[] = [HABILIDADE_CRIAR_CARD, HABILIDADE_ALTERAR_CARD, HABILIDADE_RESULTADO_CARD];

/** As consultas do CRM existem com a habilidade legada `criar_card_crm` (versões antigas) ou com qualquer uma das três do formato novo que as usam. */
const liberaConsultasCrm = (snapshot: SnapshotDaAcao): boolean =>
  porHabilidade(snapshot) ? DONAS_DAS_CONSULTAS_CRM.some((h) => snapshot.habilidades.includes(h)) : snapshot.habilidades.includes(HABILIDADE_CRM);

/** O que as consultas do CRM podem devolver. `null` = sem limite (o canal decide); lista = só esses itens. */
export interface LimitesConsultaCrm {
  /** Painel permitido (só com `criar_card_crm` limitada: painel E etapas). */
  readonly painel: ItemBruto | null;
  readonly etapas: readonly ItemBruto[] | null;
  readonly motivos: readonly ItemBruto[] | null;
}

/**
 * Formato por habilidade: as etapas listadas servem a quem cria e a quem move o card. Cada habilidade ligada traz o seu limite; a lista
 * devolvida é a UNIÃO deles, e basta uma ligada sem limite para a lista ficar sem limite (a regra de cada ação confere o seu limite de novo).
 * Sem criar nem mover ligadas, as etapas não têm limite. Os motivos de perda só valem com `marcar_resultado_card` (sem ela, nenhum é usável).
 */
export function limitesConsultaCrmPorHabilidade(snapshot: SnapshotDaAcao): LimitesConsultaCrm | 'invalida' {
  const tem = (h: string) => snapshot.habilidades.includes(h);
  let painel: ItemBruto | null = null;
  const limitesEtapas: (readonly ItemBruto[] | null)[] = [];
  if (tem(HABILIDADE_CRIAR_CARD)) {
    const c = lerConfigCriarCard(snapshot.configAcoes[HABILIDADE_CRIAR_CARD]);
    if (!c) return 'invalida';
    if (criarCardTemLimite(c)) painel = { id: c.painel!.id, nome: c.painel!.nome };
    limitesEtapas.push(criarCardTemLimite(c) ? doLimiteConfig(c.etapas ?? []) : null);
  }
  if (tem(HABILIDADE_ALTERAR_CARD)) {
    const c = lerConfigAlterarCard(snapshot.configAcoes[HABILIDADE_ALTERAR_CARD]);
    if (!c) return 'invalida';
    limitesEtapas.push(alterarCardTemLimite(c) ? doLimiteConfig(c.etapas ?? []) : null);
  }
  let etapas: readonly ItemBruto[] | null = null;
  if (limitesEtapas.length > 0 && limitesEtapas.every((l) => l !== null)) {
    const uniao = new Map<string, ItemBruto>();
    for (const lista of limitesEtapas) for (const item of lista!) if (!uniao.has(item.id)) uniao.set(item.id, item);
    etapas = [...uniao.values()];
  }
  let motivos: readonly ItemBruto[] | null = [];
  if (tem(HABILIDADE_RESULTADO_CARD)) {
    const c = lerConfigResultadoCard(snapshot.configAcoes[HABILIDADE_RESULTADO_CARD]);
    if (!c) return 'invalida';
    motivos = resultadoCardTemLimite(c) ? doLimiteConfig(c.motivos ?? []) : null;
  }
  return { painel, etapas, motivos };
}

export const regraListarPaineis = regraListar('listar_paineis_crm', 'paineis', 'painéis do CRM', liberaConsultasCrm, (snapshot) => {
  if (porHabilidade(snapshot)) {
    const limites = limitesConsultaCrmPorHabilidade(snapshot);
    return limites === 'invalida' ? 'invalida' : limites.painel ? [limites.painel] : null;
  }
  const config = lerConfigRegistrarCrm(snapshot.configAcoes[HABILIDADE_CRM]);
  if (!config) return 'invalida';
  return crmTemLimite(config) ? [{ id: config.painel!.id, nome: config.painel!.nome }] : null;
});

export const regraConsultarPainel: RegraAcao = {
  acao: 'consultar_painel_crm',
  ...DEFINICOES_ACAO.consultar_painel_crm,
  planejar: (pedido, snapshot) => {
    if (!liberaConsultasCrm(snapshot)) return recusa(RECUSAS.habilidadeAusente);
    const novo = porHabilidade(snapshot);
    const config = novo ? null : lerConfigRegistrarCrm(snapshot.configAcoes[HABILIDADE_CRM]);
    if (!novo && !config) return recusa(RECUSAS.configuracaoInvalida);
    const limites = novo ? limitesConsultaCrmPorHabilidade(snapshot) : null;
    if (limites === 'invalida') return recusa(RECUSAS.configuracaoInvalida);
    const busca = lerBusca(pedido.parametros.busca);
    if (!busca.ok) return corrigir(busca.detalhe);
    const painel = lerId(pedido.parametros.painel_id, 'do painel', 'listar_paineis_crm');
    if (!painel.ok) return corrigir(painel.detalhe);

    let painelLimite: ItemBruto | null;
    let limiteEtapas: readonly ItemBruto[] | null;
    let limiteMotivos: readonly ItemBruto[] | null;
    if (limites) {
      ({ painel: painelLimite, etapas: limiteEtapas, motivos: limiteMotivos } = limites);
    } else {
      const c = config!;
      const limite = crmTemLimite(c);
      const etapas = c.etapas ?? [];
      const motivos = c.resultado?.motivos ?? [];
      painelLimite = limite ? { id: c.painel!.id, nome: c.painel!.nome } : null;
      limiteEtapas = limite && etapas.length > 0 ? doLimiteConfig(etapas) : null;
      // Perder não liberado = nenhum motivo é usável; liberado sem lista = qualquer motivo do painel.
      limiteMotivos = !limite ? null : c.resultado?.permitirPerdido !== true ? [] : motivos.length > 0 ? doLimiteConfig(motivos) : null;
    }
    if (painelLimite && painelLimite.id !== painel.id) return corrigir('Este agente só pode consultar o painel permitido. Consulte listar_paineis_crm e use o painel da lista.');
    const plano: PlanoConsultarPainel = { acao: 'consultar_painel_crm', painelId: painel.id, busca: busca.busca, painelLimite, limiteEtapas, limiteMotivos };
    return { ok: true, plano };
  },
  simular: () => simulado(SIMULA_CONSULTA, 'Painel do CRM consultado.'),
  textoSucesso: () => 'Painel do CRM consultado.',
};

/** Factory das regras: uma por habilidade. */
const REGRAS: ReadonlyMap<AcaoGateway, RegraAcao> = new Map<AcaoGateway, RegraAcao>(
  [
    regraConsultarContato,
    regraListarEquipes,
    regraListarAtendentes,
    regraListarEtiquetas,
    regraListarPaineis,
    regraConsultarPainel,
    regraConcluirAtendimento,
    regraTransferirAtendimento,
    regraAtualizarContato,
    regraCriarCard,
    regraAlterarCard,
    regraAnotarCard,
    regraResultadoCard,
  ].map((r) => [r.acao, r]),
);

export function obterRegra(acao: AcaoGateway): RegraAcao {
  const regra = REGRAS.get(acao);
  if (!regra) throw new Error(`Ação sem regra: ${String(acao)}`);
  return regra;
}
