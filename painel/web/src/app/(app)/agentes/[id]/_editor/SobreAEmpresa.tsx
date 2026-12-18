'use client';

import { useMemo } from 'react';
import { Alerta } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { FormularioDadosEmpresa } from '../../../../_componentes/FormularioDadosEmpresa';
import { empresasApi } from '../../../../_api/empresas';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

/** Dados da empresa dentro do formulario do agente: unico lugar do painel onde eles sao editados. */
export function SobreAEmpresa({ somenteLeitura }: { somenteLeitura?: boolean }) {
  const { sessao } = useSessao();
  const { dados, carregando, erro, recarregar, setDados } = useCarregar((s) => empresasApi.dadosAtuais(s), [sessao.conta.id]);
  const inicial = useMemo(
    () => (dados ? { nome: dados.nome, setor: dados.setor, produtos: dados.produtos, diferenciais: dados.diferenciais, publicoAlvo: dados.publicoAlvo, horarioAtendimento: dados.horarioAtendimento } : null),
    [dados],
  );

  if (carregando) {
    return (
      <p className="u-apoio" role="status">Carregando os dados da empresa...</p>
    );
  }
  if (erro || !inicial) {
    return (
      <Alerta tom="danger" acao={<button type="button" className="u-link" onClick={recarregar}>Tentar de novo</button>}>
        Não foi possível carregar os dados da empresa.
      </Alerta>
    );
  }
  return (
    <FormularioDadosEmpresa
      inicial={inicial}
      somenteLeitura={somenteLeitura}
      semCartao
      autoSalvar
      salvar={async (campos) => {
        setDados(await empresasApi.salvarDadosAtuais(campos));
      }}
    />
  );
}
