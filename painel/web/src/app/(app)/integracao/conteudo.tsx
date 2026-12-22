'use client';

import { useState } from 'react';
import { Alerta, Botao, CabecalhoPagina, Campo, Cartao, Entrada, EstadoErro, EsqueletoPagina, ModalConfirmacao, Pagina, Selo, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { integracaoApi } from '../../_api/integracao';
import { useSessao } from '../../_sessao/ProvedorSessao';

/** Integração da empresa: só o token do Uppchannel. O valor nunca volta para a tela (só os 4 últimos caracteres). */
export function ConteudoIntegracao() {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const { dados, setDados, carregando, erro, recarregar } = useCarregar((s) => integracaoApi.obter(s), []);
  const [token, setToken] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<unknown>(null);
  const [local, setLocal] = useState<string | undefined>();
  const [remover, setRemover] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [erroRemocao, setErroRemocao] = useState<string | null>(null);

  if (carregando) return <EsqueletoPagina rotulo="Carregando a integração" />;
  if (erro || !dados) {
    return (
      <Pagina>
        <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar a integração. Verifique sua conexão e tente de novo." />
      </Pagina>
    );
  }
  const uppchannel = dados.uppchannel;
  const campos = errosPorCampo(erroEnvio);
  const geral = erroEnvio && Object.keys(campos).length === 0 ? mensagemDeErro(erroEnvio) : null;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const valor = token.trim();
    if (valor.length < 8) {
      setLocal('Informe o token do Uppchannel (pelo menos 8 caracteres).');
      return;
    }
    setLocal(undefined);
    setErroEnvio(null);
    setSalvando(true);
    try {
      setDados(await integracaoApi.gravar({ uppchannelToken: valor }));
      setToken('');
      toast.sucesso(uppchannel.configurada ? 'Token do Uppchannel trocado.' : 'Token do Uppchannel guardado.');
    } catch (err) {
      if (!tratarErro(err)) setErroEnvio(err);
    } finally {
      setSalvando(false);
    }
  }

  async function removerToken() {
    setRemovendo(true);
    setErroRemocao(null);
    try {
      setDados(await integracaoApi.gravar({ uppchannelToken: null }));
      setRemover(false);
      setErroEnvio(null);
      toast.sucesso('Token do Uppchannel removido.');
    } catch (err) {
      if (!tratarErro(err)) setErroRemocao(mensagemDeErro(err));
    } finally {
      setRemovendo(false);
    }
  }

  return (
    <Pagina>
      <CabecalhoPagina titulo="Integração" descricao="A ligação da sua empresa com o Uppchannel, para os agentes responderem as conversas." />
      <div className="u-integracao">
        <Alerta tom="info" className="u-integracao__aviso">
          O endereço pelo qual cada agente recebe as conversas (o webhook) é gerado pelo gestor da empresa (ou pela Upp). Em Agentes, abra o menu "..." do cartão e escolha "Webhook".
        </Alerta>
        <form onSubmit={salvar} noValidate>
          <Cartao
            titulo="Token do Uppchannel"
            descricao="Permite que os agentes enviem as respostas pelo Uppchannel. Fica guardado cifrado e nunca aparece de novo na tela."
            rodape={
              <>
                {uppchannel.configurada && (
                  <Botao variante="secondary" onClick={() => { setErroRemocao(null); setRemover(true); }} disabled={salvando}>Remover token</Botao>
                )}
                <Botao type="submit" carregando={salvando} textoCarregando="Salvando..." disabled={token.trim() === ''}>{uppchannel.configurada ? 'Trocar token' : 'Guardar token'}</Botao>
              </>
            }
          >
            <div className="u-stack">
              {geral && <Alerta tom="danger">{geral}</Alerta>}
              <div className="u-row">
                <span>Situação atual:</span>
                {uppchannel.configurada ? <Selo status="concluido">Token guardado</Selo> : <Selo status="pendente">Sem token</Selo>}
                {uppchannel.configurada && uppchannel.tokenFinal && <span className="u-apoio">Termina em {uppchannel.tokenFinal}</span>}
              </div>
              {/* Aprovados pelo João em 21/12: os quatro passos abaixo, só enquanto não há token. */}
              {/* PENDENTE (texto para a Upp): onde se gera o token no Uppchannel e quem tem permissão para isso (P2 e P3). Não escrever nome de menu até a resposta. */}
              {!uppchannel.configurada && (
                <ol className="u-help" style={{ margin: 0, paddingLeft: '1.25rem' }}>
                  <li>Gere o token no Uppchannel.</li>
                  <li>Cole o token no campo abaixo e clique em &ldquo;Guardar token&rdquo;.</li>
                  <li>Depois de guardado, só os 4 últimos caracteres aparecem.</li>
                  <li>O painel só descobre se o token vale quando o agente tenta responder.</li>
                </ol>
              )}
              {uppchannel.configurada && <p className="u-help">O painel guarda o token, mas só descobre se ele é válido quando o agente tenta enviar uma resposta ao Uppchannel. Se as respostas não chegarem, troque o token.</p>}
              <Campo
                rotulo={uppchannel.configurada ? 'Novo token do Uppchannel' : 'Token do Uppchannel'}
                erro={local ?? campos.uppchannelToken}
                ajuda={uppchannel.configurada ? 'Preencha só se quiser trocar o token atual.' : 'Cole o token que você gerou no Uppchannel.'}
              >
                <Entrada type="password" revelavel value={token} onChange={(e) => setToken(e.target.value)} autoComplete="new-password" disabled={salvando} />
              </Campo>
            </div>
          </Cartao>
        </form>
      </div>
      <ModalConfirmacao
        aberto={remover}
        aoFechar={() => setRemover(false)}
        aoConfirmar={removerToken}
        carregando={removendo}
        erro={erroRemocao}
        titulo="Remover o token do Uppchannel?"
        rotuloConfirmar="Remover token"
        descricao={<p>Os agentes deixam de conseguir enviar respostas pelo Uppchannel até você guardar um token novo.</p>}
      />
    </Pagina>
  );
}
