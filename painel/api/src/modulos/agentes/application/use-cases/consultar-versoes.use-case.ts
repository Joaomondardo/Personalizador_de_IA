import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { PerfisApi, type PerfilAgente } from '../../../perfis/application/api/perfis.api';
import type { ManifestoExecucao } from '../../domain/config-agente';
import type { RevisaoRascunhoRegistro } from '../../domain/registros';
import { type DiferencaCampo, type MudancasDaEtapa, compararConfigs, compararPorEtapa } from '../../domain/services/comparar-configs';
import { descongelarConfig } from '../../domain/services/config-versao';
import { escopoDaEmpresa } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';
import { campoVisivel } from '../services/visibilidade';

export interface ItemVersao {
  id: string;
  numero: number;
  autorNome: string;
  criadoEm: Date;
  nota: string;
  origem: string;
  vigente: boolean;
  /** Publicada mesmo com o aviso de regras em conflito (DEV-364). Marca congelada na versão. */
  publicadaComConflito: boolean;
}

export interface DetalheVersao extends ItemVersao {
  /** Config projetada para o papel. Campo oculto não existe aqui. */
  config: Record<string, unknown>;
  /** Só MASTER e UPP. */
  promptCompilado: string | null;
  execucao: ManifestoExecucao | null;
}

/** Quem publicou uma versão e quando (decisão 8: o histórico mostra quem mudou e quando). */
export interface AutoriaVersao {
  numero: number;
  autorNome: string;
  criadoEm: Date;
}

export interface ComparacaoVersoes {
  a: number;
  b: number;
  versaoA: AutoriaVersao;
  versaoB: AutoriaVersao;
  /** HIS-1, C10 (João, 18/12, itens 45 e 57): por etapa do editor, na ordem da tela, só as etapas que mudaram, com antes e depois. */
  etapas: MudancasDaEtapa[];
  /** Lista plana de antes (a tela de versões ainda a usa). As mesmas mudanças de `etapas`. */
  diferencas: DiferencaCampo[];
}

/** Histórico de versões e de revisões do rascunho (leitura para qualquer papel da empresa). */
@Injectable()
export class ConsultarVersoesUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
  ) {}

  async listar(ctx0: ContextoAcesso, agenteId: string): Promise<ItemVersao[]> {
    const ctx = escopoDaEmpresa(ctx0);
    const agente = await this.servico.exigirAgente(ctx, agenteId, {});
    const versoes = await this.servico.repositorio.listarVersoes(ctx, agenteId);
    return versoes.map((v) => ({ id: v.id, numero: v.numero, autorNome: v.autorNome, criadoEm: v.criadoEm, nota: v.nota, origem: v.origem, vigente: v.id === agente.versaoPublicadaId, publicadaComConflito: v.publicadaComConflito === true }));
  }

  async obter(ctx0: ContextoAcesso, agenteId: string, numero: number): Promise<DetalheVersao> {
    const ctx = escopoDaEmpresa(ctx0);
    const agente = await this.servico.exigirAgente(ctx, agenteId, {});
    const versao = await this.servico.repositorio.obterVersaoPorNumero(ctx, agenteId, numero);
    if (!versao) throw new ErroNaoEncontrado('Não encontramos esta versão do agente.', 'VERSAO_NAO_ENCONTRADA');
    const { perfil } = await this.servico.perfilParaLeitura(ctx, agente);
    return {
      id: versao.id,
      numero: versao.numero,
      autorNome: versao.autorNome,
      criadoEm: versao.criadoEm,
      nota: versao.nota,
      origem: versao.origem,
      vigente: versao.id === agente.versaoPublicadaId,
      publicadaComConflito: descongelarConfig(versao.config).meta?.conflitoConfirmado === true,
      config: this.configDaVersao(ctx, perfil, versao.config),
      promptCompilado: ctx.ehUpp ? versao.promptCompilado : null,
      execucao: ctx.ehUpp ? versao.execucao : null,
    };
  }

  async comparar(ctx0: ContextoAcesso, agenteId: string, a: number, b: number): Promise<ComparacaoVersoes> {
    const [va, vb] = await Promise.all([this.obter(ctx0, agenteId, a), this.obter(ctx0, agenteId, b)]);
    const diferencas = compararConfigs(va.config, vb.config);
    const autoria = (v: DetalheVersao): AutoriaVersao => ({ numero: v.numero, autorNome: v.autorNome, criadoEm: v.criadoEm });
    return { a, b, versaoA: autoria(va), versaoB: autoria(vb), etapas: compararPorEtapa(diferencas), diferencas };
  }

  async revisoesDoRascunho(ctx0: ContextoAcesso, agenteId: string): Promise<RevisaoRascunhoRegistro[]> {
    const ctx = escopoDaEmpresa(ctx0);
    await this.servico.exigirAgente(ctx, agenteId, {});
    return (await this.servico.repositorio.listarRevisoesRascunho(ctx, agenteId)).reverse();
  }

  private configDaVersao(ctx: ContextoAcesso, perfil: PerfilAgente, bruto: unknown): Record<string, unknown> {
    const { config, bases } = descongelarConfig(bruto);
    const projetada = this.perfis.projetarConfig(perfil, ctx.papel, config as unknown as Record<string, unknown>);
    const proj = this.perfis.projetarParaPapel(perfil, ctx.papel);
    if (campoVisivel(proj, ctx.ehUpp, 'conhecimento.bases')) {
      projetada.conhecimento = { bases: bases.map((b) => ({ baseId: b.baseId, baseNome: b.baseNome, revisaoId: b.revisaoId, numero: b.numero })) };
    }
    return projetada;
  }
}
