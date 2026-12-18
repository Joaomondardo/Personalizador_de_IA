/**
 * Drenagem ordenada no desligamento. O Nest chama `onModuleDestroy` (onde o Prisma desconecta) ANTES de
 * `beforeApplicationShutdown`, então um worker que ainda está gravando perderia o banco. Quem tem
 * trabalho em andamento registra aqui a sua drenagem; o PrismaService a aguarda antes de desconectar.
 * Estado do processo (não do módulo): idempotente, cada drenagem roda uma vez.
 */
const drenagens = new Map<string, Promise<void> | (() => Promise<void>)>();

export function registrarDrenagem(nome: string, drenar: () => Promise<void>): void {
  drenagens.set(nome, drenar);
}

export async function drenarTudo(): Promise<void> {
  const pendentes: Array<Promise<void>> = [];
  for (const [nome, d] of drenagens) {
    const promessa = typeof d === 'function' ? d() : d;
    drenagens.set(nome, promessa);
    pendentes.push(promessa);
  }
  await Promise.allSettled(pendentes);
}

/** Só para testes: limpa o registro. */
export function limparDrenagens(): void {
  drenagens.clear();
}
