'use client';

import { useEffect, useState } from 'react';
import { Alerta, Alternador, Botao, CaixaSelecao, Cartao, EstadoErro, EstadoVazio, useToast } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { empresasApi } from '../../../../_api/empresas';
import { perfisApi, type PerfilCompleto } from '../../../../_api/perfis';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

/** Disponibilidade por empresa. Tem salvar proprio: a rota da API e separada da definicao do perfil. */
export function AbaEmpresas({ perfil, aoSalvo }: { perfil: PerfilCompleto; aoSalvo: (p: PerfilCompleto) => void }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const { dados, carregando, erro, recarregar } = useCarregar((s) => empresasApi.listar(undefined, s), []);
  const [todas, setTodas] = useState(perfil.todasEmpresas);
  const [ids, setIds] = useState<string[]>(perfil.tenantIds);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  useEffect(() => {
    setTodas(perfil.todasEmpresas);
    setIds(perfil.tenantIds);
  }, [perfil]);

  const sujo = todas !== perfil.todasEmpresas || [...ids].sort().join() !== [...perfil.tenantIds].sort().join();
  const clientes = (dados?.itens ?? []).filter((e) => !e.master);

  async function salvar() {
    setSalvando(true);
    setErroSalvar(null);
    try {
      aoSalvo(await perfisApi.definirEmpresas(perfil.id, { todasEmpresas: todas, tenantIds: ids }));
      toast.sucesso('Disponibilidade do perfil atualizada.');
    } catch (e) {
      if (!tratarErro(e)) setErroSalvar(mensagemDeErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Cartao
      titulo="Disponibilidade por empresa"
      descricao="Defina quais empresas podem usar este perfil ao criar agentes. Esta aba tem o próprio botão de salvar, separado do botão do topo."
      rodape={<><Botao variante="secondary" disabled={!sujo || salvando} onClick={() => { setTodas(perfil.todasEmpresas); setIds(perfil.tenantIds); }}>Descartar</Botao><Botao disabled={!sujo} carregando={salvando} textoCarregando="Salvando..." onClick={salvar}>Salvar disponibilidade</Botao></>}
    >
      <div className="u-stack">
        {erroSalvar && <Alerta tom="danger" aoFechar={() => setErroSalvar(null)}>{erroSalvar}</Alerta>}
        <Alternador marcado={todas} aoMudar={setTodas} rotulo="Disponível para todas as empresas" descricao="Quando ligado, a lista abaixo fica guardada mas não tem efeito." />
        {erro ? (
          <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar as empresas." />
        ) : carregando ? (
          <p className="u-apoio" role="status">Carregando empresas...</p>
        ) : clientes.length === 0 ? (
          <EstadoVazio nivel="cartao" titulo="Nenhuma empresa cliente cadastrada" />
        ) : (
          <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0, opacity: todas ? 0.7 : 1 }}>
            <legend className="u-label">Empresas liberadas individualmente</legend>
            <div className="u-stack" style={{ gap: 'var(--up-space-2)', maxHeight: '24rem', overflowY: 'auto' }}>
              {clientes.map((e) => (
                <CaixaSelecao key={e.id} rotulo={e.nome} descricao={e.slug} checked={ids.includes(e.id)} onChange={(ev) => setIds((l) => (ev.target.checked ? [...l, e.id] : l.filter((x) => x !== e.id)))} />
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </Cartao>
  );
}
