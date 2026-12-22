'use client';

import { useState } from 'react';
import { Alerta, Botao, CabecalhoPagina, Campo, Cartao, Entrada, EstadoErro, EsqueletoPagina, ModalConfirmacao, Pagina, useToast } from '@/componentes';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { integracaoApi } from '../../_api/integracao';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { OQueEstaLigado } from './OQueEstaLigado';
import { PASSOS } from './textos';

/**
 * Integração da empresa: o que está ligado (enviar e receber) e a chave de acesso do Uppchannel, cujo valor nunca volta para a tela (só os 4
 * últimos caracteres). Quem só lê vê a situação, sem o que guarda, troca ou gera.
 */
export function ConteudoIntegracao() {
  const { sessao, tratarErro } = useSessao();
  const toast = useToast();
  const { dados, setDados, carregando, erro, recarregar } = useCarregar((s) => integracaoApi.obter(s), []);
  const [chave, setChave] = useState('');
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
    const valor = chave.trim();
    if (valor.length < 8) {
      setLocal('Informe a chave de acesso do Uppchannel (pelo menos 8 caracteres).');
      return;
    }
    setLocal(undefined);
    setErroEnvio(null);
    setSalvando(true);
    try {
      setDados(await integracaoApi.gravar({ uppchannelToken: valor }));
      setChave('');
      toast.sucesso(uppchannel.configurada ? 'Chave de acesso do Uppchannel trocada.' : 'Chave de acesso do Uppchannel guardada.');
    } catch (err) {
      if (!tratarErro(err)) setErroEnvio(err);
    } finally {
      setSalvando(false);
    }
  }

  async function removerChave() {
    setRemovendo(true);
    setErroRemocao(null);
    try {
      setDados(await integracaoApi.gravar({ uppchannelToken: null }));
      setRemover(false);
      setErroEnvio(null);
      toast.sucesso('Chave de acesso do Uppchannel removida.');
    } catch (err) {
      if (!tratarErro(err)) setErroRemocao(mensagemDeErro(err));
    } finally {
      setRemovendo(false);
    }
  }

  return (
    <Pagina>
      <CabecalhoPagina titulo="Integração" descricao="A ligação da sua empresa com o Uppchannel, para os agentes responderem as conversas." />
      <OQueEstaLigado uppchannel={uppchannel} />
      {sessao.papel === 'CLIENTE_GESTOR' && (
        <div className="u-integracao">
          <form onSubmit={salvar} noValidate>
            <Cartao
              titulo="Chave de acesso do Uppchannel"
              descricao="Permite que os agentes enviem as respostas pelo Uppchannel. Fica guardada cifrada e nunca aparece de novo na tela."
              rodape={
                <>
                  {uppchannel.configurada && (
                    <Botao variante="secondary" onClick={() => { setErroRemocao(null); setRemover(true); }} disabled={salvando}>Remover chave</Botao>
                  )}
                  <Botao type="submit" carregando={salvando} textoCarregando="Salvando..." disabled={chave.trim() === ''}>{uppchannel.configurada ? 'Trocar chave' : 'Guardar chave'}</Botao>
                </>
              }
            >
              <div className="u-stack">
                {geral && <Alerta tom="danger">{geral}</Alerta>}
                {uppchannel.configurada && uppchannel.tokenFinal && <p className="u-apoio">A chave guardada termina em {uppchannel.tokenFinal}</p>}
                {uppchannel.configurada ? (
                  <p className="u-help">Para saber se a chave vale, clique em &ldquo;Testar ligação&rdquo;. Se o Uppchannel recusar, gere outra e guarde aqui.</p>
                ) : (
                  <Passos itens={PASSOS.enviar} />
                )}
                <Campo
                  rotulo={uppchannel.configurada ? 'Nova chave de acesso do Uppchannel' : 'Chave de acesso do Uppchannel'}
                  erro={local ?? campos.uppchannelToken}
                  ajuda={uppchannel.configurada ? 'Preencha só se quiser trocar a chave atual.' : 'Cole a chave que você gerou no Uppchannel.'}
                >
                  <Entrada type="password" revelavel value={chave} onChange={(e) => setChave(e.target.value)} autoComplete="new-password" disabled={salvando} />
                </Campo>
              </div>
            </Cartao>
          </form>
          <Cartao titulo="Como receber mensagens" className="u-integracao__aviso">
            <Passos itens={PASSOS.receber} />
          </Cartao>
        </div>
      )}
      <ModalConfirmacao
        aberto={remover}
        aoFechar={() => setRemover(false)}
        aoConfirmar={removerChave}
        carregando={removendo}
        erro={erroRemocao}
        titulo="Remover a chave de acesso do Uppchannel?"
        rotuloConfirmar="Remover chave"
        descricao={<p>Os agentes deixam de conseguir enviar respostas pelo Uppchannel até você guardar uma chave nova.</p>}
      />
    </Pagina>
  );
}

function Passos({ itens }: { itens: ReadonlyArray<string> }) {
  return (
    <ol className="u-help" style={{ margin: 0, paddingLeft: '1.25rem' }}>
      {itens.map((t) => <li key={t}>{t}</li>)}
    </ol>
  );
}
