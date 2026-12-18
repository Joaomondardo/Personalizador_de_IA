import { Injectable } from '@nestjs/common';
import type { HandlerJob } from './api/fila.api';

@Injectable()
export class RegistroHandlers {
  private readonly handlers = new Map<string, HandlerJob>();

  registrar(tipo: string, handler: HandlerJob): void {
    if (this.handlers.has(tipo)) throw new Error(`Já existe handler para o tipo de job "${tipo}".`);
    this.handlers.set(tipo, handler);
  }

  obter(tipo: string): HandlerJob | undefined {
    return this.handlers.get(tipo);
  }

  tipos(): string[] {
    return [...this.handlers.keys()];
  }
}
