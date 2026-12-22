import { Global, Module } from '@nestjs/common';
import { ConsultarRegistroUseCase } from './application/use-cases/consultar-registro.use-case';
import { RegistroUppController } from './presentation/controllers/registro-upp.controller';

// Registro da Upp. @Global como os demais, mas sem Api pública: nenhum módulo chama este. Fica à parte para juntar agentes, bases, empresas e
// auditoria sem criar ciclo entre eles.
@Global()
@Module({ controllers: [RegistroUppController], providers: [ConsultarRegistroUseCase] })
export class RegistroModule {}
