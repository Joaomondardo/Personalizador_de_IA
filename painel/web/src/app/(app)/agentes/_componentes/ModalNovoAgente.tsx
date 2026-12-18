'use client';

import { useEffect, useState } from 'react';
import { Alerta, Botao, Campo, CartaoRadio, Entrada, EstadoErro, EstadoVazio, Esqueleto, GrupoRadio, Modal, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { agentesApi, type DetalheAgente } from '../../../_api/agentes';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  aoCriado: (agente: DetalheAgente) => void;
}

const LIMITE_NOME_PADRAO = 120;

/** Criacao: escolher o perfil (CartaoRadio com nome e descricao) e dar um nome. Cria e abre o editor. */
export function ModalNovoAgente({ aberto, aoFechar, aoCriado }: Props) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [perfilId, setPerfilId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [erroNomeLocal, setErroNome] = useState<string | null>(null);
  const { dados, carregando, erro: erroPerfis, recarregar } = useCarregar((s) => agentesApi.perfisDisponiveis(s), [aberto]);

  const perfis = dados?.itens ?? [];

  useEffect(() => {
    if (!aberto) return;
    setNome('');
    setErro(null);
    setErroLocal(null);
    setErroNome(null);
    setPerfilId(null);
  }, [aberto]);

  // Um unico perfil disponivel ja vem escolhido.
  useEffect(() => {
    if (aberto && perfis.length === 1 && !perfilId) setPerfilId(perfis[0].id);
  }, [aberto, perfis, perfilId]);

  const escolhido = perfis.find((p) => p.id === perfilId);
  const limite = escolhido?.limites['identidade.nome'] ?? LIMITE_NOME_PADRAO;
  const campos = errosPorCampo(erro);
  const geral = erro && Object.keys(campos).length === 0 ? mensagemDeErro(erro) : null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!perfilId) {
      setErroLocal('Escolha um perfil para o agente.');
      if (!nome.trim()) setErroNome('Dê um nome ao agente.');
      return;
    }
    if (!nome.trim()) {
      setErro(null);
      setErroNome('Dê um nome ao agente.');
      return;
    }
    setSalvando(true);
    setErro(null);
    setErroLocal(null);
    setErroNome(null);
    try {
      const criado = await agentesApi.criar({ perfilId, nome: nome.trim() });
      toast.sucesso('Agente criado como rascunho. Ele só atende clientes depois de publicado.');
      aoCriado(criado);
    } catch (err) {
      if (!tratarErro(err)) setErro(err);
    } finally {
      setSalvando(false);
    }
  }

  const erroNome = campos.nome ?? campos.perfilId ?? erroNomeLocal ?? undefined;

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      bloqueado={salvando}
      tamanho="md"
      titulo="Novo agente"
      descricao="Escolha o perfil que serve de ponto de partida e dê um nome. Você ajusta o resto no editor."
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-novo-agente" carregando={salvando} textoCarregando="Criando..." disabled={carregando || perfis.length === 0}>Criar agente</Botao>
        </>
      }
    >
      <form id="form-novo-agente" onSubmit={enviar} noValidate>
        {geral && (
          <div className="u-agente-espaco">
            <Alerta tom="danger">{geral}</Alerta>
          </div>
        )}
        {carregando ? (
          <div className="u-stack" role="status" aria-live="polite">
            <span className="u-sr-only">Carregando perfis</span>
            <Esqueleto altura="4rem" />
            <Esqueleto altura="4rem" />
          </div>
        ) : erroPerfis ? (
          <EstadoErro mensagem="Não foi possível carregar os perfis disponíveis." aoTentarDeNovo={recarregar} />
        ) : perfis.length === 0 ? (
          <EstadoVazio nivel="cartao" titulo="Nenhum perfil liberado" descricao="A Upp ainda não liberou um perfil de agente para a sua empresa. Fale com a Upp para começar." />
        ) : (
          <>
            <GrupoRadio rotulo="Perfil do agente" valor={perfilId} aoMudar={(v) => { setPerfilId(v); setErroLocal(null); }}>
              {perfis.map((p) => (
                <CartaoRadio key={p.id} valor={p.id} rotulo={p.nome} descricao={p.descricao || undefined} />
              ))}
            </GrupoRadio>
            {erroLocal && (
              <p className="u-error" role="alert">
                {erroLocal}
              </p>
            )}
            <div className="u-agente-espaco-topo">
              <Campo rotulo="Nome do agente" obrigatorio erro={erroNome} contador={escolhido ? { atual: nome.length, max: limite } : undefined} ajuda="É como você reconhece o agente na lista. Pode mudar depois.">
                <Entrada value={nome} onChange={(e) => { setNome(e.target.value); setErroNome(null); }} placeholder="Ex.: Atendimento da loja" autoComplete="off" />
              </Campo>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
