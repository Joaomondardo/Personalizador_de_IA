import { Global, Module } from '@nestjs/common';
import { GuiaUppController } from './presentation/controllers/guia-upp.controller';

// Guia da equipe Upp. @Global como os demais, mas sem Api pública: nenhum módulo chama este, ele só atende a rota da tela.
@Global()
@Module({ controllers: [GuiaUppController] })
export class GuiasModule {}
