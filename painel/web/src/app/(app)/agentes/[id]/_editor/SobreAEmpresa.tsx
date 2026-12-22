'use client';

import { useMemo } from 'react';
import { Alerta, LinkTexto } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { FormularioDadosEmpresa } from '../../../../_componentes/FormularioDadosEmpresa';
import type { ProdutosNaBase } from '../../../../_api/produtos-na-base';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { ehMaster } from '../../../../_sessao/permissoes';
import { useAmbienteAgentes } from '../../_componentes/ambiente';

/**
 * Etapa "Produtos e servicos" do formulario do agente (DEV-364, EMP-4): so "Produtos e servicos", que fica em `tenants` ate a E3,
 * e um link para a tela "Sobre a empresa" (/empresa), onde ficam os outros dados da empresa, com rascunho e publicacao.
 */
export function SobreAEmpresa({ somenteLeitura, produtosNaBase }: { somenteLeitura?: boolean; produtosNaBase: ProdutosNaBase | null }) {
  const { produtos, empresaId, linkDaEmpresa, empresa } = useAmbienteAgentes();
  // Na Área da Upp, só o administrador grava (DEV-361, P13 e P16): a equipe lê. PENDENTE: perguntar ao João se a equipe também deve editar.
  const soAdministrador = empresa !== null && !ehMaster(useSessao().sessao);
  const { dados, carregando, erro, recarregar, setDados } = useCarregar((s) => produtos.obter(s), [produtos, empresaId]);
  const inicial = useMemo(() => (dados === null ? null : { produtos: dados }), [dados]);

  // PENDENTE (texto para a Upp): frase e texto do link provisorios (EMP-4); a tela de destino e "Sobre a empresa" (/empresa).
  const copiando = produtosNaBase?.estado === 'COPIADO';
  const outrosDados = (
    <p className="u-help" style={{ marginBottom: 'var(--up-space-4)' }}>
      Razão social, nome fantasia, CNPJ, setor, diferenciais e público-alvo ficam {empresa ? 'na aba Dados da empresa' : 'na tela Sobre a empresa'}.{' '}
      <LinkTexto href={linkDaEmpresa.href}>{linkDaEmpresa.rotulo}</LinkTexto>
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
  const topo = (
    <>
      {outrosDados}
      {/* Texto aprovado pelo João em 21/12. */}
      {copiando && (
        // Textos aprovados pelo João em 21/12 (DEV-363, seção 7).
        <div style={{ marginBottom: 'var(--up-space-4)' }}>
          <Alerta tom="info">Estamos levando este texto para a base de conhecimento. Por enquanto, ele não pode ser editado aqui.</Alerta>
        </div>
      )}
      {soAdministrador && !copiando && <div className="u-agente-espaco"><Alerta tom="info">Só o cliente ou um administrador da Upp altera os produtos e serviços.</Alerta></div>}
    </>
  );
  return (
    <FormularioDadosEmpresa
      inicial={inicial}
      somenteLeitura={somenteLeitura || soAdministrador || produtosNaBase?.estado === 'CORTADO' || copiando}
      semCartao
      autoSalvar
      topo={topo}
      salvar={async (campos) => {
        setDados(await produtos.salvar(campos));
      }}
    />
  );
}
