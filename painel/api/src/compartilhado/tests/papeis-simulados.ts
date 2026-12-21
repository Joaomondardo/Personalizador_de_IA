// Não há leitor por conta: para exercitá-lo por HTTP, envolve o validador REAL e troca o papel só das contas marcadas; todo o resto segue o
// validador de verdade. O papel `UPP` também pode ser simulado aqui, sem passar pelo livro; a concessão de verdade (DEV-361, P13) é testada em
// `acesso-equipe.http.integracao.spec.ts` e `rotas-por-papel-tabela.integracao.spec.ts`.
import type { INestApplicationContext } from '@nestjs/common';
import { RegistroValidadorSessao, type DadosSessao, type ResolucaoSessao } from '../http/sessao.service';

export interface ContasMarcadas {
  /** Nome no cookie da conta cliente que vira `CLIENTE_LEITOR`. */
  leitor: string;
  /** Pessoa da conta Upp que vira `UPP`. */
  upp: { pessoaId: string; nome: string };
}

export function simularPapeis(app: INestApplicationContext, marcadas: ContasMarcadas): void {
  const registro = app.get(RegistroValidadorSessao) as unknown as { resolvedor: (d: DadosSessao) => Promise<ResolucaoSessao | null> };
  const real = registro.resolvedor.bind(registro);
  registro.resolvedor = async (d) => {
    const r = await real(d);
    if (r && d.tipo === 'CLIENTE' && d.nome === marcadas.leitor) return { ...r, papel: 'CLIENTE_LEITOR' };
    if (r && d.tipo === 'UPP' && d.pessoa?.id === marcadas.upp.pessoaId) return { ...r, papel: 'UPP', usuarioNome: marcadas.upp.nome };
    return r;
  };
}
