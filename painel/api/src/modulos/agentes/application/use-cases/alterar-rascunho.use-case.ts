import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroValidacao, type ProblemaCampo } from '../../../../compartilhado/domain/erros';
import { diasComFaixasJuntadas } from '../../../../compartilhado/domain/horario';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import { configDaFaixa, ehFaixa, modelosDaTabela } from '../../../provedores/application/api/provedores.api';
import { PerfisApi, type ViolacaoPatch } from '../../../perfis/application/api/perfis.api';
import { clonarJson, normalizarConfig } from '../../domain/config-padrao';
import { ligadasSemCriarCard } from '../../domain/habilidades-de-card';
import { ligarHabilidadesDoObjetivo } from '../../domain/habilidades-do-objetivo';
import { hashRascunho, jsonCanonico } from '../../domain/hash';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';

export interface ResultadoRascunho {
  /** Revisão atual do rascunho depois desta chamada: enviar como `revisaoBase` na próxima. */
  revisao: number;
  atualizadoEm: Date;
  alterado: boolean;
  /** Config já projetada para o papel. */
  config: Record<string, unknown>;
  /** Dias (0 = domingo) cujas faixas do horário da equipe se encontravam e foram juntadas por este pedido; vazio quando não houve junção. */
  diasComFaixasJuntadas: number[];
}

const MENSAGEM_VIOLACAO: Record<string, string> = {
  OCULTO: 'Este campo não está disponível para a sua empresa.',
  SOMENTE_LEITURA: 'Este campo é definido pela Upp e não pode ser alterado.',
  LIMITE_EXCEDIDO: 'O texto passa do limite de caracteres.',
  CAMPO_DESCONHECIDO: 'Campo não reconhecido.',
  TIPO_INVALIDO: 'Valor inválido para este campo.',
  OPCAO_INVALIDA: 'Escolha uma das opções da lista.',
  OPCOES_DEMAIS: 'Marque menos opções.',
  // Texto aprovado pelo João em 21/12.
  LINK_INVALIDO: 'Informe um link completo, começando com http:// ou https://.',
};

export function textoDaViolacao(v: ViolacaoPatch): string {
  const base = MENSAGEM_VIOLACAO[v.motivo] ?? 'Valor inválido.';
  if (v.motivo === 'OPCOES_DEMAIS' && v.limite) return v.limite === 1 ? 'Marque só 1 opção.' : `Marque no máximo ${v.limite} opções.`;
  // Horário da equipe: o limite de faixas é em faixas, não em caracteres (texto aprovado pelo João em 21/12).
  if (v.motivo === 'LIMITE_EXCEDIDO' && v.campo === 'horarios.faixas') return `Use no máximo ${v.limite} faixas de horário.`;
  return v.motivo === 'LIMITE_EXCEDIDO' && v.limite ? `Use no máximo ${v.limite} caracteres.` : base;
}

/**
 * Campo bloqueado (só leitura) é 403 com a lista; valor inválido ou acima do limite é 400 por campo.
 * Para o CLIENTE, campo OCULTO é indistinguível de campo desconhecido (mesmo código, mesma mensagem, sem dizer que
 * existe): a recusa não pode servir para mapear o que o perfil esconde (SEC-08).
 */
export function recusarViolacoes(violacoes: ViolacaoPatch[], ehUpp = true): never {
  const vistas = ehUpp ? violacoes : violacoes.map((v): ViolacaoPatch => (v.motivo === 'OCULTO' ? { campo: v.campo, motivo: 'CAMPO_DESCONHECIDO' } : v));
  if (vistas.some((v) => v.motivo === 'OCULTO' || v.motivo === 'SOMENTE_LEITURA')) {
    throw new ErroAplicacao('CAMPO_BLOQUEADO', 'Você não pode alterar um ou mais campos enviados.', 403, {
      violacoes: vistas.map((v) => ({ campo: v.campo, motivo: v.motivo, ...(v.habilidade ? { habilidade: v.habilidade } : {}), mensagem: textoDaViolacao(v) })),
    });
  }
  const campos: ProblemaCampo[] = vistas.map((v) => ({ campo: v.campo, mensagem: textoDaViolacao(v) }));
  throw new ErroValidacao('Confira os campos destacados.', campos);
}

