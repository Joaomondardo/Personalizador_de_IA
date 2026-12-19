'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alerta, Botao, BotaoLink, CabecalhoPagina, Campo, EsqueletoPagina, EstadoErro, EstadoVazio, Gaveta, Icone, ModalConfirmacao, Pagina, Select, Selo, useToast } from '@/componentes';
import { useSobreposicao } from '@/componentes/foco';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { formatarData } from '@/lib/formatar';
import { abrirTempoRealSeguro } from '@/lib/tempoRealSeguro';
import { useCarregar } from '@/lib/usarCarregar';
import { useLarguraConteudo, useMedia } from '@/lib/usarMedia';
import { agentesApi, type DetalheAgente, type IdEtapa } from '../../../_api/agentes';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { GuiaRapido } from '../../../_componentes/Guias';
import { etapasDoGuia } from '../../../_guias/etapas';
import { TAREFAS_CLIENTE } from '../../../_guias/tarefas';
import { TEXTOS_GUIA } from '../../../_guias/textos';
import { MenuAcoes, type AcaoMenu } from '../_componentes/MenuAcoes';
import { ModalDuplicar } from '../_componentes/ModalDuplicar';
import { SeloEstado } from '../_componentes/SeloEstado';
import { CODIGOS_AVISO_CONSUMO, IndicadorConsumo, SeloConsumo } from './_componentes/IndicadorConsumo';
import { ModalPublicar } from './_componentes/ModalPublicar';
import { PainelTeste } from './_componentes/PainelTeste';
import { EtapaConhecimento } from './_editor/EtapaConhecimento';
import { EtapaHabilidades } from './_editor/EtapaHabilidades';
import { irParaBloco } from './_editor/AcoesHabilidades';
import { lerTodosDestinos } from './_editor/acoes';
import { EtapaRegras } from './_editor/EtapaRegras';
import { SobreAEmpresa } from './_editor/SobreAEmpresa';
import { AvisoEmpresaNaoPublicada } from './_editor/AvisoEmpresaNaoPublicada';
import { AvisoSemTokenUppchannel } from './_editor/AvisoSemTokenUppchannel';
import { EtapaIdentidade, EtapaTom } from './_editor/EtapasTexto';
import { EtapaQuem } from './_editor/EtapaQuem';
import { EtapaFormatacao } from './_editor/EtapaFormatacao';
import { LIMITE_FIXO_TEXTO } from './_editor/troca-tom';
import { segundosDoEnvio } from '../../../_api/formatacao';
import { ETAPAS, LIMITE_PADRAO, etapaDaTela, etapaVisivel, nivelDoCampo } from './_editor/vocabulario';
import { ProvedorEditor, type ContextoEditor } from './_editor/contexto';
import { useRascunho, type EstadoSalvamento } from './_editor/useRascunho';

function horaCurta(d: Date): string {
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function IndicadorSalvamento({ estado, salvoEm, aoTentarDeNovo, mostrarTentar, ativo }: { estado: EstadoSalvamento; salvoEm: Date | null; aoTentarDeNovo: () => void; mostrarTentar: boolean; ativo: boolean }) {
  let conteudo: React.ReactNode = null;
  if (!ativo) conteudo = null;
  else if (estado === 'pendente') conteudo = <>Alterações a salvar...</>;
  else if (estado === 'salvando') conteudo = <><span className="u-spinner" aria-hidden="true" />Salvando...</>;
  else if (estado === 'salvo' && salvoEm) conteudo = <><Icone nome="sucesso" />Salvo às {horaCurta(salvoEm)}</>;
  else if (estado === 'erro')
    conteudo = (
      <>
        <Icone nome="erro" />
        Erro ao salvar
        {mostrarTentar && (
          <button type="button" className="u-link" onClick={aoTentarDeNovo}>
            Tentar de novo
          </button>
        )}
      </>
    );
  else if (salvoEm === null && estado === 'ocioso') conteudo = <>As alterações são salvas automaticamente.</>;
  // A regiao viva fica sempre no DOM (leitor de tela); o selo so aparece quando ha o que dizer.
  return (
    <p className="u-editor__salvo" aria-live="polite" role="status">
      {conteudo && <span className={estado === 'erro' ? 'u-badge u-badge--danger' : 'u-badge u-badge--neutral'}>{conteudo}</span>}
    </p>
  );
}

function TesteTelaCheia({ aoFechar, children }: { aoFechar: () => void; children: React.ReactNode }) {
  const raiz = useRef<HTMLDivElement>(null);
  useSobreposicao(true, aoFechar, raiz);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div ref={raiz} className="u-teste-tela" role="dialog" aria-modal="true" aria-label="Testar o agente" tabIndex={-1}>
      {children}
    </div>,
    document.body,
  );
}

