'use client';

import { useEffect, useState } from 'react';
import { Alerta, Botao, Campo, Entrada, Modal, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { useAmbienteAgentes } from './ambiente';

/** Mesmo padrao da API quando o perfil nao define um limite para o nome. */
const LIMITE_NOME_PADRAO = 120;

/**
 * `limite`: limite do nome no perfil do agente. Quem abre a partir da lista não o tem; nesse caso o modal busca o detalhe do agente
 * e usa `perfil.limites['identidade.nome']`, caindo no padrão da API se a busca falhar (o servidor valida de qualquer jeito).
 */
export function ModalDuplicar({ agente, aoFechar, aoDuplicado, limite }: { agente: { id: string; nome: string } | null; aoFechar: () => void; aoDuplicado: (id: string) => void; limite?: number }) {
  const { tratarErro } = useSessao();
  const { api } = useAmbienteAgentes();
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [limiteDoPerfil, setLimiteDoPerfil] = useState<number | null>(null);
  const limiteNome = limite ?? limiteDoPerfil ?? LIMITE_NOME_PADRAO;
  useEffect(() => {
    if (agente) {
      setNome(`${agente.nome} (cópia)`.slice(0, limiteNome));
      setErro(null);
    }
    // Só ao abrir para outro agente; a mudança de limite é tratada no efeito abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agente]);
  useEffect(() => {
    setLimiteDoPerfil(null);
    if (!agente || limite !== undefined) return;
    const controle = new AbortController();
    api
      .obter(agente.id, controle.signal)
      .then((d) => {
        const valor = d.perfil.limites['identidade.nome'];
        if (typeof valor === 'number') setLimiteDoPerfil(valor);
      })
      .catch(() => {});
    return () => controle.abort();
  }, [agente, limite, api]);
  useEffect(() => {
    setNome((atual) => (atual.length > limiteNome ? atual.slice(0, limiteNome) : atual));
  }, [limiteNome]);
  const campos = errosPorCampo(erro);
  const geral = erro && Object.keys(campos).length === 0 ? mensagemDeErro(erro) : null;
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!agente) return;
    setSalvando(true);
    setErro(null);
    try {
      const novo = await api.duplicar(agente.id, nome.trim() || undefined);
      toast.sucesso('Agente duplicado como rascunho.');
      aoDuplicado(novo.id);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <Modal
      aberto={agente !== null}
      aoFechar={aoFechar}
      bloqueado={salvando}
      titulo="Duplicar agente"
      descricao="A cópia nasce como rascunho com as mesmas configurações."
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-duplicar" carregando={salvando} textoCarregando="Duplicando...">Duplicar</Botao>
        </>
      }
    >
      <form id="form-duplicar" onSubmit={enviar} noValidate>
        {geral && (
          <div className="u-agente-espaco">
            <Alerta tom="danger">{geral}</Alerta>
          </div>
        )}
        <Campo rotulo="Nome da cópia" opcional ajuda={'Se ficar em branco, usamos o nome do agente com "(cópia)".'} erro={campos.nome} contador={{ atual: nome.length, max: limiteNome }}>
          <Entrada value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" />
        </Campo>
      </form>
    </Modal>
  );
}

