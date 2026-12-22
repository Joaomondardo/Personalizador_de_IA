'use client';

import { useEffect, useRef, useState } from 'react';
import { Alerta, AreaTexto, Botao, Campo, LinkTexto, Modal, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { detalhesDe } from '../../../../_api/agentes-http';
import type { DetalhesRegrasEmConflito, IdEtapa } from '../../../../_api/agentes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { useEditor } from '../_editor/contexto';
import type { ItemAviso } from '../_editor/esteira';
import { AvisoAlteracoesDoCliente } from './AvisoAlteracoesDoCliente';
import { RevisaoFinal, impedePublicar } from './RevisaoFinal';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { TEXTOS_SEM_TOKEN, textoDoToken, useSemTokenUppchannel } from '../../_componentes/usarSemTokenUppchannel';

const NOTA_MAX = 280;

// DEV-364, textos da checagem de conflito entre as regras (aprovados pelo João, 21/12; especificação, seção 7).
const TEXTOS_CONFLITO = {
  titulo: 'Revise estas regras antes de publicar',
  abertura: 'Encontramos regras que podem se contradizer.',
  bloco: 'O que pode estar em conflito',
  voltar: 'Voltar e ajustar',
  mesmoAssim: 'Publicar mesmo assim',
  rodape: 'Ao publicar mesmo assim, o agente pode responder de forma contraditória. A confirmação fica registrada.',
  conferindo: 'Conferindo as regras…',
  naoRodou: 'Publicado. Não conseguimos conferir as regras desta vez.',
} as const;

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  aoAguardarSalvamento: () => Promise<void>;
  /** Revisao do rascunho no editor: so vale para publicar quando a revisao final nao carregou (ela traz a dela). */
  revisaoAtual: () => number;
  aoPublicado: (numero: number) => void;
  /** Campos recomendados que ficaram vazios (esteira, seção 1.4): "Você seguiu sem". Não impedem a publicação. */
  seguiuSem?: ItemAviso[];
  aoIrParaEtapa?: (id: IdEtapa) => void;
}

