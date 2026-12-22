'use client';

import { useEffect, useState } from 'react';
import { Alerta, AreaTexto, Botao, Campo, EstadoErro, Gaveta, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import type { ItemBase } from '../../../_api/bases';
import { LIMITES_DADOS } from '../../../_api/empresas';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { useAmbienteBases } from './ambiente';
import { ImpactoDaBase } from './ImpactoDaBase';
import { fecharComConfirmacao } from './ModaisItem';

interface Props {
  baseId: string;
  item: ItemBase | null;
  aoFechar: () => void;
  aoSalvo: (novo: ItemBase, anteriorId: string) => void;
}

/** Edita o texto de produtos e serviços que veio do cadastro (DEV-363, seção 5.5). Textos aprovados pelo João em 21/12. */
export function GavetaTexto({ baseId, item, aoFechar, aoSalvo }: Props) {
  const { tratarErro } = useSessao();
  const { api } = useAmbienteBases();
  const toast = useToast();
  const carga = useCarregar((s) => (item ? api.textoDoItem(baseId, item.id, s) : Promise.resolve(null)), [baseId, item?.id, api]);
  const [texto, setTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const salvo = carga.dados?.texto ?? '';
  useEffect(() => {
    setTexto(salvo);
    setErro(null);
  }, [salvo, item?.id]);

  const pronto = carga.dados !== null && !carga.recarregando;
  const doCampo = errosPorCampo(erro).texto;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!item || !texto.trim()) return;
    setSalvando(true);
    setErro(null);
    try {
      const r = await api.editarTexto(baseId, item.id, texto.trim());
      toast.sucesso(`Texto salvo na revisão ${r.revisao.numero}. Os agentes continuam na revisão que escolheram.`);
      aoSalvo(r.item, item.id);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }

  const fechar = fecharComConfirmacao(pronto && texto !== salvo, salvando, aoFechar);
  return (
    <Gaveta
      aberto={item !== null}
      aoFechar={fechar}
      bloqueado={salvando}
      titulo="Editar produtos e serviços"
      descricao="Ao salvar, criamos uma nova revisão da base."
      rodape={
        <>
          <Botao variante="secondary" onClick={fechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-texto" disabled={!pronto || !texto.trim() || texto.trim() === salvo} carregando={salvando} textoCarregando="Salvando...">Salvar</Botao>
        </>
      }
    >
      {carga.erro ? (
        <EstadoErro mensagem="Não foi possível carregar o texto." aoTentarDeNovo={carga.recarregar} />
      ) : !pronto ? (
        <p role="status">Carregando o texto...</p>
      ) : (
        <form id="form-texto" onSubmit={salvar} noValidate>
          <ImpactoDaBase baseId={baseId} />
          {Boolean(erro) && !doCampo && <div style={{ marginBottom: 'var(--up-space-4)' }}><Alerta tom="danger">{mensagemDeErro(erro)}</Alerta></div>}
          <Campo rotulo="Produtos e serviços" obrigatorio erro={doCampo} contador={{ atual: texto.length, max: LIMITES_DADOS.produtos }}>
            <AreaTexto value={texto} onChange={(e) => setTexto(e.target.value)} rows={12} />
          </Campo>
        </form>
      )}
    </Gaveta>
  );
}
