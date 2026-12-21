import { Global, Module } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../compartilhado/infrastructure/ambiente';
import { ConhecimentoApiService } from './application/api/conhecimento-api.service';
import { ConhecimentoApi } from './application/api/conhecimento.api';
import { BaseDeProdutosApiService } from './application/api/base-de-produtos-api.service';
import { BaseDeProdutosApi } from './application/api/base-de-produtos.api';
import { ARMAZENAMENTO_UPLOAD } from './application/ports/armazenamento-upload.port';
import { BUSCADOR_LINK } from './application/ports/buscador-link.port';
import { CONHECIMENTO_REPOSITORIO } from './application/ports/conhecimento-repositorio.port';
import { EMBEDDING_FACTORY } from './application/ports/embedding.port';
import { LEITOR_IMAGEM } from './application/ports/leitor-imagem.port';
import { EXTRATOR_OFFICE } from './application/ports/extrator-office.port';
import { EXTRATOR_PDF } from './application/ports/extrator-pdf.port';
import { LeituraVisaoService } from './application/leitura-visao.service';
import { RevisaoService } from './application/revisao.service';
import { AdicionarDocumentoUseCase } from './application/use-cases/adicionar-documento.use-case';
import { AdicionarFaqUseCase } from './application/use-cases/adicionar-faq.use-case';
import { AdicionarLinkUseCase } from './application/use-cases/adicionar-link.use-case';
import { AlterarArquivamentoBaseUseCase } from './application/use-cases/alterar-arquivamento-base.use-case';
import { ArquivarItemUseCase } from './application/use-cases/arquivar-item.use-case';
import { AtualizarBaseUseCase } from './application/use-cases/atualizar-base.use-case';
import { ConsultarEstadoParaTesteUseCase } from './application/use-cases/consultar-estado-para-teste.use-case';
import { ConsultarVinculosUseCase } from './application/use-cases/consultar-vinculos.use-case';
import { CopiarProdutosParaBaseUseCase } from './application/use-cases/copiar-produtos-para-base.use-case';
import { CriarBaseUseCase } from './application/use-cases/criar-base.use-case';
import { EditarItemUseCase } from './application/use-cases/editar-item.use-case';
import { EditarTextoCopiadoUseCase } from './application/use-cases/editar-texto-copiado.use-case';
import { EnfileirarProcessamento } from './application/use-cases/enfileirar-processamento';
import { ListarBasesUseCase } from './application/use-cases/listar-bases.use-case';
import { LimparJobFalhadoUseCase } from './application/use-cases/limpar-job-falhado.use-case';
import { ListarRevisoesUseCase } from './application/use-cases/listar-revisoes.use-case';
import { ConsultarUsoVisaoUseCase } from './application/use-cases/consultar-uso-visao.use-case';
import { ObterBaseUseCase } from './application/use-cases/obter-base.use-case';
import { ProcessarItemUseCase } from './application/use-cases/processar-item.use-case';
import { ReprocessarItemUseCase } from './application/use-cases/reprocessar-item.use-case';
import { TravaProdutosNaBase } from './application/trava-produtos-na-base';
import { ArmazenamentoUploadFs } from './infrastructure/adapters/armazenamento-upload.fs';
import { BuscadorLinkSeguro, resolvedorDns, transporteHttp } from './infrastructure/adapters/buscador-link.seguro';
import { LeitorImagemOpenAi } from './infrastructure/adapters/leitor-imagem.openai';
import { ExtratorOfficeFflate } from './infrastructure/adapters/extrator-office.fflate';
import { ExtratorPdfUnpdf } from './infrastructure/adapters/extrator-pdf.unpdf';
import { EmbeddingFactoryImpl } from './infrastructure/embeddings/embedding.factory';
import { JobFalhouListener } from './infrastructure/adapters/job-falhou.listener';
import { RegistroJobsConhecimento } from './infrastructure/jobs/processar-item.job';
import { ConhecimentoPrismaRepository } from './infrastructure/repositories/conhecimento.prisma-repository';
import { ConhecimentoController } from './presentation/controllers/conhecimento.controller';
import { ConhecimentoUppController } from './presentation/controllers/conhecimento-upp.controller';
import { UploadDocumentoInterceptor } from './presentation/interceptors/upload-documento.interceptor';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [ConhecimentoController, ConhecimentoUppController],
  providers: [
    // use cases
    ListarBasesUseCase,
    ObterBaseUseCase,
    ConsultarUsoVisaoUseCase,
    CriarBaseUseCase,
    AtualizarBaseUseCase,
    AlterarArquivamentoBaseUseCase,
    AdicionarDocumentoUseCase,
    AdicionarLinkUseCase,
    AdicionarFaqUseCase,
    EditarItemUseCase,
    EditarTextoCopiadoUseCase,
    ArquivarItemUseCase,
    ReprocessarItemUseCase,
    ListarRevisoesUseCase,
    ProcessarItemUseCase,
    LimparJobFalhadoUseCase,
    ConsultarVinculosUseCase,
    ConsultarEstadoParaTesteUseCase,
    CopiarProdutosParaBaseUseCase,
    TravaProdutosNaBase,
    LeituraVisaoService,
    RevisaoService,
    EnfileirarProcessamento,
    // infraestrutura
    ConhecimentoPrismaRepository,
    { provide: CONHECIMENTO_REPOSITORIO, useExisting: ConhecimentoPrismaRepository },
    ArmazenamentoUploadFs,
    { provide: ARMAZENAMENTO_UPLOAD, useExisting: ArmazenamentoUploadFs },
    ExtratorPdfUnpdf,
    { provide: EXTRATOR_PDF, useExisting: ExtratorPdfUnpdf },
    LeitorImagemOpenAi,
    { provide: LEITOR_IMAGEM, useExisting: LeitorImagemOpenAi },
    ExtratorOfficeFflate,
    { provide: EXTRATOR_OFFICE, useExisting: ExtratorOfficeFflate },
    {
      provide: BUSCADOR_LINK,
      inject: [AMBIENTE],
      useFactory: (ambiente: Ambiente) => new BuscadorLinkSeguro(ambiente, resolvedorDns, transporteHttp),
    },
    EmbeddingFactoryImpl,
    { provide: EMBEDDING_FACTORY, useExisting: EmbeddingFactoryImpl },
    UploadDocumentoInterceptor,
    RegistroJobsConhecimento,
    JobFalhouListener,
    // Api pública
    ConhecimentoApiService,
    { provide: ConhecimentoApi, useExisting: ConhecimentoApiService },
    BaseDeProdutosApiService,
    { provide: BaseDeProdutosApi, useExisting: BaseDeProdutosApiService },
  ],
  exports: [ConhecimentoApi, BaseDeProdutosApi],
})
export class ConhecimentoModule {}