/** Publicacao: revisao final por etapa (`RevisaoFinal`), avisos e a nota obrigatoria. */
export function ModalPublicar({ aberto, aoFechar, aoAguardarSalvamento, revisaoAtual, aoPublicado, seguiuSem = [], aoIrParaEtapa }: Props) {
  const { agente, config, validacao } = useEditor();
  const { tratarErro } = useSessao();
  const { api, rotaIntegracao, empresa } = useAmbienteAgentes();
  const toast = useToast();
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<{ texto: string; lista?: string[]; campo?: string } | null>(null);
  // Resposta 409 REGRAS_EM_CONFLITO: troca o conteúdo do modal pelo aviso. Só ela libera "Publicar mesmo assim" (nunca o erro de pendência).
  const [conflito, setConflito] = useState<DetalhesRegrasEmConflito | null>(null);
  const vigente = agente.versaoPublicada;
  // Sem o token do Uppchannel a resposta não é enviada. É só aviso: a publicação segue liberada (mesma leitura da etapa Habilidades).
  const semToken = useSemTokenUppchannel(agente.id);
  const formRef = useRef<HTMLFormElement>(null);

  // Lida a cada abertura e só depois de o salvamento automático terminar: a revisão nunca mostra um rascunho velho.
  const revisao = useCarregar(
    async (s) => {
      if (!aberto) return null;
      await aoAguardarSalvamento();
      return api.revisaoFinal(agente.id, s);
    },
    [aberto, agente.id],
  );
  const lendoRevisao = !revisao.dados && !revisao.erro;

  useEffect(() => {
    if (aberto) {
      // Primeira publicação: a nota já vem preenchida (a pessoa pode trocar). Texto aprovado pelo João em 21/12.
      setNota(vigente ? '' : 'Primeira publicação');
      setErro(null);
      setConflito(null);
    }
  }, [aberto]);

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

  // A mensagem da API fala com o cliente: a de falta de ligação ganha os termos técnicos para a Upp, e a do teto (em tokens) é só dela.
  const avisos = (validacao?.etapas ?? [])
    .flatMap((e) => e.pendencias)
    .filter((p) => !p.bloqueia && (empresa || p.codigo !== 'TETO_TOKENS_BAIXO'))
    .map((p) => (empresa && p.codigo === 'SEM_CANAL' ? { ...p, mensagem: 'O endereço do webhook ainda não foi gerado: o agente só responderá conversas reais depois disso.' } : p));
  // Sem webhook o agente não recebe conversa real: o modal não promete atendimento (o aviso do webhook, abaixo, diz o que falta).
  const semWebhook = !agente.canal.configurado;
  const depoisDeLigar = empresa ? 'depois que o webhook for gerado.' : 'depois que for ligado ao Uppchannel.';
  const descricaoModal = vigente
    ? semWebhook
      ? `Cria a versão ${vigente.numero + 1}. O agente só atende clientes reais ${depoisDeLigar}`
      : `Cria a versão ${vigente.numero + 1}. Ela passa a atender os clientes nas próximas mensagens.`
    : semWebhook
      ? `Esta é a primeira publicação. O agente só passa a atender clientes reais ${depoisDeLigar}`
      : 'Esta é a primeira publicação. Depois dela o agente passa a atender clientes reais.';

  /** Texto da regra apontada, quando a posição ainda existe no rascunho que a tela mostra. */
  const textoDoItem = (lista: string, indice?: number): string | null => {
    if (indice === undefined) return null;
    const chave = lista.replace('regras.', '') as 'cliente' | 'temasEvitar' | 'informacoesMencionar';
    const texto = config.regras?.[chave]?.[indice];
    return typeof texto === 'string' && texto.trim() ? texto.trim() : null;
  };

  function publicarSemRevisar(e: React.FormEvent) {
    e.preventDefault();
    void publicar(false);
  }

  async function publicar(confirmarConflito: boolean) {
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
      const r = await api.publicar(agente.id, texto, revisao.dados?.rascunhoRevisao ?? revisaoAtual(), confirmarConflito && conflito ? { confirmar: true, assinatura: conflito.assinatura } : undefined);
      if (r.checagem === 'nao_rodou') toast.info(TEXTOS_CONFLITO.naoRodou);
      else toast.sucesso(`Versão ${r.versao.numero} publicada. O agente já usa esta versão nas próximas mensagens.`);
      aoPublicado(r.versao.numero);
    } catch (err) {
      if (tratarErro(err)) return;
      if (err instanceof ErroApi && err.codigo === 'REGRAS_EM_CONFLITO' && detalhesDe<DetalhesRegrasEmConflito>(err)?.assinatura) {
        setConflito(detalhesDe<DetalhesRegrasEmConflito>(err) ?? null);
      } else if (err instanceof ErroApi && err.codigo === 'PUBLICACAO_BLOQUEADA') {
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
      titulo={conflito ? TEXTOS_CONFLITO.titulo : empresa ? `Publicar no cliente ${empresa.nome}?` : 'Publicar o agente'}
      descricao={conflito ? TEXTOS_CONFLITO.abertura : descricaoModal}
      rodape={
        conflito ? (
          // Troca os botões (não soma): "Publicar mesmo assim" só existe depois do 409 e nunca aparece com pendência bloqueante.
          <>
            <Botao
              variante="secondary"
              onClick={() => {
                aoFechar();
                aoIrParaEtapa?.('regras');
              }}
              disabled={salvando}
            >
              {TEXTOS_CONFLITO.voltar}
            </Botao>
            <Botao variante="destructive" onClick={() => void publicar(true)} carregando={salvando} textoCarregando="Publicando...">
              {TEXTOS_CONFLITO.mesmoAssim}
            </Botao>
          </>
        ) : (
          <>
            <Botao variante="secondary" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
            <Botao type="submit" form="form-publicar" carregando={salvando} textoCarregando={revisao.dados?.confereRegras ? TEXTOS_CONFLITO.conferindo : 'Publicando...'} disabled={lendoRevisao || (revisao.dados !== null && impedePublicar(revisao.dados))}>
              Publicar
            </Botao>
          </>
        )
      }
    >
      {conflito && (
        <div className="u-stack">
          {erro && !erro.campo && <Alerta tom="danger" titulo="Não foi possível publicar">{erro.texto}</Alerta>}
          <section aria-labelledby="pub-conflito">
            <h3 id="pub-conflito" className="u-agente-grupo__titulo">{TEXTOS_CONFLITO.bloco}</h3>
            <ul className="u-agente-resumo__lista">
              {conflito.conflitos.map((c, i) => (
                <li key={i}>
                  {/* A frase da IA é texto puro: nunca vira HTML. */}
                  <p>{c.frase}</p>
                  <ul className="u-agente-resumo__lista">
                    {c.itens.map((item, j) => {
                      const texto = textoDoItem(item.lista, item.indice);
                      return (
                        <li key={j}>
                          <strong>{item.rotulo}</strong>
                          {texto ? `: ${texto}` : item.indice !== undefined ? ` (item ${item.indice + 1})` : ''}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
          <p className="u-apoio">{TEXTOS_CONFLITO.rodape}</p>
        </div>
      )}
      {/* Sem `u-stack` no conflito: o `display: flex` dela venceria o `hidden`, e a revisão apareceria embaixo do aviso. */}
      <form id="form-publicar" ref={formRef} onSubmit={publicarSemRevisar} noValidate className={conflito ? undefined : 'u-stack'} hidden={conflito !== null}>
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

        <AvisoAlteracoesDoCliente mostrar={(revisao.dados ?? agente).alteracoesDoClienteNaoPublicadas} />
        <RevisaoFinal revisao={revisao.dados} falhou={Boolean(revisao.erro)} promptDesatualizado={Boolean(agente.promptDesatualizado)} aoEditar={aoIrParaEtapa} />

        {semToken && (
          <Alerta tom="warning" titulo={TEXTOS_SEM_TOKEN.tituloPublicar} acao={rotaIntegracao ? <LinkTexto href={rotaIntegracao}>{TEXTOS_SEM_TOKEN.link}</LinkTexto> : undefined}>
            {textoDoToken(TEXTOS_SEM_TOKEN.corpo, empresa !== null)}
          </Alerta>
        )}
        {seguiuSem.length > 0 && (
          // Esteira por agente, seção 1.4 (texto do Ruda, aprovado pelo João em 21/12): o que ficou vazio e o risco. Não impede publicar.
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
          // Na Área da Upp ainda não há chat de teste (entrega 6 do DEV-361). Texto aprovado pelo João em 21/12.
          <Alerta tom="warning">{empresa ? 'Esta configuração ainda não foi testada no chat de teste. Dá para publicar mesmo assim.' : 'Você ainda não testou esta configuração no chat de teste. Dá para publicar mesmo assim; se quiser, teste antes.'}</Alerta>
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

        <Campo rotulo="Nota da publicação" obrigatorio erro={erro?.campo === 'nota' ? erro.texto : undefined} contador={{ atual: nota.length, max: NOTA_MAX }} ajuda={`Conte em uma frase o que mudou. Ela aparece no histórico de versões.${empresa ? ' O cliente lê esta nota. Não escreva nomes da equipe.' : ''}`}>
          <AreaTexto rows={3} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: Ajustei o horário e o objetivo" />
        </Campo>
      </form>
    </Modal>
  );
}
