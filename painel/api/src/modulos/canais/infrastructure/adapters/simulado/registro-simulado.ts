import { Injectable } from '@nestjs/common';
import type { RegistroSimulado } from '../../../domain/canal';

const LIMITE_REGISTROS = 1000;

/** Memória do canal simulado: guarda o que "enviou" para testes e para a demonstração. Zera ao reiniciar. */
@Injectable()
export class RegistroCanalSimulado {
  private readonly itens: RegistroSimulado[] = [];

  registrar(r: Omit<RegistroSimulado, 'em'>, agora: Date = new Date()): void {
    this.itens.push({ ...r, em: agora });
    if (this.itens.length > LIMITE_REGISTROS) this.itens.splice(0, this.itens.length - LIMITE_REGISTROS);
  }

  /** Só os registros da empresa pedida: a memória é compartilhada, o isolamento é na leitura. */
  listar(tenantId: string): RegistroSimulado[] {
    return this.itens.filter((i) => i.tenantId === tenantId).map((i) => ({ ...i }));
  }

  limpar(): void {
    this.itens.length = 0;
  }
}
