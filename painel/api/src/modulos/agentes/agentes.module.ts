import { Global, Inject, Module, type OnModuleInit } from '@nestjs/common';
import { ProvedoresApi } from '../provedores/application/api/provedores.api';
import { AgentesApiService } from './application/api/agentes-api.service';
import { AgentesApi } from './application/api/agentes.api';
import { HabilidadesEmUsoApi } from './application/api/habilidades-em-uso.api';
import { AGENTES_REPOSITORIO, CONFIGURACAO_MOTOR } from './application/ports/agentes-repositorio.port';
import { CHECAGENS_CONFLITO_REPOSITORIO } from './application/ports/checagens-conflito-repositorio.port';
import { CODIFICADOR_TOKENS, type CodificadorTokens } from './application/ports/codificador-tokens.port';
import { AvaliadorAgente } from './application/services/avaliador-agente';
import { ChecagemConflitoService } from './application/services/checagem-conflito.service';
import { ConferidorDestinos } from './application/services/conferidor-destinos';
import { EstimadorConsumo } from './application/services/estimador-consumo';
import { ConsultaUsoProvedorAgentes } from './application/services/consulta-uso-provedor';
import { ControleAcesso } from './application/services/controle-acesso';
import { ServicoAgente } from './application/services/servico-agente';
import { AlterarArquivamentoUseCase } from './application/use-cases/alterar-arquivamento.use-case';
import { AlterarConhecimentoUseCase } from './application/use-cases/alterar-conhecimento.use-case';
import { AlterarRascunhoUseCase } from './application/use-cases/alterar-rascunho.use-case';
import { CompilarRascunhoUseCase } from './application/use-cases/compilar-rascunho.use-case';
import { UsoDaBaseApi } from './application/api/uso-da-base.api';
import { UsoDaBaseApiService } from './application/api/uso-da-base-api.service';
import { ConsultarUsoDaBaseUseCase } from './application/use-cases/consultar-uso-da-base.use-case';
import { ConsultarVersoesUseCase } from './application/use-cases/consultar-versoes.use-case';
import { ConsultasInternasUseCase } from './application/use-cases/consultas-internas.use-case';
import { ConsultarWebhookAgenteUseCase } from './application/use-cases/consultar-webhook-agente.use-case';
import { CriarAgenteUseCase } from './application/use-cases/criar-agente.use-case';
import { WebhooksAgenteUseCase } from './application/use-cases/webhooks-agente.use-case';
import { EstimarConsumoUseCase } from './application/use-cases/estimar-consumo.use-case';
import { DadosEmpresaPromptUseCase } from './application/use-cases/dados-empresa-prompt.use-case';
import { DuplicarAgenteUseCase } from './application/use-cases/duplicar-agente.use-case';
import { ListarAgentesUseCase } from './application/use-cases/listar-agentes.use-case';
import { ObterAgenteUseCase } from './application/use-cases/obter-agente.use-case';
import { ObterAcessoUseCase } from './application/use-cases/obter-acesso.use-case';
import { ObterValidacaoUseCase } from './application/use-cases/obter-validacao.use-case';
import { ProcessarBaseRevisadaUseCase } from './application/use-cases/processar-base-revisada.use-case';
import { PublicarAgenteUseCase } from './application/use-cases/publicar-agente.use-case';
import { RegistrarTesteValidoUseCase } from './application/use-cases/registrar-teste-valido.use-case';
import { RevisaoFinalUseCase } from './application/use-cases/revisao-final.use-case';
import { RestaurarVersaoUseCase } from './application/use-cases/restaurar-versao.use-case';
import { CodificadorTokensGpt } from './infrastructure/adapters/codificador-tokens';
import { BaseRevisadaListener } from './infrastructure/adapters/base-revisada.listener';
import { verificadorConflitosProvider } from './infrastructure/adapters/verificador-conflitos.factory';
import { AgentesPrismaRepository } from './infrastructure/repositories/agentes.prisma-repository';
import { ChecagensConflitoPrismaRepository } from './infrastructure/repositories/checagens-conflito.prisma-repository';
import { HabilidadesEmUsoPrismaRepository } from './infrastructure/repositories/habilidades-em-uso.prisma-repository';
import { AgentesController } from './presentation/controllers/agentes.controller';
import { UsoDaBaseController } from './presentation/controllers/uso-da-base.controller';
import { AgentesUppController } from './presentation/controllers/agentes-upp.controller';
import { WebhooksAgenteController } from './presentation/controllers/webhooks-agente.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [AgentesController, WebhooksAgenteController, AgentesUppController, UsoDaBaseController],
  providers: [
    // infraestrutura
    AgentesPrismaRepository,
    { provide: AGENTES_REPOSITORIO, useExisting: AgentesPrismaRepository },
    { provide: CONFIGURACAO_MOTOR, useExisting: AgentesPrismaRepository },
    ChecagensConflitoPrismaRepository,
    { provide: CHECAGENS_CONFLITO_REPOSITORIO, useExisting: ChecagensConflitoPrismaRepository },
    // Em demonstração o verificador não toca em rede nem em chave; fora dela chama a OpenAI com a chave da Upp (DEV-364).
    verificadorConflitosProvider,
    BaseRevisadaListener,
    CodificadorTokensGpt,
    { provide: CODIFICADOR_TOKENS, useExisting: CodificadorTokensGpt },
    // serviços de aplicação
    ServicoAgente,
    AvaliadorAgente,
    ConferidorDestinos,
    ChecagemConflitoService,
    EstimadorConsumo,
    ControleAcesso,
    ConsultaUsoProvedorAgentes,
    // use cases
    ListarAgentesUseCase,
    ObterAcessoUseCase,
    ObterAgenteUseCase,
    CriarAgenteUseCase,
    DuplicarAgenteUseCase,
    AlterarRascunhoUseCase,
    AlterarConhecimentoUseCase,
    AlterarArquivamentoUseCase,
    ObterValidacaoUseCase,
    EstimarConsumoUseCase,
    PublicarAgenteUseCase,
    ConsultarVersoesUseCase,
    ConsultarUsoDaBaseUseCase,
    UsoDaBaseApiService,
    { provide: UsoDaBaseApi, useExisting: UsoDaBaseApiService },
    RevisaoFinalUseCase,
    RestaurarVersaoUseCase,
    WebhooksAgenteUseCase,
    ConsultarWebhookAgenteUseCase,
    CompilarRascunhoUseCase,
    RegistrarTesteValidoUseCase,
    ConsultasInternasUseCase,
    DadosEmpresaPromptUseCase,
    ProcessarBaseRevisadaUseCase,
    // Api pública
    AgentesApiService,
    { provide: AgentesApi, useExisting: AgentesApiService },
    { provide: HabilidadesEmUsoApi, useClass: HabilidadesEmUsoPrismaRepository },
  ],
  exports: [AgentesApi, UsoDaBaseApi, HabilidadesEmUsoApi],
})
export class AgentesModule implements OnModuleInit {
  constructor(
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
    private readonly consultaUso: ConsultaUsoProvedorAgentes,
    @Inject(CODIFICADOR_TOKENS) private readonly codificador: CodificadorTokens,
  ) {}

  /** O módulo `provedores` não enxerga `agents`: aqui registramos a pergunta "provedor em uso". */
  onModuleInit(): void {
    this.provedores.registrarConsultaUso(this.consultaUso);
    // Aquece a tabela de ranks (carga de ~1 s) logo depois da subida, para a primeira estimativa de um cliente não pagar essa espera.
    setImmediate(() => this.codificador.para('o200k_base'));
  }
}