export function ConteudoEditorAgente() {
  const { id } = useParams<{ id: string }>();
  const { sessao } = useSessao();
  const carga = useCarregar((s) => agentesApi.obter(id, s), [id, sessao.conta.id]);

  if (carga.carregando) return <EsqueletoPagina rotulo="Carregando o agente" />;
  if (carga.erro || !carga.dados) {
    const e = carga.erro;
    const naoExiste = e instanceof ErroApi && (e.status === 404 || e.codigo === 'AGENTE_NAO_ENCONTRADO');
    return (
      <Pagina>
        {naoExiste ? (
          <EstadoVazio icone="agente" titulo="Agente não encontrado" descricao="Ele pode ter sido removido, ser de outra empresa ou o endereço está incorreto." acao={<BotaoLink href="/agentes" variante="outline-primary">Voltar para os agentes</BotaoLink>} />
        ) : (
          <EstadoErro aoTentarDeNovo={carga.recarregar} mensagem="Não foi possível carregar este agente. Verifique sua conexão e tente de novo." />
        )}
      </Pagina>
    );
  }
  return <Editor key={id} agenteId={id} agente={carga.dados} carga={carga} />;
}

function Editor({ agenteId, agente, carga }: { agenteId: string; agente: DetalheAgente; carga: ReturnType<typeof useCarregar<DetalheAgente>> }) {
  const router = useRouter();
  const toast = useToast();
  const { sessao, tratarErro, marcarExpirada } = useSessao();
  const empresaId = sessao.conta.id;

  // ----- apoios -----
  const validacaoCarga = useCarregar((s) => agentesApi.validacao(agenteId, s), [agenteId]);
  // Estimativa de consumo por mensagem: recalculada depois de cada salvamento (junto da validação). Falha não atrapalha a edição.
  const consumoCarga = useCarregar((s) => agentesApi.estimarConsumo(agenteId, s).catch((e: unknown) => { if (e instanceof DOMException) throw e; return null; }), [agenteId]);
  const provedoresCarga = useCarregar((s) => agentesApi.provedores(s), [empresaId]);
  const perfisCarga = useCarregar((s) => agentesApi.perfisDisponiveis(s), [empresaId]);

  const recarregarDetalheRef = useRef(carga.recarregarSilencioso);
  recarregarDetalheRef.current = carga.recarregarSilencioso;
  const recarregarValidacaoRef = useRef(validacaoCarga.recarregarSilencioso);
  recarregarValidacaoRef.current = validacaoCarga.recarregarSilencioso;
  const recarregarConsumoRef = useRef(consumoCarga.recarregarSilencioso);
  recarregarConsumoRef.current = consumoCarga.recarregarSilencioso;
  const atraso = useRef<number | undefined>(undefined);
  const atualizarEstado = useCallback(() => {
    window.clearTimeout(atraso.current);
    atraso.current = window.setTimeout(() => {
      recarregarDetalheRef.current();
      recarregarValidacaoRef.current();
      recarregarConsumoRef.current();
    }, 400);
  }, []);
  useEffect(() => () => window.clearTimeout(atraso.current), []);

  const rascunho = useRascunho({ agenteId, inicial: agente, aoSalvo: atualizarEstado });

  // Recarregar depois de conflito: adota o que o servidor tem.
  const dadosAntes = useRef<DetalheAgente | null>(null);
  const aguardandoRecarga = useRef(false);
  useEffect(() => {
    if (aguardandoRecarga.current && carga.dados && carga.dados !== dadosAntes.current) {
      aguardandoRecarga.current = false;
      rascunho.aplicar(carga.dados);
      validacaoCarga.recarregarSilencioso();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carga.dados]);
  function recarregarAgente() {
    dadosAntes.current = carga.dados;
    aguardandoRecarga.current = true;
    carga.recarregar();
  }

  // Alerta de base (SSE): a base do agente mudou ou foi arquivada.
  useEffect(() => {
    const fechar = abrirTempoRealSeguro(
      {
        'agente.alerta_base': (d) => {
          if (d.agenteId === agenteId) atualizarEstado();
        },
      },
      marcarExpirada,
    );
    return fechar;
  }, [agenteId, atualizarEstado, marcarExpirada]);

  // ----- permissoes e contexto -----
  const arquivado = agente.estado === 'ARQUIVADO';
  const podeEditar = agente.permissoes.editar && !arquivado;
  const perfil = agente.perfil;
  const catalogoHabilidades = useMemo(() => {
    const doPerfil = perfisCarga.dados?.itens.find((p) => p.id === perfil.id);
    // A conta cliente recebe a lista de habilidades liberadas, com nome e descricao.
    if (Array.isArray(doPerfil?.habilidades)) return Object.fromEntries(doPerfil.habilidades.map((h) => [h.chave, { nome: h.nome, descricao: h.descricao, tipo: h.tipo }]));
    return {} as Record<string, { nome: string; descricao: string; tipo: string }>;
  }, [perfisCarga.dados, perfil.id]);

  const salvarVinculos = useCallback(
    async (vinculos: Array<{ baseId: string; revisaoId?: string }>) => {
      const novo = await rascunho.salvarConhecimento(vinculos);
      carga.setDados(novo);
      recarregarValidacaoRef.current();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rascunho.salvarConhecimento, carga.setDados],
  );

  const contexto: ContextoEditor = {
    agente,
    config: rascunho.config,
    alterar: rascunho.alterar,
    alterarVarios: rascunho.alterarVarios,
    errosCampo: rascunho.errosCampo,
    podeEditar,
    nivel: (campo) => nivelDoCampo(perfil, campo),
    limite: (campo) => LIMITE_FIXO_TEXTO[campo] ?? perfil.limites[campo] ?? LIMITE_PADRAO[campo],
    pendenciaDoCampo: (campo) => agente.pendencias.find((p) => p.campo === campo)?.mensagem,
    provedores: { dados: provedoresCarga.dados?.itens ?? null, carregando: provedoresCarga.carregando, erro: Boolean(provedoresCarga.erro), recarregar: provedoresCarga.recarregar },
    validacao: validacaoCarga.dados,
    consumo: { dados: consumoCarga.dados, carregando: consumoCarga.carregando, recarregando: consumoCarga.recarregando, recarregar: consumoCarga.recarregar },
    catalogoConduta: agente.catalogoConduta ?? [],
    catalogoTons: agente.catalogoTons ?? [],
    catalogoHabilidades,
    conhecimento: agente.conhecimento,
    salvarVinculos,
    irParaEtapa: (id) => setEtapaId(id),
  };

  // ----- etapas -----
  const etapas = ETAPAS.filter((e) => etapaVisivel(e, perfil, agente.conhecimento !== null));
  const [etapaId, setEtapaIdBruto] = useState<IdEtapa>(etapas[0]?.id ?? 'empresa');
  // Etapa 'ia' (antiga) cai na etapa unida "IA e formatacao".
  const setEtapaId = useCallback((id: string) => setEtapaIdBruto(etapaDaTela(id)), []);
  const indice = Math.max(0, etapas.findIndex((e) => e.id === etapaId));
  const etapa = etapas[indice] ?? etapas[0];
  const tituloEtapa = useRef<HTMLHeadingElement>(null);
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    tituloEtapa.current?.focus();
  }, [etapaId]);

  const pendenciasPorEtapa = useMemo(() => {
    const mapa = new Map<IdEtapa, number>();
    // A API separa 'respostas' e 'ia'; na tela sao uma etapa so, com a soma das pendencias.
    for (const e of validacaoCarga.dados?.etapas ?? []) {
      const id = etapaDaTela(e.id);
      mapa.set(id, (mapa.get(id) ?? 0) + e.pendencias.filter((p) => p.bloqueia).length);
    }
    return mapa;
  }, [validacaoCarga.dados]);

  // ----- teste -----
  // Agente arquivado e somente leitura: sem botao nem painel de teste.
  const podeUsarTeste = !arquivado;
  // Mesmo limite do CSS (@container conteudo (min-width: 70rem)): a largura que importa e a que sobra ao lado da barra lateral.
  const largo = useLarguraConteudo(1120);
  // Celular: abaixo do limite em que as etapas viram lista ao lado (45rem no CSS). Comeca falso, como `useMedia`.
  const estreita = useMedia('(max-width: 719px)');
  const [testeEscolha, setTesteEscolha] = useState<boolean | null>(null);
  const mostrarDock = podeUsarTeste && largo && (testeEscolha ?? true);
  const mostrarTela = podeUsarTeste && !largo && testeEscolha === true;
  const alternarTeste = () => setTesteEscolha(largo ? !(testeEscolha ?? true) : !(testeEscolha === true));

  const aoTesteMudou = useCallback(() => {
    recarregarDetalheRef.current();
    recarregarValidacaoRef.current();
  }, []);
  // Cada pendencia que bloqueia o teste leva a etapa onde se resolve (a de /validation, na forma da tela), para o botao "Ir para a etapa".
  const motivosBloqueio = useMemo(
    () => {
      const todos = (validacaoCarga.dados?.etapas ?? []).flatMap((e) => e.pendencias.filter((p) => p.bloqueia === 'teste_e_publicacao').map((p) => ({ mensagem: p.mensagem, etapa: etapaDaTela(e.id) })));
      return todos.filter((m, i) => todos.findIndex((x) => x.mensagem === m.mensagem && x.etapa === m.etapa) === i);
    },
    [validacaoCarga.dados],
  );
  /** Abre o teste (ao lado, ou em tela cheia na tela estreita) e leva o foco para a caixa de mensagem. */
  const abrirTeste = () => {
    setTesteEscolha(true);
    window.setTimeout(() => document.getElementById(`teste-msg-${agenteId}`)?.focus(), 100);
  };

  const painelTeste = (aoFechar?: () => void) => (
    <PainelTeste
      agenteId={agenteId}
      podeTestar={validacaoCarga.dados ? validacaoCarga.dados.podeTestar : true}
      motivosBloqueio={motivosBloqueio}
      podeEnviar={podeUsarTeste}
      testeValido={agente.testeValido}
      aoAguardarSalvamento={rascunho.descarregar}
      aoTesteMudou={aoTesteMudou}
      atrasoDigitacao={segundosDoEnvio(rascunho.config.ia?.envio)}
      destinos={lerTodosDestinos(rascunho.config.habilidades?.acoes)}
      etapas={etapas.map((e) => ({ id: e.id, curto: e.curto }))}
      aoIrParaEtapa={(id) => {
        // Na tela estreita o teste cobre o editor: fecha para a etapa aparecer.
        if (!largo) setTesteEscolha(false);
        setEtapaId(id);
      }}
      aoFechar={aoFechar}
    />
  );

  // ----- publicar e menu -----
  const [publicando, setPublicando] = useState(false);
  const [duplicando, setDuplicando] = useState(false);
  const [arquivando, setArquivando] = useState(false);
  const [guiaAberto, setGuiaAberto] = useState(false);
  const [acaoCarregando, setAcaoCarregando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  const v = validacaoCarga.dados;
  // A API ainda devolve a etapa `revisao` em /validation: suas pendencias (ex.: canal nao definido) nao tem tela propria.
  const etapasComPendencia = etapas.filter((e) => (pendenciasPorEtapa.get(e.id) ?? 0) > 0);
  const pendenciasGerais = v?.etapas.find((e) => e.id === 'revisao')?.pendencias ?? [];
  // O que bloqueia numa etapa que esta conta nao ve (ex.: "IA e formatacao" para o cliente) tambem aparece aqui, uma vez cada mensagem.
  const semTela = (v?.etapas ?? []).filter((e) => e.id !== 'revisao' && !etapas.some((x) => x.id === etapaDaTela(e.id))).flatMap((e) => e.pendencias);
  const bloqueantesGerais = [...pendenciasGerais, ...semTela].filter((p, i, todas) => p.bloqueia && todas.findIndex((x) => x.mensagem === p.mensagem) === i);
  // O webhook e o consumo ja estao no bloco "Consumo e webhook": os avisos gerais que dizem o mesmo nao se repetem.
  const avisosGerais = pendenciasGerais.filter((p) => !p.bloqueia && p.codigo !== 'SEM_CANAL' && !(consumoCarga.dados && CODIGOS_AVISO_CONSUMO.includes(p.codigo)));
  let motivoPublicar: string | null = null;
  if (arquivado) motivoPublicar = 'Restaure o agente para poder publicar.';
  else if (rascunho.conflito) motivoPublicar = 'Recarregue o agente para continuar.';
  else if (Object.keys(rascunho.errosCampo).length > 0) motivoPublicar = 'Corrija os campos destacados no formulário.';
  else if (rascunho.haNaoSalvo) motivoPublicar = 'Aguarde o salvamento terminar.';
  else if (!v) motivoPublicar = 'Conferindo o agente...';
  else if (!v.podePublicar) motivoPublicar = etapasComPendencia.length > 0 ? `Resolva as pendências antes de publicar (${etapasComPendencia.map((e) => e.curto).join(', ')}).` : 'Resolva as pendências antes de publicar.';
  else if (agente.estado === 'PUBLICADO' && !agente.alteracoesPendentes && !agente.promptDesatualizado) motivoPublicar = 'Não há alterações para publicar.';

  async function alternarArquivamento() {
    setAcaoCarregando(true);
    setErroAcao(null);
    try {
      if (arquivado) {
        const novo = await agentesApi.restaurar(agenteId);
        carga.setDados(novo);
        toast.sucesso('Agente restaurado. Ele voltou a ocupar uma vaga.');
      } else {
        await rascunho.descarregar();
        const novo = await agentesApi.arquivar(agenteId);
        carga.setDados(novo);
        toast.sucesso('Agente arquivado. O histórico foi preservado e a vaga foi liberada.');
      }
      setArquivando(false);
      recarregarValidacaoRef.current();
    } catch (e) {
      if (!tratarErro(e)) setErroAcao(mensagemDeErro(e));
    } finally {
      setAcaoCarregando(false);
    }
  }

  const acoesMenu: AcaoMenu[] = [
    ...(agente.permissoes.editar && !arquivado ? [{ rotulo: 'Duplicar', icone: 'copiar' as const, aoClicar: () => setDuplicando(true) }] : []),
    { rotulo: 'Histórico de versões', icone: 'relogio' as const, href: `/agentes/${agenteId}/versoes` },
    ...(agente.permissoes.arquivar && !arquivado ? [{ rotulo: 'Arquivar', icone: 'caixa' as const, perigo: true, aoClicar: () => { setErroAcao(null); setArquivando(true); } }] : []),
    ...(agente.permissoes.restaurar && arquivado ? [{ rotulo: 'Restaurar', icone: 'recarregar' as const, aoClicar: () => { setErroAcao(null); setArquivando(true); } }] : []),
  ];

  const nomeExibido = rascunho.config.identidade?.nome?.trim() || agente.nome;

  // Consumo e webhook: um bloco so, recolhido, com a situacao de cada um no resumo. Na tela larga fica acima das etapas; na estreita
  // (celular) vai para depois do cartao da etapa, para o conteudo da etapa aparecer sem rolar. O titulo "Consumo e webhook" e PROPOSTA de texto
  // (aguarda aprovacao do Joao); os demais textos do bloco ja existiam.
  const blocoConsumoWebhook = arquivado ? null : (
    <details className="u-editor__resumo">
      <summary>
        <span className="u-editor__resumo-titulo">Consumo e webhook</span>
        <SeloConsumo />
        {agente.canal.configurado ? <Selo status="concluido">Webhook ativo</Selo> : <Selo status="pendente">Webhook ainda não gerado</Selo>}
        <Icone nome="chevron-baixo" />
      </summary>
      <div className="u-stack u-editor__resumo-corpo">
        {/* Publicado sem webhook: o alerta fica FORA do bloco (acima), para aparecer sem abrir. Aqui, só antes da primeira publicação. */}
        {!agente.canal.configurado && !agente.versaoPublicada && (
          <Alerta tom="info" semAnuncio acao={<BotaoLink href="/agentes" variante="outline-primary" tamanho="sm">Ir para a lista de agentes</BotaoLink>}>
            Falta gerar o endereço do webhook, que é por onde o Uppchannel envia as mensagens ao agente. Na lista de agentes, abra o menu &ldquo;...&rdquo; do cartão deste agente e escolha &ldquo;Webhook&rdquo;.
          </Alerta>
        )}
        <IndicadorConsumo />
      </div>
    </details>
  );
  const paginaDoTeste = mostrarDock;

  return (
    <ProvedorEditor valor={contexto}>
      <Pagina larga>
        <Link href="/agentes" className="u-link u-voltar"><Icone nome="chevron-esquerda" />Agentes</Link>
        <CabecalhoPagina
          titulo={nomeExibido}
          descricao={`Perfil: ${perfil.nome}`}
          acoesSecundarias={
            <>
              <Botao variante="secondary" icone="ajuda" aria-haspopup="dialog" onClick={() => setGuiaAberto(true)}>
                {TEXTOS_GUIA.guiaRapido}
              </Botao>
              {podeUsarTeste && (
                <Botao variante={mostrarDock || mostrarTela ? 'secondary' : 'primary'} icone="enviar" aria-pressed={mostrarDock || mostrarTela} onClick={alternarTeste}>
                  {mostrarDock || mostrarTela ? 'Ocultar teste' : 'Testar'}
                </Botao>
              )}
              <MenuAcoes rotulo="Mais ações do agente" acoes={acoesMenu} comTexto />
            </>
          }
          acaoPrimaria={
            agente.permissoes.publicar && !arquivado ? (
              <Botao icone="sucesso" onClick={() => setPublicando(true)} disabled={motivoPublicar !== null} aria-describedby={motivoPublicar ? 'motivo-publicar' : undefined}>
                Publicar
              </Botao>
            ) : undefined
          }
        />
        <div className="u-editor__sub">
          <SeloEstado estado={agente.estado} />
          {agente.versaoPublicada ? (
            <Selo>
              <Icone nome="relogio" />
              Versão {agente.versaoPublicada.numero} publicada em {formatarData(agente.versaoPublicada.publicadaEm)}
            </Selo>
          ) : (
            <Selo>Ainda não publicado</Selo>
          )}
          {agente.promptDesatualizado && !agente.alteracoesPendentes && !arquivado && (
            <Selo status="pendente">
              <Icone nome="alerta" />
              As instruções do agente foram atualizadas pelo sistema. Publique de novo para aplicar.
            </Selo>
          )}
          {agente.alteracoesPendentes && !arquivado && (
            <Selo status="pendente">
              <Icone nome="alerta" />
              Há alterações não publicadas
            </Selo>
          )}
          {agente.testeValido && !arquivado && <Selo status="ativo">Teste válido</Selo>}
          <IndicadorSalvamento estado={rascunho.estado} salvoEm={rascunho.salvoEm} aoTentarDeNovo={rascunho.tentarDeNovo} mostrarTentar={!rascunho.conflito} ativo={podeEditar} />
        </div>
        {motivoPublicar && agente.permissoes.publicar && !arquivado && (
          <p id="motivo-publicar" className="u-help u-editor__motivo">
            Publicar está desabilitado: {motivoPublicar.charAt(0).toLowerCase()}{motivoPublicar.slice(1)}
          </p>
        )}
        {v && !v.podePublicar && !arquivado && agente.permissoes.publicar && (etapasComPendencia.length > 0 || bloqueantesGerais.length > 0) && (
          <div className="u-editor__motivo-detalhe">
            {bloqueantesGerais.length > 0 && (
              <ul className="u-agente-resumo__lista u-help">
                {bloqueantesGerais.map((p, i) => (
                  <li key={i}>{p.mensagem}</li>
                ))}
              </ul>
            )}
            {etapasComPendencia.length > 0 && etapasComPendencia[0].id !== etapa.id && (
              <Botao variante="ghost" tamanho="sm" iconeFinal="chevron-direita" onClick={() => setEtapaId(etapasComPendencia[0].id)}>
                Ir para {etapasComPendencia[0].curto}
              </Botao>
            )}
          </div>
        )}

        <div className="u-stack u-editor__avisos">
          {/* EMP-6: junto do aviso de ajustes nao publicados do agente (selo acima). */}
          {!arquivado && <AvisoEmpresaNaoPublicada />}
          {/* Fora do bloco recolhido "Consumo e webhook": o agente está no ar e não recebe conversa nenhuma, tem de aparecer sem abrir nada. */}
          {!arquivado && agente.versaoPublicada && !agente.canal.configurado && (
            <Alerta tom="warning" titulo="Publicado, mas ainda não recebe conversas" acao={<BotaoLink href="/agentes" variante="outline-primary" tamanho="sm">Ir para a lista de agentes</BotaoLink>}>
              Falta gerar o endereço do webhook, que é por onde o Uppchannel envia as mensagens ao agente. Na lista de agentes, abra o menu &ldquo;...&rdquo; do cartão deste agente e escolha &ldquo;Webhook&rdquo;.
            </Alerta>
          )}
          {/* Também fora do bloco recolhido: publicado e sem o token do Uppchannel, o agente responde e a resposta não sai. */}
          {!arquivado && agente.versaoPublicada && <AvisoSemTokenUppchannel agenteId={agenteId} />}
          {arquivado && (
            <Alerta tom="warning" titulo="Este agente está arquivado" acao={agente.permissoes.restaurar ? <Botao variante="outline-primary" tamanho="sm" onClick={() => { setErroAcao(null); setArquivando(true); }}>Restaurar agente</Botao> : undefined}>
              Ele não atende conversas e está somente para leitura. O histórico e as versões estão preservados.
            </Alerta>
          )}
          {!agente.permissoes.editar && !arquivado && <Alerta tom="info">Seu perfil é de leitura: você pode consultar o agente, mas não alterá-lo.</Alerta>}
          {rascunho.conflito && (
            <Alerta tom="danger" titulo="Este agente foi alterado por outra pessoa" acao={<Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={recarregarAgente} carregando={carga.recarregando}>Recarregar</Botao>}>
              Para não sobrescrever o trabalho dela, o salvamento foi pausado. Recarregue para ver a versão mais recente. O que você digitou depois disso não foi salvo.
            </Alerta>
          )}
          {rascunho.erroGeral && !rascunho.conflito && <Alerta tom="danger">{rascunho.erroGeral}</Alerta>}
          {agente.perfilIndisponivel && <Alerta tom="warning">O perfil deste agente não está mais disponível. Você pode editar o agente, mas ele pode ter opções que mudaram.</Alerta>}
          {agente.alertasBase.map((a) => (
            <Alerta key={`${a.baseId}-${a.motivo}`} tom="warning" titulo={a.motivo === 'BASE_ARQUIVADA' ? `A base ${a.baseNome} foi arquivada` : `A base ${a.baseNome} tem uma revisão nova`} acao={agente.conhecimento ? <Botao variante="outline-primary" tamanho="sm" onClick={() => setEtapaId('conhecimento')}>Ver conhecimento</Botao> : undefined}>
              {a.motivo === 'BASE_ARQUIVADA' ? 'O agente não pode ser publicado com ela. Remova a base do agente ou peça para restaurá-la.' : 'O agente continua usando a revisão anterior até você atualizar e publicar de novo.'}
            </Alerta>
          ))}
          {avisosGerais.length > 0 && !arquivado && (
            <Alerta tom="info" rotulo={avisosGerais.length > 1 ? 'Avisos' : 'Aviso'}>
              <ul className="u-agente-resumo__lista">
                {avisosGerais.map((p, i) => (
                  <li key={i}>{p.mensagem}</li>
                ))}
              </ul>
            </Alerta>
          )}
          {agente.restauradoDaVersao !== null && !arquivado && <Alerta tom="info">Este rascunho veio da versão {agente.restauradoDaVersao}. Publique para que ele atenda clientes.</Alerta>}
          {!estreita && blocoConsumoWebhook}
        </div>

        <div className={paginaDoTeste ? 'u-editor__grade u-editor__grade--teste' : 'u-editor__grade'}>
          <nav className="u-editor__nav" aria-label="Etapas do agente">
            <ol>
              {etapas.map((e, i) => {
                const pend = pendenciasPorEtapa.get(e.id) ?? 0;
                return (
                  <li key={e.id}>
                    <button type="button" className="u-editor__etapa" aria-current={e.id === etapa.id ? 'step' : undefined} onClick={() => setEtapaId(e.id)}>
                      <span className="u-editor__etapa-num" aria-hidden="true">{i + 1}</span>
                      <span className="u-editor__etapa-nome">{e.curto}</span>
                      {pend > 0 && (
                        <span className="u-editor__etapa-pend">
                          <Icone nome="alerta" />
                          <span className="u-sr-only">{pend === 1 ? '1 pendência' : `${pend} pendências`}</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="u-editor__miolo">
            <div className="u-editor__seletor">
              <Campo rotulo={`Etapa ${indice + 1} de ${etapas.length}`}>
                <Select valor={etapa.id} opcoes={etapas.map((e, i) => ({ valor: e.id, rotulo: `${i + 1}. ${e.titulo}${(pendenciasPorEtapa.get(e.id) ?? 0) > 0 ? ' (com pendências)' : ''}` }))} aoMudar={(x) => x && setEtapaId(x as IdEtapa)} />
              </Campo>
            </div>
            <section className="u-card u-editor__cartao" aria-labelledby="titulo-etapa">
              <header className="u-card__head">
                <div className="u-break">
                  <h2 id="titulo-etapa" ref={tituloEtapa} tabIndex={-1} className="u-card__titulo">{etapa.titulo}</h2>
                  <p className="u-card__desc">{etapa.descricao}</p>
                </div>
              </header>
              <div className="u-card__body">
                <PendenciasDaEtapa id={etapa.id} />
                {/* Fica montado para nao perder o que foi digitado ao trocar de etapa (este formulario salva por botao). */}
                <div hidden={etapa.id !== 'empresa'}><SobreAEmpresa somenteLeitura={arquivado} /></div>
                <ConteudoEtapa id={etapa.id} />
              </div>
              <footer className="u-card__foot u-editor__rodape">
                <Botao variante="secondary" icone="chevron-esquerda" disabled={indice === 0} onClick={() => setEtapaId(etapas[indice - 1].id)}>Etapa anterior</Botao>
                {indice === etapas.length - 1 && podeUsarTeste ? (
                  // Ultima etapa: o passo seguinte e testar. PROPOSTA de texto (aguarda aprovacao do Joao).
                  <Botao icone="enviar" onClick={abrirTeste}>Testar o agente</Botao>
                ) : (
                  <Botao variante={indice === etapas.length - 1 ? 'secondary' : 'primary'} iconeFinal="chevron-direita" disabled={indice === etapas.length - 1} onClick={() => setEtapaId(etapas[indice + 1].id)}>Próxima etapa</Botao>
                )}
              </footer>
            </section>
            {estreita && blocoConsumoWebhook}
          </div>

          {mostrarDock && <aside className="u-editor__teste" aria-label="Teste do agente">{painelTeste(() => setTesteEscolha(false))}</aside>}
        </div>
      </Pagina>

      {mostrarTela && <TesteTelaCheia aoFechar={() => setTesteEscolha(false)}>{painelTeste(() => setTesteEscolha(false))}</TesteTelaCheia>}

      <ModalPublicar
        aberto={publicando}
        aoFechar={() => setPublicando(false)}
        aoAguardarSalvamento={rascunho.descarregar}
        revisaoAtual={rascunho.revisaoAtual}
        aoPublicado={() => {
          setPublicando(false);
          recarregarDetalheRef.current();
          recarregarValidacaoRef.current();
          recarregarConsumoRef.current();
        }}
      />
      {/* Guia rapido (GUI-2, DEV-368): abre filtrado pela etapa atual; "Ir para" troca a etapa deste agente e fecha o guia. */}
      <Gaveta aberto={guiaAberto} aoFechar={() => setGuiaAberto(false)} titulo={TEXTOS_GUIA.guiaRapido}>
        <GuiaRapido
          tarefas={TAREFAS_CLIENTE}
          publico="cliente"
          etapas={etapasDoGuia()}
          etapaAtual={etapa.id}
          etapasDisponiveis={etapas.map((e) => e.id)}
          aoIrParaEtapa={(id) => {
            setGuiaAberto(false);
            setEtapaId(id);
          }}
        />
      </Gaveta>
      <ModalDuplicar limite={perfil.limites['identidade.nome']} agente={duplicando ? { id: agenteId, nome: agente.nome } : null} aoFechar={() => setDuplicando(false)} aoDuplicado={(novoId) => { setDuplicando(false); router.push(`/agentes/${novoId}`); }} />
      <ModalConfirmacao
        aberto={arquivando}
        aoFechar={() => setArquivando(false)}
        aoConfirmar={alternarArquivamento}
        carregando={acaoCarregando}
        erro={erroAcao}
        destrutivo={!arquivado}
        titulo={arquivado ? 'Restaurar este agente?' : 'Arquivar este agente?'}
        rotuloConfirmar={arquivado ? 'Restaurar agente' : 'Arquivar agente'}
        descricao={arquivado ? <p>O agente volta para a lista e ocupa uma vaga. O histórico e a última versão publicada são preservados.</p> : <p><strong>{agente.nome}</strong> deixa de atender novas conversas e libera uma vaga. O histórico e as versões publicadas ficam guardados, e você pode restaurá-lo quando houver vaga.</p>}
      />
    </ProvedorEditor>
  );
}

import { useEditor } from './_editor/contexto';

/** Pendencias da etapa vindas de /validation, menos as que ja aparecem marcadas no proprio campo. */
function PendenciasDaEtapa({ id }: { id: IdEtapa }) {
  const { validacao, agente } = useEditor();
  if (id === 'revisao' || id === 'empresa') return null; // 'revisao' ainda vem de /validation, mas nao e mais uma etapa da tela
  const camposMarcados = new Set(agente.pendencias.map((p) => p.campo).filter(Boolean));
  const lista = (validacao?.etapas.filter((e) => etapaDaTela(e.id) === id).flatMap((e) => e.pendencias) ?? []).filter((p) => !(p.campo && camposMarcados.has(p.campo)));
  const bloqueantes = lista.filter((p) => p.bloqueia);
  const avisos = lista.filter((p) => !p.bloqueia);
  if (lista.length === 0) return null;
  return (
    <div className="u-stack u-editor__pendencias">
      {bloqueantes.length > 0 && (
        <Alerta tom="warning" titulo={bloqueantes.length === 1 ? 'Falta resolver 1 item nesta etapa' : `Faltam ${bloqueantes.length} itens nesta etapa`}>
          <ul className="u-agente-resumo__lista">
            {bloqueantes.map((p, i) => (
              <li key={i}>
                {p.campo === 'habilidades.acoes' && p.referencia ? (
                  <button type="button" className="u-link u-link--botao" onClick={() => irParaBloco(p.referencia as string)}>
                    {p.mensagem}
                  </button>
                ) : (
                  p.mensagem
                )}
              </li>
            ))}
          </ul>
        </Alerta>
      )}
      {avisos.length > 0 && (
        <Alerta tom="info" rotulo={avisos.length > 1 ? 'Avisos' : 'Aviso'}>
          <ul className="u-agente-resumo__lista">
            {avisos.map((p, i) => (
              <li key={i}>{p.mensagem}</li>
            ))}
          </ul>
        </Alerta>
      )}
    </div>
  );
}

function ConteudoEtapa({ id }: { id: IdEtapa }) {
  switch (id) {
    case 'quem':
      return <EtapaQuem />;
    case 'empresa':
      return null;
    case 'identidade':
      return <EtapaIdentidade />;
    case 'tom':
      return <EtapaTom />;
    case 'regras':
      return <EtapaRegras />;
    case 'conhecimento':
      return <EtapaConhecimento />;
    case 'respostas':
      return <EtapaFormatacao />;
    case 'habilidades':
      return <EtapaHabilidades />;
    case 'ia': // etapa antiga: o conteudo vive em 'respostas'
      return null;
    case 'revisao':
      return null;
  }
}
