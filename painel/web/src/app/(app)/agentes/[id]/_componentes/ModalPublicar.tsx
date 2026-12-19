'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Alerta, AreaTexto, Botao, CaixaSelecao, Campo, Esqueleto, Icone, LinkTexto, Modal, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { milhar } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { detalhesDe } from '../../../../_api/agentes-http';
import { agentesApi } from '../../../../_api/agentes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { ROTULO_CAMPO, descreverValor, diferencasLocais } from '../_editor/vocabulario';
import { useEditor } from '../_editor/contexto';
import { CODIGOS_AVISO_CONSUMO, consumoSemAlerta } from './IndicadorConsumo';
import { TEXTOS_SEM_TOKEN, useSemTokenUppchannel } from '../../_componentes/usarSemTokenUppchannel';

const NOTA_MAX = 280;
const ID_CONFIRMAR = 'pub-confirmar-consumo';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  aoAguardarSalvamento: () => Promise<void>;
  /** Revisao do rascunho que a tela mostra: o servidor recusa a publicacao se ela ja mudou. */
  revisaoAtual: () => number;
  aoPublicado: (numero: number) => void;
}

/** Publicacao: resumo do que muda desde a versao vigente, pendencias e a nota obrigatoria. */
export function ModalPublicar({ aberto, aoFechar, aoAguardarSalvamento, revisaoAtual, aoPublicado }: Props) {
  const { agente, config, validacao, catalogoHabilidades, catalogoTons, provedores, consumo } = useEditor();
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [confirmouExcesso, setConfirmouExcesso] = useState(false);
  // Número devolvido pelo servidor quando a estimativa mudou entre a tela e a publicação: vale no lugar do que a tela mostrava.
  const [estimativaDoServidor, setEstimativaDoServidor] = useState<number | null>(null);
  const [erro, setErro] = useState<{ texto: string; lista?: string[]; campo?: string } | null>(null);
  const vigente = agente.versaoPublicada;
  // Sem o token do Uppchannel a resposta não é enviada. É só aviso: a publicação segue liberada (mesma leitura da etapa Habilidades).
  const semToken = useSemTokenUppchannel(agente.id);
  const formRef = useRef<HTMLFormElement>(null);

  const versao = useCarregar((s) => (aberto && vigente ? agentesApi.versao(agente.id, vigente.numero, s) : Promise.resolve(null)), [aberto, agente.id, vigente?.numero]);

  useEffect(() => {
    if (aberto) {
      // Primeira publicação: a nota já vem preenchida (a pessoa pode trocar). PROPOSTA de texto (aguarda aprovação do João).
      setNota(vigente ? '' : 'Primeira publicação');
      setErro(null);
      setConfirmouExcesso(false);
      setEstimativaDoServidor(null);
    }
  }, [aberto]);

  const nomes = useMemo(
    () => ({
      habilidades: Object.fromEntries(Object.entries(catalogoHabilidades).map(([k, v]) => [k, v.nome])),
      provedores: Object.fromEntries((provedores.dados ?? []).map((p) => [p.id, p.nome])),
      tons: Object.fromEntries(catalogoTons.map((t) => [t.chave, t.rotulo])),
    }),
    [catalogoHabilidades, provedores.dados, catalogoTons],
  );

  // O erro pode nascer fora da parte visivel do modal (celular): leva a vista ate ele e poe o foco no campo quando e de um campo.
  useEffect(() => {
    if (!erro || !formRef.current) return;
    if (erro.campo === 'nota' || erro.campo === 'confirmacao') {
      const alvo = formRef.current.querySelector<HTMLElement>(erro.campo === 'nota' ? 'textarea' : `#${ID_CONFIRMAR}`);
      alvo?.focus();
      alvo?.scrollIntoView({ block: 'center' });
    } else {
      formRef.current.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' });
    }
  }, [erro]);

  // Limite de consumo por mensagem. Em modo `sombra` (fase 1) nada é exigido: só o aviso. Em modo `ativo`, acima do limite exige a caixa marcada.
  const est = consumo.dados;
  const estimativa = estimativaDoServidor ?? est?.comAcoes.estimativa ?? 0;
  const exigeConfirmacao = est !== null && est.modo === 'ativo' && estimativa > est.limitePorMensagem;
  const acimaDoMaximo = est !== null && est.bloqueiaMaximo && estimativa > est.maximoAbsoluto;

  const diferencas = versao.dados ? diferencasLocais(versao.dados.config, config) : [];
  // Teto em modo sombra: o aviso de consumo não vai para o cliente (ver `consumoSemAlerta`).
  const avisos = (validacao?.etapas ?? []).flatMap((e) => e.pendencias).filter((p) => !p.bloqueia && !(est && consumoSemAlerta(est) && CODIGOS_AVISO_CONSUMO.includes(p.codigo)));
  // Sem webhook o agente não recebe conversa real: o modal não promete atendimento (o aviso do webhook, abaixo, diz o que falta).
  // PROPOSTA de texto para os dois casos sem webhook (aguarda aprovação do João).
  const semWebhook = !agente.canal.configurado;
  const descricaoModal = vigente
    ? semWebhook
      ? `Cria a versão ${vigente.numero + 1}. O agente só atende clientes reais depois que o webhook for gerado.`
      : `Cria a versão ${vigente.numero + 1}. Ela passa a atender os clientes nas próximas mensagens.`
    : semWebhook
      ? 'Esta é a primeira publicação. O agente só passa a atender clientes reais depois que o webhook for gerado.'
      : 'Esta é a primeira publicação. Depois dela o agente passa a atender clientes reais.';

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    const texto = nota.trim();
    if (!texto) {
      setErro({ texto: 'Escreva uma nota curta sobre esta publicação.', campo: 'nota' });
      return;
    }
    if (texto.length > NOTA_MAX) {
      setErro({ texto: `Use no máximo ${NOTA_MAX} caracteres na nota (agora são ${texto.length}).`, campo: 'nota' });
      return;
    }
    if (acimaDoMaximo) return;
    if (exigeConfirmacao && !confirmouExcesso) {
      setErro({ texto: 'Marque a confirmação do consumo para publicar.', campo: 'confirmacao' });
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await aoAguardarSalvamento();
      const r = await agentesApi.publicar(agente.id, texto, revisaoAtual(), exigeConfirmacao ? { confirmarExcesso: true, estimativaConfirmada: estimativa } : undefined);
      toast.sucesso(`Versão ${r.versao.numero} publicada. O agente já usa esta versão nas próximas mensagens.`);
      aoPublicado(r.versao.numero);
    } catch (err) {
      if (tratarErro(err)) return;
      if (err instanceof ErroApi && err.codigo === 'PUBLICACAO_BLOQUEADA') {
        const lista = (detalhesDe<{ pendencias?: Array<{ mensagem?: string }> }>(err)?.pendencias ?? []).map((p) => p.mensagem ?? '').filter(Boolean);
        setErro({ texto: err.message, lista });
      } else if (err instanceof ErroApi && (err.codigo === 'CONSUMO_CONFIRMACAO_NECESSARIA' || err.codigo === 'CONSUMO_ACIMA_DO_MAXIMO')) {
        // A estimativa mudou depois do que a tela mostrava (ou o máximo foi atingido): mostra os números novos e pede a confirmação de novo.
        const n = detalhesDe<{ estimativa?: number }>(err)?.estimativa;
        if (typeof n === 'number') setEstimativaDoServidor(n);
        setConfirmouExcesso(false);
        setErro({ texto: err.message });
      } else if (err instanceof ErroApi && err.codigo === 'DADOS_INVALIDOS') {
        setErro({ texto: err.campos.find((c) => c.campo === 'nota')?.mensagem ?? err.message, campo: 'nota' });
      } else {
        setErro({ texto: mensagemDeErro(err) });
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      bloqueado={salvando}
      tamanho="md"
      titulo="Publicar o agente"
      descricao={descricaoModal}
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form="form-publicar" carregando={salvando} textoCarregando="Publicando..." disabled={acimaDoMaximo}>
            {exigeConfirmacao ? 'Publicar mesmo assim' : 'Publicar'}
          </Botao>
        </>
      }
    >
      <form id="form-publicar" ref={formRef} onSubmit={publicar} noValidate className="u-stack">
        {erro && !erro.campo && (
          <Alerta tom="danger" titulo="Não foi possível publicar">
            {erro.texto}
            {erro.lista && erro.lista.length > 0 && (
              <ul className="u-agente-resumo__lista">
                {erro.lista.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            )}
          </Alerta>
        )}

        <section aria-labelledby="pub-mudancas">
          <h3 id="pub-mudancas" className="u-agente-grupo__titulo">{vigente ? `O que muda desde a versão ${vigente.numero}` : 'O que será publicado'}</h3>
          {!vigente ? (
            <p className="u-apoio">Toda a configuração atual do agente.</p>
          ) : versao.carregando ? (
            <div className="u-stack" role="status" aria-live="polite">
              <span className="u-sr-only">Comparando com a versão publicada</span>
              <Esqueleto /><Esqueleto largura="70%" />
            </div>
          ) : versao.erro ? (
            <Alerta tom="warning">Não foi possível comparar com a versão publicada. Você ainda pode publicar.</Alerta>
          ) : diferencas.length === 0 ? (
            <p className="u-apoio">{agente.promptDesatualizado ? 'Os seus campos não mudaram. As instruções do agente foram atualizadas pelo sistema e esta publicação as aplica.' : 'Nenhuma diferença nos campos que você pode ver. A mudança pode estar em campos definidos pela Upp ou nas bases de conhecimento.'}</p>
          ) : (
            <ul className="u-agente-diferencas">
              {diferencas.map((d) => (
                <li key={d.campo}>
                  <span className="u-agente-diferencas__campo">{ROTULO_CAMPO[d.campo] ?? d.campo}</span>
                  <span className="u-agente-diferencas__de"><span className="u-sr-only">Antes: </span>{descreverValor(d.campo, d.de, nomes)}</span>
                  <span className="u-agente-diferencas__para"><span className="u-sr-only">Agora: </span>{descreverValor(d.campo, d.para, nomes)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {semToken && (
          <Alerta tom="warning" titulo={TEXTOS_SEM_TOKEN.tituloPublicar} acao={<LinkTexto href="/integracao">{TEXTOS_SEM_TOKEN.link}</LinkTexto>}>
            {TEXTOS_SEM_TOKEN.corpo}
          </Alerta>
        )}
        {!agente.testeValido && (
          <Alerta tom="warning">Você ainda não testou esta configuração no chat de teste. Dá para publicar mesmo assim; se quiser, teste antes.</Alerta>
        )}
        {est && acimaDoMaximo && (
          <Alerta tom="danger" titulo="Este agente passa do máximo de consumo por mensagem">
            A estimativa é de cerca de {milhar(estimativa)} tokens por mensagem. O máximo é {milhar(est.maximoAbsoluto)}. Reduza as instruções, a base ou as ações para publicar.
          </Alerta>
        )}
        {est && exigeConfirmacao && !acimaDoMaximo && (
          <>
            <Alerta tom="warning" titulo="Este agente passa do limite de consumo por mensagem">
              <p>
                Estimativa: {milhar(estimativa)} tokens por mensagem. O limite é {milhar(est.limitePorMensagem)} ({milhar(estimativa - est.limitePorMensagem)} acima). Você pode publicar assim. Cada mensagem vai gastar mais tokens.
              </p>
            </Alerta>
            <div>
              <CaixaSelecao
                id={ID_CONFIRMAR}
                rotulo="Entendi que o consumo passa do limite e que o custo vai para a chave de IA da minha empresa."
                checked={confirmouExcesso}
                aria-invalid={erro?.campo === 'confirmacao' || undefined}
                aria-describedby={erro?.campo === 'confirmacao' ? `${ID_CONFIRMAR}-erro` : undefined}
                onChange={(e) => {
                  setConfirmouExcesso(e.target.checked);
                  if (e.target.checked && erro?.campo === 'confirmacao') setErro(null);
                }}
              />
              {erro?.campo === 'confirmacao' && (
                <p id={`${ID_CONFIRMAR}-erro`} className="u-error" aria-live="polite">
                  <Icone nome="erro" tamanho={16} />
                  <span>{erro.texto}</span>
                </p>
              )}
            </div>
          </>
        )}

        {avisos.length > 0 && (
          <Alerta tom="info" rotulo={avisos.length > 1 ? 'Avisos' : 'Aviso'} titulo={avisos.length > 1 ? 'Não impedem a publicação' : 'Não impede a publicação'}>
            <ul className="u-agente-resumo__lista">
              {avisos.map((p, i) => (
                <li key={i}>{p.mensagem}</li>
              ))}
            </ul>
          </Alerta>
        )}

        <Campo rotulo="Nota da publicação" obrigatorio erro={erro?.campo === 'nota' ? erro.texto : undefined} contador={{ atual: nota.length, max: NOTA_MAX }} ajuda="Conte em uma frase o que mudou. Ela aparece no histórico de versões.">
          <AreaTexto rows={3} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: Ajustei o horário e o comportamento" />
        </Campo>
      </form>
    </Modal>
  );
}
