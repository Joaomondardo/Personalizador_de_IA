// Envolve `abrirTempoReal`: quando a conexao cai, confere a sessao. Se o servidor encerrou a sessao (401),
// fecha o fluxo e avisa a tela, em vez de reconectar em laco.
import { ErroApi, api } from './api';
import { abrirTempoReal, type OpcoesTempoReal, type Ouvintes } from './tempo-real';

export function abrirTempoRealSeguro(ouvintes: Ouvintes, aoSessaoEncerrada: () => void, opcoes: OpcoesTempoReal = {}): () => void {
  let fechado = false;
  let fechar: () => void = () => undefined;
  fechar = abrirTempoReal(ouvintes, {
    ...opcoes,
    aoPerderConexao: () => {
      opcoes.aoPerderConexao?.();
      api.get('/auth/sessao').catch((e: unknown) => {
        if (!fechado && e instanceof ErroApi && e.status === 401) {
          fechado = true;
          fechar();
          aoSessaoEncerrada();
        }
      });
    },
  });
  return () => {
    fechado = true;
    fechar();
  };
}
