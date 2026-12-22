import { Module } from '@nestjs/common';
import { CompartilhadoModule } from './compartilhado/compartilhado.module';
import { AcessoModule } from './modulos/acesso/acesso.module';
import { AcoesModule } from './modulos/acoes/acoes.module';
import { AgentesModule } from './modulos/agentes/agentes.module';
import { AtendimentoModule } from './modulos/atendimento/atendimento.module';
import { AuditoriaModule } from './modulos/auditoria/auditoria.module';
import { CanaisModule } from './modulos/canais/canais.module';
import { ConhecimentoModule } from './modulos/conhecimento/conhecimento.module';
import { EmpresasModule } from './modulos/empresas/empresas.module';
import { ExecucaoModule } from './modulos/execucao/execucao.module';
import { FilaModule } from './modulos/fila/fila.module';
import { GuiasModule } from './modulos/guias/guias.module';
import { HabilidadesModule } from './modulos/habilidades/habilidades.module';
import { NumerosAtendimentoModule } from './modulos/numeros-atendimento/numeros-atendimento.module';
import { PerfisModule } from './modulos/perfis/perfis.module';
import { ProdutosNaBaseModule } from './modulos/produtos-na-base/produtos-na-base.module';
import { ProvedoresModule } from './modulos/provedores/provedores.module';
import { RegistroModule } from './modulos/registro/registro.module';
import { RetencaoModule } from './modulos/retencao/retencao.module';
import { TempoRealModule } from './modulos/tempo-real/tempo-real.module';
import { TesteModule } from './modulos/teste/teste.module';

// Todos os módulos de negócio são @Global e exportam só o token da própria Api: nenhum módulo
// importa outro módulo (a dependência é sempre pela Api, docs/architecture.md, seção 4).
@Module({
  imports: [
    CompartilhadoModule,
    FilaModule,
    AuditoriaModule,
    TempoRealModule,
    EmpresasModule,
    AcessoModule,
    HabilidadesModule,
    ProvedoresModule,
    PerfisModule,
    ConhecimentoModule,
    CanaisModule,
    AgentesModule,
    ProdutosNaBaseModule,
    ExecucaoModule,
    AcoesModule,
    TesteModule,
    AtendimentoModule,
    NumerosAtendimentoModule,
    RetencaoModule,
    GuiasModule,
    RegistroModule,
  ],
})
export class AppModule {}