/** `PATCH /agents/:id/draft`: valida pela PoliticaCampos do perfil, grava o rascunho e cria uma revisão imutável. */
@Injectable()
export class AlterarRascunhoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, entrada: { patch: Record<string, unknown>; revisaoBase?: number }): Promise<ResultadoRascunho> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;
    const { 'ia.faixa': faixaEscolhida, ...patchSemFaixa } = entrada.patch;
    const campos = Object.keys(entrada.patch);
    if (!campos.length) throw new ErroValidacao('Envie ao menos um campo para alterar.', [{ campo: 'patch', mensagem: 'Nenhum campo enviado.' }]);
    if (campos.includes('conhecimento.bases')) {
      throw new ErroValidacao('Os vínculos de base têm rota própria.', [{ campo: 'conhecimento.bases', mensagem: 'Use PUT /agents/:id/knowledge.' }]);
    }

    return this.transacao.executar(ctx, async (t) => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      this.servico.exigirNaoArquivado(agente);
      const perfil = await this.servico.exigirPerfil(ctx, agente, t);
      const atual = agente.rascunho as unknown as Record<string, unknown>;
      // Faixa do Modelo de IA (Frente F): `ia.faixa` não é um campo do rascunho, é um atalho. Vira provedor + modelo (que o perfil precisa liberar
      // para edição, como na escolha por modelo) e o raciocínio da tabela do provedor; o raciocínio da faixa vale mesmo se o perfil o esconde.
      const alvoFaixa = faixaEscolhida === undefined ? null : await this.resolverFaixa(ctx, faixaEscolhida, patchSemFaixa['ia.provedorId'], atual);
      const patch: Record<string, unknown> = alvoFaixa ? { ...patchSemFaixa, 'ia.provedorId': alvoFaixa.provedorId, 'ia.modelo': alvoFaixa.modelo } : patchSemFaixa;

      const validacao = this.perfis.validarPatch(perfil, ctx.papel, patch, atual);
      if (!validacao.ok) {
        // Tentativa de campo bloqueado fica registrada (sem o valor enviado). Fora da transação: ela vai ser desfeita pelo erro.
        if (validacao.violacoes.some((v) => v.motivo === 'OCULTO' || v.motivo === 'SOMENTE_LEITURA')) {
          await this.auditoria.registrar(ctx, {
            tipo: 'agente.alteracao_negada',
            entidade: 'agent',
            entidadeId: agente.id,
            resumo: 'Tentativa de alterar campo bloqueado no rascunho do agente',
            mudancas: { campos: validacao.violacoes.map((v) => v.campo) },
          });
        }
        recusarViolacoes(validacao.violacoes, ctx.ehUpp);
      }

      // "Quem é o agente" (DEV-364): só vale um objetivo da lista do agente do catálogo (ou nenhum).
      const idObjetivo = patch['objetivo.id'];
      if (typeof idObjetivo === 'string' && !perfil.objetivos.some((o) => o.id === idObjetivo)) {
        throw new ErroValidacao('Escolha um objetivo da lista deste agente.', [{ campo: 'objetivo.id', mensagem: 'Objetivo desconhecido.' }], 'OBJETIVO_INVALIDO');
      }

      const juntadas = diasComFaixasJuntadas(patch['horarios.faixas']);
      const revisaoAtual = await repo.contarRevisoesRascunho(ctx, agente.id, t);
      if (entrada.revisaoBase !== undefined && entrada.revisaoBase !== revisaoAtual) {
        throw new ErroAplicacao('RASCUNHO_DESATUALIZADO', 'Este agente foi alterado por outra pessoa. Atualize a tela para ver a versão mais recente.', 409, { revisaoAtual });
      }

      const nova = normalizarConfig(this.perfis.aplicarPatch(perfil, ctx.papel, atual, patch));
      // Esteira, seção 3.1 (QA de 21/12, achado 3): escolher um objetivo que pede uma ação (SDR, "Qualificar e registrar no CRM") já liga a
      // ação. Só na troca de objetivo, e só se o mesmo pedido não mexe nas ações. Voltar para outro objetivo não desliga nada.
      if (typeof idObjetivo === 'string' && idObjetivo !== normalizarConfig(agente.rascunho).objetivo.id && patch['habilidades.ativas'] === undefined) {
        const funcionais = new Set((await this.habilidades.listar(ctx, { apenasFuncionais: true })).map((h) => h.chave));
        nova.habilidades.ativas = ligarHabilidadesDoObjetivo(idObjetivo, nova.habilidades.ativas, perfil.habilidades, funcionais);
      }
      if (patch['habilidades.ativas'] !== undefined && ligadasSemCriarCard(normalizarConfig(agente.rascunho).habilidades.ativas, nova.habilidades.ativas).length > 0) {
        // Aprovado pelo João em 22/12 (textos-para-aprovar.md, seção 33).
        const mensagem = 'Ligue antes "Criar card no CRM": esta habilidade só funciona no card que o próprio agente criou.';
        throw new ErroValidacao(mensagem, [{ campo: 'habilidades.ativas', mensagem }], 'CRIAR_CARD_DESLIGADA');
      }
      // "Mensagem quando há um problema" em branco (QA de 21/12, achado 9): sem texto, o contato fica sem resposta nenhuma quando o agente
      // falha (`decisao-pos-execucao.ts` não envia mensagem vazia). Em branco, volta o texto padrão do perfil; se o perfil também não tem,
      // fica vazio e a validação avisa.
      if (patch['problemas.mensagem'] !== undefined && !nova.problemas.mensagem.trim()) {
        nova.problemas.mensagem = normalizarConfig(clonarJson(perfil.padroes)).problemas.mensagem.trim();
      }
      // Escolha simples do modelo: a conta cliente só troca para um modelo que a Upp marcou para oferecer (ou o que o agente já usa e o
      // recomendado do perfil). A tela já mostra só esses; aqui a API recusa o resto, mesmo que alguém chame direto.
      if (!ctx.ehUpp && (patch['ia.modelo'] !== undefined || patch['ia.provedorId'] !== undefined)) await this.exigirModeloOferecido(ctx, nova.ia, normalizarConfig(agente.rascunho).ia, perfil.padroes);
      if (alvoFaixa) nova.ia.esforco = alvoFaixa.esforco as typeof nova.ia.esforco;
      // Modelo que aceita esforço de raciocínio não recebe temperatura: a API grava nulo (também ao trocar de modelo).
      const modelo = await this.modeloEscolhido(ctx, nova.ia.provedorId, nova.ia.modelo);
      if (nova.ia.temperatura !== null && modelo?.raciocinio) nova.ia.temperatura = null;
      // Modelo conhecido que NÃO aceita esforço: o esforço antigo some, mesmo que o perfil não deixe o cliente editá-lo
      // (senão ele ficaria gravado, o manifesto anularia a temperatura em silêncio e a validação acusaria incompatibilidade).
      if (nova.ia.esforco !== null && modelo && !modelo.raciocinio) nova.ia.esforco = null;
      const projetar = (c: unknown) => this.perfis.projetarConfig(perfil, ctx.papel, c as Record<string, unknown>);
      // Rascunho antigo sem folha nova (ex.: o id do objetivo) equivale ao valor neutro: não conta como alteração.
      if (jsonCanonico(nova) === jsonCanonico(normalizarConfig(agente.rascunho))) {
        return { revisao: revisaoAtual, atualizadoEm: agente.rascunhoAtualizadoEm, alterado: false, config: projetar(normalizarConfig(agente.rascunho)), diasComFaixasJuntadas: juntadas };
      }

      const vinculos = await repo.obterVinculos(ctx, agente.id, t);
      const nome = nova.identidade.nome.trim();
      await repo.atualizarRascunho(ctx, agente.id, { rascunho: nova, rascunhoHash: hashRascunho(nova, vinculos, perfil.objetivos), ...(nome && nome !== agente.nome ? { nome } : {}) }, t);
      const revisao = await this.servico.registrarRevisao(ctx, agente.id, nova, vinculos, 'EDICAO', t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'agente.rascunho_alterado', entidade: 'agent', entidadeId: agente.id, resumo: `Rascunho do agente alterado: ${campos.length} campo(s)`, mudancas: { campos, revisao } },
        t,
      );
      return { revisao, atualizadoEm: new Date(), alterado: true, config: projetar(nova), diasComFaixasJuntadas: juntadas };
    });
  }

  private async exigirModeloOferecido(
    ctx: ContextoAcesso,
    escolha: { provedorId: string | null; modelo: string },
    atual: { provedorId: string | null; modelo: string },
    padroes: Record<string, unknown>,
  ) {
    if (escolha.provedorId === atual.provedorId && escolha.modelo === atual.modelo) return;
    const ia = typeof padroes.ia === 'object' && padroes.ia !== null ? (padroes.ia as Record<string, unknown>) : {};
    if (escolha.provedorId === ia.provedorId && escolha.modelo === ia.modelo) return;
    const provedores = await this.provedores.listarDisponiveis(ctx);
    const modelo = provedores.find((p) => p.id === escolha.provedorId)?.modelos.find((m) => m.id === escolha.modelo);
    if (modelo?.oferecer === true) return;
    // Os modelos que a tabela de faixas do provedor usa também valem: é a escolha da conta cliente por faixa.
    if (modelosDaTabela(provedores.find((p) => p.id === escolha.provedorId)?.faixas).includes(escolha.modelo)) return;
    throw new ErroValidacao('Escolha um dos modelos oferecidos.', [{ campo: 'ia.modelo', mensagem: 'Este modelo não está entre os oferecidos para o seu agente.' }], 'MODELO_NAO_OFERECIDO');
  }

  private async resolverFaixa(ctx: ContextoAcesso, faixa: unknown, provedorPatch: unknown, atual: Record<string, unknown>) {
    const ia = typeof atual.ia === 'object' && atual.ia !== null ? (atual.ia as Record<string, unknown>) : {};
    const provedorId = typeof provedorPatch === 'string' ? provedorPatch : typeof ia.provedorId === 'string' ? ia.provedorId : null;
    const invalida = (mensagem: string, codigo: string) => new ErroValidacao(mensagem, [{ campo: 'ia.faixa', mensagem }], codigo);
    if (!ehFaixa(faixa)) throw invalida('Escolha Econômica, Equilibrada ou Avançada.', 'FAIXA_INVALIDA');
    const provedor = provedorId ? (await this.provedores.listarDisponiveis(ctx)).find((p) => p.id === provedorId) : undefined;
    const config = configDaFaixa(provedor?.faixas, faixa);
    if (!provedorId || !config) throw invalida('Este provedor ainda não tem faixas. Fale com a Upp.', 'FAIXA_INDISPONIVEL');
    return { provedorId, modelo: config.modelo, esforco: config.esforco };
  }

  /** Modelo do catálogo disponível para a empresa, ou `undefined` se não houver escolha ou ela não existir mais. */
  private async modeloEscolhido(ctx: ContextoAcesso, provedorId: string | null, modelo: string) {
    if (!provedorId || !modelo) return undefined;
    const provedores = await this.provedores.listarDisponiveis(ctx);
    return provedores.find((p) => p.id === provedorId)?.modelos.find((m) => m.id === modelo);
  }
}
