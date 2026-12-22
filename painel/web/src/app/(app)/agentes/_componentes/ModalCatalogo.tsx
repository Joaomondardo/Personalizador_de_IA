'use client';

import { useEffect, useState } from 'react';
import { Alerta, Botao, Campo, CartaoRadio, Entrada, EstadoErro, EstadoVazio, Esqueleto, GrupoRadio, Modal, Selo, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import type { DetalheAgente } from '../../../_api/agentes';
import { ehMaster } from '../../../_sessao/permissoes';
import { useAmbienteAgentes } from './ambiente';
import { dicaDoNome, exemploDoNome } from '../[id]/_editor/esteira';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  aoCriado: (agente: DetalheAgente) => void;
}

const LIMITE_NOME_PADRAO = 120;

/**
 * Catalogo (E1.2/E7.1, decisao de 18/12): o cliente escolhe um agente do catalogo da Upp (CartaoRadio com nome e descricao) e da um
 * nome. Cria o rascunho e abre o editor. Sem limite de agentes: dois do mesmo modelo, pelo "Duplicar".
 * Passo 1 da esteira (G4, João, 21/12): o nome digitado aqui e o nome do agente (`identidade.nome`, o que o cliente ve no WhatsApp) e o da
 * lista; no editor ele aparece de novo em "Quem e o agente", ja preenchido.
 */
export function ModalCatalogo({ aberto, aoFechar, aoCriado }: Props) {
  const { sessao, tratarErro } = useSessao();
  const { api, empresa } = useAmbienteAgentes();
  const toast = useToast();
  const [perfilId, setPerfilId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [erroNomeLocal, setErroNome] = useState<string | null>(null);
  const { dados, carregando, erro: erroPerfis, recarregar } = useCarregar((s) => api.perfisDisponiveis(s), [aberto, api]);

  const perfis = dados?.itens ?? [];

  useEffect(() => {
    if (!aberto) return;
    setNome('');
    setErro(null);
    setErroLocal(null);
    setErroNome(null);
    setPerfilId(null);
  }, [aberto]);

  // Um unico agente no catalogo ja vem escolhido.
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
      setErroLocal('Escolha um agente do catálogo.');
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
      const criado = await api.criar({ perfilId, nome: nome.trim() });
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
      titulo="Escolher no catálogo"
      descricao={empresa ? `Escolha um modelo liberado para o cliente ${empresa.nome} e dê um nome ao agente.` /* PROPOSTA */ : 'Escolha um agente do catálogo da Upp e dê um nome. Você ajusta o resto no editor.'}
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
            <span className="u-sr-only">Carregando o catálogo</span>
            <Esqueleto altura="4rem" />
            <Esqueleto altura="4rem" />
          </div>
        ) : erroPerfis ? (
          <EstadoErro mensagem="Não foi possível carregar o catálogo de agentes." aoTentarDeNovo={recarregar} />
        ) : perfis.length === 0 ? (
          <EstadoVazio
            nivel="cartao"
            titulo="O catálogo está vazio"
            descricao={
              empresa
                ? `Nenhum modelo está liberado para o cliente ${empresa.nome}. ${ehMaster(sessao) ? 'Libere em Perfis.' : 'Peça a um administrador da Upp para liberar.'}` /* PROPOSTA (DEV-361, 11) */
                : 'A Upp ainda não publicou agentes no catálogo da sua empresa. Fale com a Upp para começar.'
            }
          />
        ) : (
          <>
            <GrupoRadio rotulo="Agente do catálogo" valor={perfilId} aoMudar={(v) => { setPerfilId(v); setErroLocal(null); }}>
              {perfis.map((p) => (
                <CartaoRadio
                  key={p.id}
                  valor={p.id}
                  rotulo={p.nome}
                  descricao={p.descricao || undefined}
                  extra={
                    (p.selos ?? []).length > 0 ? (
                      <span className="u-radiocard__selos">
                        {p.selos.map((s) => (
                          <Selo key={s}>{s}</Selo>
                        ))}
                      </span>
                    ) : undefined
                  }
                />
              ))}
            </GrupoRadio>
            {erroLocal && (
              <p className="u-error" role="alert">
                {erroLocal}
              </p>
            )}
            <div className="u-agente-espaco-topo">
              <Campo rotulo="Nome do agente" obrigatorio erro={erroNome} contador={escolhido ? { atual: nome.length, max: limite } : undefined} ajuda={`${dicaDoNome(escolhido)} Pode mudar depois.`} /* PROPOSTA (G4). Antes: "O nome que o agente usa ao se apresentar e que aparece na sua lista de agentes. Pode mudar depois." */>
                <Entrada value={nome} onChange={(e) => { setNome(e.target.value); setErroNome(null); }} placeholder={exemploDoNome(escolhido)} autoComplete="off" />
              </Campo>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
