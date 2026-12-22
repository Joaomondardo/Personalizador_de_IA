'use client';

import { useMemo } from 'react';
import { Alerta, LinkTexto } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { FormularioDadosEmpresa } from '../../../../_componentes/FormularioDadosEmpresa';
import { useAmbienteAgentes } from '../../_componentes/ambiente';

/**
 * Etapa "Produtos e servicos" do formulario do agente (DEV-364, EMP-4): so "Produtos e servicos", que fica em `tenants` ate a E3,
 * e um link para a tela "Sobre a empresa" (/empresa), onde ficam os outros dados da empresa, com rascunho e publicacao.
 */
export function SobreAEmpresa({ somenteLeitura }: { somenteLeitura?: boolean }) {
  const { produtos, empresaId, rotaDadosDaEmpresa } = useAmbienteAgentes();
  const { dados, carregando, erro, recarregar, setDados } = useCarregar((s) => produtos.obter(s), [produtos, empresaId]);
  const inicial = useMemo(() => (dados === null ? null : { produtos: dados }), [dados]);

  // PENDENTE (texto para a Upp): frase e texto do link provisorios (EMP-4); a tela de destino e "Sobre a empresa" (/empresa).
  const outrosDados = (
    <p className="u-help" style={{ marginBottom: 'var(--up-space-4)' }}>
      Razão social, nome fantasia, CNPJ, setor, diferenciais e público-alvo ficam na tela Sobre a empresa.{' '}
      <LinkTexto href={rotaDadosDaEmpresa}>Abrir Sobre a empresa</LinkTexto>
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
      somenteLeitura={somenteLeitura}
      semCartao
      autoSalvar
      topo={outrosDados}
      salvar={async (campos) => {
        setDados(await produtos.salvar(campos));
      }}
    />
  );
}
