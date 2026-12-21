import { Global, Inject, Logger, Module, type OnModuleInit } from '@nestjs/common';
import { ContextoAcesso } from '../../compartilhado/domain/contexto-acesso';
import { RegistroValidadorSessao } from '../../compartilhado/http/sessao.service';
import { AMBIENTE, type Ambiente } from '../../compartilhado/infrastructure/ambiente';
import { ConcederMasterUseCase } from './application/use-cases/conceder-master.use-case';
import { ConcederEquipeUseCase } from './application/use-cases/conceder-equipe.use-case';
import { ConsultarHistoricoAdministradoresUseCase } from './application/use-cases/consultar-historico-administradores.use-case';
import { ListarAdministradoresUppUseCase } from './application/use-cases/listar-administradores-upp.use-case';
import { RevogarMasterUseCase } from './application/use-cases/revogar-master.use-case';
import { RevogarEquipeUseCase } from './application/use-cases/revogar-equipe.use-case';
import { ADMINISTRADORES_UPP_REPOSITORIO, type AdministradoresUppRepositorio } from './domain/repositories/administradores-upp-repositorio';
import { AdministradoresUppPrismaRepository } from './infrastructure/repositories/administradores-upp.prisma-repository';
import { AdministradoresUppController } from './presentation/controllers/administradores-upp.controller';
import { EntrarUseCase } from './application/use-cases/entrar.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { ObterSessaoUseCase } from './application/use-cases/obter-sessao.use-case';
import { RevogarSessoesUseCase } from './application/use-cases/revogar-sessoes.use-case';
import { ValidarSessaoService } from './application/use-cases/validar-sessao.service';
import { ENTRADA_REPOSITORIO } from './domain/repositories/entrada-repositorio';
import { SessaoEventosListener } from './infrastructure/adapters/sessao-eventos.listener';
import { EntradaPrismaRepository } from './infrastructure/repositories/entrada.prisma-repository';
import { AuthController } from './presentation/controllers/auth.controller';
import { SessoesController } from './presentation/controllers/sessoes.controller';

// Sem login próprio: a entrada é por link assinado do Uppchannel e a sessão é da conta (tenant).
@Global()
@Module({
  controllers: [AuthController, SessoesController, AdministradoresUppController],
  providers: [
    EntrarUseCase,
    LogoutUseCase,
    ObterSessaoUseCase,
    RevogarSessoesUseCase,
    ValidarSessaoService,
    SessaoEventosListener,
    EntradaPrismaRepository,
    ConcederMasterUseCase,
    RevogarMasterUseCase,
    ConcederEquipeUseCase,
    RevogarEquipeUseCase,
    ListarAdministradoresUppUseCase,
    ConsultarHistoricoAdministradoresUseCase,
    AdministradoresUppPrismaRepository,
    { provide: ADMINISTRADORES_UPP_REPOSITORIO, useExisting: AdministradoresUppPrismaRepository },
    { provide: ENTRADA_REPOSITORIO, useExisting: EntradaPrismaRepository },
  ],
})
export class AcessoModule implements OnModuleInit {
  private readonly log = new Logger(AcessoModule.name);

  constructor(
    private readonly registro: RegistroValidadorSessao,
    private readonly sessoes: ValidarSessaoService,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    @Inject(ADMINISTRADORES_UPP_REPOSITORIO) private readonly livro: AdministradoresUppRepositorio,
  ) {}

  /** O kernel não conhece módulo de negócio: o acesso registra aqui a checagem por requisição. */
  async onModuleInit(): Promise<void> {
    // R-B4 (falha fechada): em produção, o sinal de pessoas fictícias do banco precisa ser falso. Não conseguir ler também impede a subida.
    if (this.ambiente.NODE_ENV === 'production') {
      let ficticias = true;
      try {
        ficticias = await this.livro.sinalDePessoasFicticias(ContextoAcesso.sistema('subida'));
      } catch {
        this.log.error('Não foi possível conferir o sinal de pessoas fictícias do banco.');
      }
      if (ficticias) {
        throw new Error('Subida recusada: o banco aceita pessoas fictícias (ou o sinal não pôde ser conferido) em produção. Recrie o sinal como falso (preparar-banco ou restaurar).');
      }
    }
    this.registro.registrar((dados) => this.sessoes.resolver(dados));
  }
}
