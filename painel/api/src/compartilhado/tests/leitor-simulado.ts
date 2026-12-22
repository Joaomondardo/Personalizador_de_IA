// Não há leitor por conta: para exercitá-lo por HTTP, envolve o validador REAL e troca o papel só da conta cliente marcada; todo o resto segue
// o validador de verdade. MASTER e UPP não são simulados: vêm do livro `upp_role_grants` (ver `darAcessoDeEquipe`, em `app-descartavel.ts`).
import type { INestApplicationContext } from '@nestjs/common';
import { RegistroValidadorSessao, type DadosSessao, type ResolucaoSessao } from '../http/sessao.service';

/** `nome`: o nome no cookie da conta cliente que vira `CLIENTE_LEITOR`. */
export function simularLeitor(app: INestApplicationContext, nome: string): void {
  const registro = app.get(RegistroValidadorSessao) as unknown as { resolvedor: (d: DadosSessao) => Promise<ResolucaoSessao | null> };
  const real = registro.resolvedor.bind(registro);
  registro.resolvedor = async (d) => {
    const r = await real(d);
    return r && d.tipo === 'CLIENTE' && d.nome === nome ? { ...r, papel: 'CLIENTE_LEITOR' } : r;
  };
}
