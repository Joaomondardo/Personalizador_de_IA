'use client';

import { useMemo } from 'react';
import { Alerta, LinkTexto } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { FormularioDadosEmpresa } from '../../../../_componentes/FormularioDadosEmpresa';
import { empresasApi } from '../../../../_api/empresas';
import type { ProdutosNaBase } from '../../../../_api/produtos-na-base';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

/**
 * Etapa "Produtos e servicos" do formulario do agente (DEV-364, EMP-4): so "Produtos e servicos", que fica em `tenants` ate a E3,
 * e um link para a tela "Sobre a empresa" (/empresa), onde ficam os outros dados da empresa, com rascunho e publicacao.
 */
export function SobreAEmpresa({ somenteLeitura, produtosNaBase }: { somenteLeitura?: boolean; produtosNaBase: ProdutosNaBase | null }) {
  const { sessao } = useSessao();
  const { dados, carregando, erro, recarregar, setDados } = useCarregar((s) => empresasApi.dadosAtuais(s), [sessao.conta.id]);
  const inicial = useMemo(() => (dados ? { produtos: dados.produtos } : null), [dados]);

  // PENDENTE (texto para a Upp): frase e texto do link provisorios (EMP-4); a tela de destino e "Sobre a empresa" (/empresa).
  const copiando = produtosNaBase?.estado === 'COPIADO';
  const outrosDados = (
    <p className="u-help" style={{ marginBottom: 'var(--up-space-4)' }}>
      Razão social, nome fantasia, CNPJ, setor, diferenciais e público-alvo ficam na tela Sobre a empresa.{' '}
      <LinkTexto href="/empresa">Abrir Sobre a empresa</LinkTexto>
    </p>
  );

  if (carregando) {
    return (
      <p className="u-apoio" role="status">Carregando os dados da empresa...</p>
    );
  }
  if (erro || !inicial) {
    return (
      <>
        {outrosDados}
        <Alerta tom="danger" acao={<button type="button" className="u-link" onClick={recarregar}>Tentar de novo</button>}>
          Não foi possível carregar os dados da empresa.
        </Alerta>
      </>
    );
  }
  return (
    <FormularioDadosEmpresa
      inicial={inicial}
      somenteLeitura={somenteLeitura || produtosNaBase?.estado === 'CORTADO' || copiando}
      semCartao
      autoSalvar
      topo={
        <>
          {outrosDados}
          {copiando && (
            // PROPOSTA (DEV-363, seção 7).
            <div style={{ marginBottom: 'var(--up-space-4)' }}>
              <Alerta tom="info">Estamos levando este texto para a base de conhecimento. Por enquanto, ele não pode ser editado aqui.</Alerta>
            </div>
          )}
        </>
      }
      salvar={async (campos) => {
        setDados(await empresasApi.salvarDadosAtuais(campos));
      }}
    />
  );
}
