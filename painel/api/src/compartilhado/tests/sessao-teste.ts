import type { INestApplicationContext } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { atorDaEntrada } from '../../modulos/acesso/domain/services/link-entrada';
import { RegistroValidadorSessao } from '../http/sessao.service';

/** Pessoa FICTÍCIA com MASTER concedido pelo seed (development/test, loopback). Nenhum teste escreve no livro (tabela imutável). */
export const PESSOA_MASTER_DE_TESTE = 'e2e-upp';
/** Rótulo dessa pessoa no livro (seed): o nome do autor MASTER na auditoria vem dele, não do cookie (SEC-9). */
export const ROTULO_MASTER_DE_TESTE = 'E2E Upp';

/**
 * Cookie de uma sessão MASTER REAL da conta Upp (para specs que sobem o `AppModule` e passam pelo validador de verdade):
 * assinada, com `pessoa.id` fictícia concedida no seed e `sub = atorDaEntrada(tid, pessoa.id)`.
 */
export function cookieMasterAssinado(jwt: JwtService, tidUpp: string, expiresIn = 600): string {
  const token = jwt.sign(
    { sub: atorDaEntrada(tidUpp, PESSOA_MASTER_DE_TESTE), tid: tidUpp, tipo: 'UPP', nome: 'Teste MASTER', pessoa: { id: PESSOA_MASTER_DE_TESTE }, ass: true, ims: Date.now() },
    { algorithm: 'HS256', expiresIn },
  );
  return `upp_sessao=${token}`;
}

/**
 * Para specs com módulo parcial (só `CompartilhadoModule`, sem `AcessoModule`): registra um validador que não consulta banco.
 * Conta do tipo UPP vira MASTER; CLIENTE vira CLIENTE_GESTOR. O papel NUNCA vem do cookie em produção; aqui é só andaime de teste.
 */
export function registrarValidadorDeTeste(app: INestApplicationContext): void {
  app.get(RegistroValidadorSessao).registrar(async (d) => ({
    papel: d.tipo === 'UPP' ? 'MASTER' : 'CLIENTE_GESTOR',
    usuarioId: d.ator,
    usuarioNome: d.nome,
  }));
}
