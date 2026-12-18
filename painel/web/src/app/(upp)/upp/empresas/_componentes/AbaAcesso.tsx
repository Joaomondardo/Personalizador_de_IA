'use client';

import { useState } from 'react';
import { Alerta, Alternador, Cartao, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { empresasApi, type EmpresaUpp } from '../../../../_api/empresas';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

/** Sem limite de agentes desde 18/12 (rodada 6): a Upp so libera ou desliga o acesso. */
export function AbaAcesso({ empresa, aoAtualizar, somenteLeitura = false }: { empresa: EmpresaUpp; aoAtualizar: (e: EmpresaUpp) => void; somenteLeitura?: boolean }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [salvandoAcesso, setSalvandoAcesso] = useState(false);
  const [erroAcesso, setErroAcesso] = useState<string | null>(null);

  async function alterarAcesso(v: boolean) {
    setSalvandoAcesso(true);
    setErroAcesso(null);
    try {
      aoAtualizar(await empresasApi.alterarAcesso(empresa.id, v));
      toast.sucesso(v ? 'Acesso liberado. As pessoas desta empresa já podem entrar.' : 'Acesso desligado. Ninguém desta empresa entra até você liberar de novo.');
    } catch (e) {
      if (!tratarErro(e)) setErroAcesso(e instanceof ErroApi && e.codigo === 'MASTER_NAO_DESABILITAVEL' ? 'A empresa master não pode ter o acesso desligado.' : mensagemDeErro(e));
    } finally {
      setSalvandoAcesso(false);
    }
  }

  return (
    <div className="u-stack" style={{ maxWidth: '48rem' }}>
      <Cartao titulo="Acesso da empresa" descricao="Quando desligado, ninguém desta empresa consegue entrar no painel.">
        {erroAcesso && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger" aoFechar={() => setErroAcesso(null)}>{erroAcesso}</Alerta></div>}
        <Alternador
          marcado={empresa.acessoHabilitado}
          aoMudar={alterarAcesso}
          desabilitado={salvandoAcesso || empresa.master || somenteLeitura}
          rotulo="Acesso liberado"
          descricao={empresa.master ? 'A empresa master não pode ser desligada.' : 'Desligar não apaga nada: os agentes e as bases continuam guardados.'}
        />
      </Cartao>
    </div>
  );
}
