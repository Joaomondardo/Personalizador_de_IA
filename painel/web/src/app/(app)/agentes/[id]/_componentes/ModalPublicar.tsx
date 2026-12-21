'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Alerta, AreaTexto, Botao, Campo, Esqueleto, LinkTexto, Modal, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { detalhesDe } from '../../../../_api/agentes-http';
import { agentesApi, type IdEtapa } from '../../../../_api/agentes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { ROTULO_CAMPO, descreverValor, diferencasLocais } from '../_editor/vocabulario';
import { useEditor } from '../_editor/contexto';
import type { ItemAviso } from '../_editor/esteira';
import { TEXTOS_SEM_TOKEN, useSemTokenUppchannel } from '../../_componentes/usarSemTokenUppchannel';

const NOTA_MAX = 280;

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  aoAguardarSalvamento: () => Promise<void>;
  /** Revisao do rascunho que a tela mostra: o servidor recusa a publicacao se ela ja mudou. */
  revisaoAtual: () => number;
  aoPublicado: (numero: number) => void;
  /** Campos recomendados que ficaram vazios (esteira, seção 1.4): "Você seguiu sem". Não impedem a publicação. */
  seguiuSem?: ItemAviso[];
  aoIrParaEtapa?: (id: IdEtapa) => void;
}

/** Publicacao: resumo do que muda desde a versao vigente, pendencias e a nota obrigatoria. */
export function ModalPublicar({ aberto, aoFechar, aoAguardarSalvamento, revisaoAtual, aoPublicado, seguiuSem = [], aoIrParaEtapa }: Props) {
  const { agente, config, validacao, catalogoHabilidades, catalogoTons, provedores } = useEditor();
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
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
    if (erro.campo === 'nota') {
      const alvo = formRef.current.querySelector<HTMLElement>('textarea');
      alvo?.focus();
      alvo?.scrollIntoView({ block: 'center' });
    } else {
      formRef.current.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' });
    }
  }, [erro]);

  const diferencas = versao.dados ? diferencasLocais(versao.dados.config, config) : [];
  const avisos = (validacao?.etapas ?? []).flatMap((e) => e.pendencias).filter((p) => !p.bloqueia);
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
    setSalvando(true);
    setErro(null);
    try {
      await aoAguardarSalvamento();
      const r = await agentesApi.publicar(agente.id, texto, revisaoAtual());
      toast.sucesso(`Versão ${r.versao.numero} publicada. O agente já usa esta versão nas próximas mensagens.`);
      aoPublicado(r.versao.numero);
    } catch (err) {
      if (tratarErro(err)) return;
      if (err instanceof ErroApi && err.codigo === 'PUBLICACAO_BLOQUEADA') {
        const lista = (detalhesDe<{ pendencias?: Array<{ mensagem?: string }> }>(err)?.pendencias ?? []).map((p) => p.mensagem ?? '').filter(Boolean);
        setErro({ texto: err.message, lista });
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
          <Botao type="submit" form="form-publicar" carregando={salvando} textoCarregando="Publicando...">
            Publicar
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
        {seguiuSem.length > 0 && (
          // Esteira por agente, seção 1.4 (PROPOSTA de texto do Ruda, 20/12): o que ficou vazio e o risco. Não impede publicar.
          <Alerta tom="warning" titulo="Você seguiu sem">
            <ul className="u-agente-resumo__lista u-esteira-seguiu">
              {seguiuSem.map((i) => (
                <li key={i.chave}>
                  <span>
                    <strong>{i.rotulo}:</strong> {i.risco}
                  </span>{' '}
                  {i.link ? (
                    <LinkTexto href={i.link.href}>{i.link.rotulo}</LinkTexto>
                  ) : aoIrParaEtapa ? (
                    <button type="button" className="u-link u-link--botao" onClick={() => aoIrParaEtapa(i.etapa)} aria-label={`Preencher agora: ${i.rotulo}`}>
                      Preencher agora
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </Alerta>
        )}
        {!agente.testeValido && (
          <Alerta tom="warning">Você ainda não testou esta configuração no chat de teste. Dá para publicar mesmo assim; se quiser, teste antes.</Alerta>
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
          <AreaTexto rows={3} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: Ajustei o horário e o objetivo" />
        </Campo>
      </form>
    </Modal>
  );
}
