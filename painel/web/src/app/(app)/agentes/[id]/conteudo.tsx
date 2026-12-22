'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alerta, Botao, BotaoLink, CabecalhoPagina, Campo, EsqueletoPagina, EstadoErro, EstadoVazio, Gaveta, Icone, LinkTexto, ModalConfirmacao, Pagina, Select, Selo, useToast } from '@/componentes';
import { useSobreposicao } from '@/componentes/foco';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { formatarData } from '@/lib/formatar';
import { abrirTempoRealSeguro } from '@/lib/tempoRealSeguro';
import { useCarregar } from '@/lib/usarCarregar';
import { useLarguraConteudo, useMedia } from '@/lib/usarMedia';
import type { DetalheAgente, IdEtapa, Validacao } from '../../../_api/agentes';
import type { ProdutosNaBase } from '../../../_api/produtos-na-base';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { GuiaRapido } from '../../../_componentes/Guias';
import { etapasDoGuia } from '../../../_guias/etapas';
import { TAREFAS_CLIENTE } from '../../../_guias/tarefas';
import { TEXTOS_GUIA } from '../../../_guias/textos';
import { useAmbienteAgentes } from '../_componentes/ambiente';
import { textosDeArquivar } from '../_componentes/arquivar';
import { AvisoSemWebhook } from '../_componentes/AvisoSemWebhook';
import { QuadroRegistro } from '../../../_componentes/registro/QuadroRegistro';
import { registroApi } from '../../../_api/registro';
import { MenuAcoes, type AcaoMenu } from '../_componentes/MenuAcoes';
import { ModalDuplicar } from '../_componentes/ModalDuplicar';
import { ModalWebhookAgente } from '../_componentes/ModalWebhookAgente';
import { SeloEstado } from '../_componentes/SeloEstado';
import { IndicadorConsumo } from './_componentes/IndicadorConsumo';
import { ModalPublicar } from './_componentes/ModalPublicar';
import { PainelTeste } from './_componentes/PainelTeste';
import { UltimaAlteracao } from './_componentes/UltimaAlteracao';
import { EtapaConhecimento } from './_editor/EtapaConhecimento';
import { EtapaHabilidades } from './_editor/EtapaHabilidades';
import { EtapaHorarioEquipe } from './_editor/EtapaHorarioEquipe';
import { irParaBloco } from './_editor/AcoesHabilidades';
import { lerTodosDestinos } from './_editor/acoes';
import { EtapaRegras } from './_editor/EtapaRegras';
import { SobreAEmpresa } from './_editor/SobreAEmpresa';
import { AvisoEmpresaNaoPublicada } from './_editor/AvisoEmpresaNaoPublicada';
import { AvisoSemTokenUppchannel } from './_editor/AvisoSemTokenUppchannel';
import { EtapaIdentidade } from './_editor/EtapasTexto';
import { EtapaObjetivo, EtapaQuem } from './_editor/EtapaQuem';
import { EtapaFormatacao } from './_editor/EtapaFormatacao';
import { LIMITE_FIXO_TEXTO } from './_editor/troca-tom';
import { segundosDoEnvio } from '../../../_api/formatacao';
import { ROTULO_CAMPO, ETAPAS, LIMITE_PADRAO, TEXTO_HABILIDADE_ACAO, etapaDaPendencia, etapaDaTela, etapaObjetivoVisivel, etapaVisivel, nivelDoCampo, type DefinicaoEtapa } from './_editor/vocabulario';
import { tituloDoObjetivo } from './_editor/esteira';
import { gravarCiencia, itensDeAviso, lerCiencia } from './_editor/esteira';
import { AvisoEstouCiente } from './_editor/AvisoEstouCiente';
import { ProvedorEditor, type ContextoEditor } from './_editor/contexto';
import { useNomesHabilidades } from './_editor/nomesHabilidades';
import { useRascunho, type EstadoSalvamento } from './_editor/useRascunho';

/** Leituras que só mostram números a quem está em "Quem pode conversar com o Gestor?": a tela Testar avisa. */
const LEITURAS_DOS_GESTORES: readonly string[] = ['ler_atividade_agentes', 'ler_numeros_atendimento'];

function horaCurta(d: Date): string {
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function IndicadorSalvamento({ estado, salvoEm, aoTentarDeNovo, mostrarTentar, ativo }: { estado: EstadoSalvamento; salvoEm: Date | null; aoTentarDeNovo: () => void; mostrarTentar: boolean; ativo: boolean }) {
  let conteudo: React.ReactNode = null;
  if (!ativo) conteudo = null;
  else if (estado === 'link') conteudo = <>Link ainda não salvo</>; // Texto aprovado pelo João em 21/12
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

/** De quanto em quanto tempo a Upp confere se o conteúdo de um card ficou pronto. */
const INTERVALO_CARDS_MS = 10_000;

export function ConteudoEditorAgente() {
  const { api, raiz, empresaId, estadoDosProdutos } = useAmbienteAgentes();
  // Na Área da Upp, `[id]` é a empresa e o agente vem em `[agenteId]`.
  const parametros = useParams<{ id: string; agenteId?: string }>();
  const id = parametros.agenteId ?? parametros.id;
  const carga = useCarregar((s) => api.obter(id, s), [id, empresaId, api]);
  // Antes de montar o editor: a lista de etapas depende do estado (a de produtos não pode aparecer e sumir).
  const produtos = useCarregar((s) => estadoDosProdutos(s), [empresaId, estadoDosProdutos]);

  if (carga.carregando || produtos.carregando) return <EsqueletoPagina rotulo="Carregando o agente" />;
  if (carga.erro || !carga.dados) {
    const e = carga.erro;
    const naoExiste = e instanceof ErroApi && (e.status === 404 || e.codigo === 'AGENTE_NAO_ENCONTRADO');
    return (
      <Pagina>
        {naoExiste ? (
          <EstadoVazio icone="agente" titulo="Agente não encontrado" descricao="Ele pode ter sido removido, ser de outra empresa ou o endereço está incorreto." acao={<BotaoLink href={raiz} variante="outline-primary">Voltar para os agentes</BotaoLink>} />
        ) : (
          <EstadoErro aoTentarDeNovo={carga.recarregar} mensagem="Não foi possível carregar este agente. Verifique sua conexão e tente de novo." />
        )}
      </Pagina>
    );
  }
  return <Editor key={id} agenteId={id} agente={carga.dados} carga={carga} produtosNaBase={produtos.dados} />;
}

/**
 * Pendências que travam o avanço na esteira de criação, por etapa da tela. Conta só as que a pessoa resolve: as de campo que o perfil
 * deixa oculto ou só de leitura não travam (senão a criação ficaria parada num item que só a Upp muda).
 * O nome vazio (`NOME_OBRIGATORIO`) também não trava a navegação: a pendência só impede a publicação (decisão do João, 20/12). Desde o G4
 * (21/12) o agente nasce com o nome dado na criação; o nome vazio fica nos agentes criados antes e em quem apagar o nome no passo 1.
 * PENDENTE: se o nome vazio deve travar o passo 1 na criação.
 */
function bloqueiosPorEtapa(validacao: Validacao | null, perfil: DetalheAgente['perfil'], naTela: ReadonlyArray<{ id: string }>): Map<IdEtapa, number> {
  const mapa = new Map<IdEtapa, number>();
  for (const e of validacao?.etapas ?? []) {
    const id = etapaDaPendencia(e.id, naTela);
    const n = e.pendencias.filter((p) => p.bloqueia && p.codigo !== 'NOME_OBRIGATORIO' && !(p.campo && nivelDoCampo(perfil, p.campo) !== 'edicao')).length;
    mapa.set(id, (mapa.get(id) ?? 0) + n);
  }
  return mapa;
}

function Editor({ agenteId, agente, carga, produtosNaBase }: { agenteId: string; agente: DetalheAgente; carga: ReturnType<typeof useCarregar<DetalheAgente>>; produtosNaBase: ProdutosNaBase | null }) {
  const router = useRouter();
  const toast = useToast();
  const { sessao, tratarErro, marcarExpirada } = useSessao();
  const { api, raiz, dadosEmpresa, empresaId, nomeDaEmpresa, empresa, linkDaEmpresa, falar } = useAmbienteAgentes();
  const naUpp = empresa !== null;

  // ----- apoios -----
  const validacaoCarga = useCarregar((s) => api.validacao(agenteId, s), [agenteId]);
  // Estimativa de consumo por mensagem, só para a Upp (E7.3): recalculada depois de cada salvamento (junto da validação). Falha não atrapalha a edição.
  const consumoCarga = useCarregar(async (s) => !naUpp ? null : api.estimarConsumo(agenteId, s).catch((e: unknown) => { if (e instanceof DOMException) throw e; return null; }), [agenteId]);
  const provedoresCarga = useCarregar((s) => api.provedores(s), [empresaId]);
  const perfisCarga = useCarregar((s) => api.perfisDisponiveis(s), [empresaId]);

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

  // Tempo real (SSE): a base do agente mudou ou foi arquivada; um item de base vinculada mudou de situacao (os cards contam so
  // item pronto e mostram o que processa ou deu erro). So relê o agente: a revisao vinculada continua a que a pessoa fixou. Item que fica pronto enquanto o vinculo ainda esta
  // sendo salvo nao se perde: salvar o vinculo tambem relê o agente logo depois. Conexao que caiu e voltou: relê, porque pode ter perdido aviso.
  const basesVinculadas = useRef<ReadonlySet<string>>(new Set());
  basesVinculadas.current = new Set(agente.conhecimento?.vinculos.map((v) => v.baseId));
  // A Upp não recebe os eventos da empresa (a etapa Conhecimento pergunta de novo, abaixo).
  useEffect(() => {
    if (naUpp) return;
    const fechar = abrirTempoRealSeguro(
      {
        'agente.alerta_base': (d) => {
          if (d.agenteId === agenteId) atualizarEstado();
        },
        'item.status': (d) => {
          if (basesVinculadas.current.has(String(d.baseId))) atualizarEstado();
        },
      },
      marcarExpirada,
      { aoReconectar: atualizarEstado },
    );
    return fechar;
  }, [agenteId, naUpp, atualizarEstado, marcarExpirada]);

  // ----- permissoes e contexto -----
  const arquivado = agente.estado === 'ARQUIVADO';
  const empresaCarga = useCarregar((s) => (arquivado ? Promise.resolve(null) : dadosEmpresa.obter(s)).catch((e: unknown) => { if (e instanceof DOMException) throw e; return null; }), [empresaId]);
  const podeEditar = agente.permissoes.editar && !arquivado;
  // QA de 21/12, achado 6: na criação (agente nunca publicado, editável) o erro das perguntas obrigatórias espera a tentativa de avançar.
  const [tentouAvancar, setTentouAvancar] = useState(false);
  const mostrarObrigatorias = tentouAvancar || Boolean(agente.versaoPublicada) || !podeEditar;
  const perfil = agente.perfil;
  // Nomes da tela Habilidades (QA de 21/12, achado 4): valem também quando o modelo do agente não está mais no catálogo do cliente.
  const nomesHabilidades = useNomesHabilidades();
  const catalogoHabilidades = useMemo(() => {
    const doPerfil = perfisCarga.dados?.itens.find((p) => p.id === perfil.id);
    // A conta cliente recebe a lista de habilidades liberadas, com nome e descricao.
    if (Array.isArray(doPerfil?.habilidades)) return { ...nomesHabilidades, ...Object.fromEntries(doPerfil.habilidades.map((h) => [h.chave, { nome: h.nome, descricao: h.descricao, tipo: h.tipo }])) };
    return nomesHabilidades;
  }, [perfisCarga.dados, perfil.id, nomesHabilidades]);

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
    alterarRespostas: rascunho.alterarRespostas,
    confirmarLinks: rascunho.confirmarLinks,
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
    // A mesma regra de `nomeDaEmpresaNasInstrucoes`, na API.
    nomeDaEmpresa: (empresaCarga.dados?.publicada ?? empresaCarga.dados?.rascunho)?.dados.nomeFantasia.trim() || nomeDaEmpresa,
    catalogoHabilidades,
    conhecimento: agente.conhecimento,
    produtosNaBase,
    salvarVinculos,
    irParaEtapa: (id) => setEtapaId(id),
    etapaLiberada: (id) => etapaLiberada(etapas.findIndex((e) => e.id === id)),
    mostrarObrigatorias,
    diasComFaixasJuntadas: rascunho.diasComFaixasJuntadas,
    recarregarAgente: () => {
      carga.recarregar();
      recarregarValidacaoRef.current();
    },
  };

  // ----- etapas -----
  // A etapa do objetivo (passo 2) que apareceu ao abrir o editor fica até sair dele: escolher o objetivo único sem perguntas não a tira da
  // tela com a pessoa dentro dela. Ela aparece também se passar a ter o que decidir (ex.: o objetivo escolhido saiu do catálogo).
  const [objetivoAoAbrir] = useState(() => etapaObjetivoVisivel(perfil, rascunho.config));
  const temObjetivo = objetivoAoAbrir || etapaObjetivoVisivel(perfil, rascunho.config);
  const etapasDoPerfil = ETAPAS.filter((e) => etapaVisivel(e, perfil, agente.conhecimento !== null, temObjetivo, produtosNaBase?.estado === 'CORTADO'));
  /** Título da etapa na tela: o passo 2 de um agente da esteira usa o título dela (G4; aprovado pelo João em 21/12). */
  const tituloDe = (e: DefinicaoEtapa) => (e.id === 'objetivo' ? (tituloDoObjetivo(perfil) ?? e.titulo) : e.titulo);
  const [etapaId, setEtapaIdBruto] = useState<IdEtapa>(etapasDoPerfil[0]?.id ?? 'empresa');
  // Horário da equipe: o passo é pulado quando o objetivo o dispensa (esteira-por-agente.md, 3.8, passo 7). Com horário ou orientação já
  // preenchidos ele continua à vista, porque seguem valendo e a pessoa precisa poder mudá-los; e não some com a pessoa dentro dele.
  const { faixas: faixasEquipe = [], mensagemFora = '' } = rascunho.config.horarios ?? {};
  const temHorario = agente.horarioEquipeObrigatorio !== false || faixasEquipe.length > 0 || mensagemFora.trim() !== '' || etapaId === 'horarios';
  const etapas = etapasDoPerfil.filter((e) => e.id !== 'horarios' || temHorario);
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
      const id = etapaDaPendencia(e.id, etapas);
      mapa.set(id, (mapa.get(id) ?? 0) + e.pendencias.filter((p) => p.bloqueia).length);
    }
    return mapa;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validacaoCarga.dados, temObjetivo]);

  // ----- esteira de criação (DEV-361, esteira-por-agente.md, seções 1.3 e 1.4; textos aprovados pelo João em 21/12, fase 1 só na tela) -----
  // Criando (o agente nunca foi publicado): cada etapa só avança com o que trava resolvido, e um campo recomendado vazio pede o
  // "Estou ciente". Editando um agente já publicado, a navegação é livre e os avisos aparecem só na publicação ("Você seguiu sem").
  const modoCriacao = !agente.versaoPublicada && !arquivado && podeEditar;
  const itensAviso = useMemo(
    () =>
      itensDeAviso({
        perfil,
        config: rascunho.config,
        cards: agente.conhecimento?.cards ?? [],
        empresa: empresaCarga.dados?.rascunho.dados ?? null,
        nomeHabilidade: (chave) => TEXTO_HABILIDADE_ACAO[chave]?.nome ?? catalogoHabilidades[chave]?.nome ?? chave,
        linkDaEmpresa,
      }),
    [perfil, rascunho.config, agente.conhecimento, empresaCarga.dados, catalogoHabilidades, linkDaEmpresa],
  );
  const [ciencia, setCiencia] = useState<string[]>([]);
  useEffect(() => setCiencia(lerCiencia(agenteId)), [agenteId]);
  const avisoDaEtapa = (id: IdEtapa) => itensAviso.filter((i) => i.etapa === id && !ciencia.includes(i.chave));
  const bloqueios = useMemo(() => bloqueiosPorEtapa(validacaoCarga.dados, perfil, etapas), [validacaoCarga.dados, perfil, temObjetivo]); // eslint-disable-line react-hooks/exhaustive-deps
  const primeiraAberta = modoCriacao ? etapas.findIndex((e) => (bloqueios.get(e.id) ?? 0) > 0 || avisoDaEtapa(e.id).length > 0) : -1;
  const etapaLiberada = (i: number) => primeiraAberta === -1 || i <= primeiraAberta;
  const [avisoAberto, setAvisoAberto] = useState<IdEtapa | null>(null);
  const [travaVisivel, setTravaVisivel] = useState<IdEtapa | null>(null);
  const [avancando, setAvancando] = useState(false);
  const avisoRef = useRef<HTMLDivElement>(null);
  const travaRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    setAvisoAberto(null);
    setTravaVisivel(null);
  }, [etapaId]);

  async function avancar() {
    const proxima = etapas[indice + 1];
    if (!proxima) return;
    if (!modoCriacao) {
      setEtapaId(proxima.id);
      return;
    }
    let travas = bloqueios.get(etapa.id) ?? 0;
    setAvancando(true);
    try {
      // Confere com o servidor depois de salvar o que foi digitado: a pendência pode ter acabado de sumir (ou de aparecer).
      await rascunho.descarregar();
      const nova = await api.validacao(agenteId);
      validacaoCarga.setDados(nova);
      travas = bloqueiosPorEtapa(nova, perfil, etapas).get(etapa.id) ?? 0;
    } catch (e) {
      // Sem a conferência, vale o que a tela já sabe.
      if (tratarErro(e)) return;
    } finally {
      setAvancando(false);
    }
    if (travas > 0) {
      setTravaVisivel(etapa.id);
      setTentouAvancar(true);
      window.setTimeout(() => travaRef.current?.scrollIntoView({ block: 'center' }), 50);
      return;
    }
    if (avisoDaEtapa(etapa.id).length > 0) {
      setAvisoAberto(etapa.id);
      window.setTimeout(() => {
        avisoRef.current?.scrollIntoView({ block: 'center' });
        avisoRef.current?.focus({ preventScroll: true });
      }, 50);
      return;
    }
    setEtapaId(proxima.id);
  }

  function marcarCiente() {
    const novas = [...new Set([...ciencia, ...avisoDaEtapa(etapa.id).map((i) => i.chave)])];
    setCiencia(novas);
    gravarCiencia(agenteId, novas);
    setAvisoAberto(null);
    window.setTimeout(() => document.getElementById('editor-proxima-etapa')?.focus(), 50);
  }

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

  /** Conta o que o chat de teste gravou: a conversa não muda o agente, mas entra no quadro "Registro" da Upp. */
  const [testesFeitos, setTestesFeitos] = useState(0);
  const aoTesteMudou = useCallback(() => {
    setTestesFeitos((n) => n + 1);
    recarregarDetalheRef.current();
    recarregarValidacaoRef.current();
  }, []);
  // Cada pendencia que bloqueia o teste leva a etapa onde se resolve (a de /validation, na forma da tela), para o botao "Ir para a etapa".
  const motivosBloqueio = useMemo(
    () => (validacaoCarga.dados?.etapas ?? []).flatMap((e) => e.pendencias.filter((p) => p.bloqueia === 'teste_e_publicacao').map((p) => ({ mensagem: p.mensagem, etapa: etapaDaPendencia(e.id, etapas) }))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validacaoCarga.dados, temObjetivo],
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
      leNumeros={rascunho.config.habilidades?.ativas?.some((h) => LEITURAS_DOS_GESTORES.includes(h)) ?? false}
      faixasEquipe={rascunho.config.horarios?.faixas ?? []}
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
  const [webhookAberto, setWebhookAberto] = useState(false);
  const [arquivando, setArquivando] = useState(false);
  const [guiaAberto, setGuiaAberto] = useState(false);
  const [acaoCarregando, setAcaoCarregando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  const v = validacaoCarga.dados;
  // A API ainda devolve a etapa `revisao` em /validation: suas pendencias (ex.: canal nao definido) nao tem tela propria.
  const etapasComPendencia = etapas.filter((e) => (pendenciasPorEtapa.get(e.id) ?? 0) > 0);
  const pendenciasGerais = v?.etapas.find((e) => e.id === 'revisao')?.pendencias ?? [];
  const bloqueantesGerais = pendenciasGerais.filter((p) => p.bloqueia);
  // A falta do endereço ja esta no bloco recolhido da ligação: o aviso geral que diz o mesmo nao se repete.
  const avisosGerais = pendenciasGerais.filter((p) => !p.bloqueia && p.codigo !== 'SEM_CANAL');
  let motivoPublicar: string | null = null;
  if (arquivado) motivoPublicar = `${naUpp ? 'Reative' : 'Restaure'} o agente para poder publicar.`;
  else if (rascunho.conflito) motivoPublicar = 'Recarregue o agente para continuar.';
  else if (Object.keys(rascunho.errosCampo).length > 0) motivoPublicar = 'Corrija os campos destacados no formulário.';
  else if (rascunho.publicarEspera) motivoPublicar = 'Aguarde o salvamento terminar.';
  else if (!v) motivoPublicar = 'Conferindo o agente...';
  else if (!v.podePublicar) motivoPublicar = etapasComPendencia.length > 0 ? `Resolva as pendências antes de publicar (${etapasComPendencia.map((e) => e.curto).join(', ')}).` : 'Resolva as pendências antes de publicar.';
  else if (agente.estado === 'PUBLICADO' && !agente.alteracoesPendentes && !agente.promptDesatualizado && !rascunho.linkVaiSerGravado) motivoPublicar = 'Não há alterações para publicar.';

  const textosArquivar = textosDeArquivar(agente, arquivado, empresa?.nome ?? null);
  async function alternarArquivamento() {
    setAcaoCarregando(true);
    setErroAcao(null);
    try {
      if (arquivado) {
        const novo = await api.restaurar(agenteId);
        carga.setDados(novo);
        toast.sucesso(textosArquivar.sucesso);
      } else {
        await rascunho.descarregar();
        const novo = await api.arquivar(agenteId);
        carga.setDados(novo);
        toast.sucesso(textosArquivar.sucesso);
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
    { rotulo: 'Histórico de versões', icone: 'relogio' as const, href: `${raiz}/${agenteId}/versoes` },
    ...(agente.permissoes.arquivar && !arquivado ? [{ rotulo: 'Arquivar', icone: 'caixa' as const, perigo: true, aoClicar: () => { setErroAcao(null); setArquivando(true); } }] : []),
    ...(agente.permissoes.restaurar && arquivado ? [{ rotulo: naUpp ? 'Reativar' : 'Restaurar', icone: 'recarregar' as const, aoClicar: () => { setErroAcao(null); setArquivando(true); } }] : []),
  ];

  const nomeExibido = rascunho.config.identidade?.nome?.trim() || agente.nome;

  // Na Área da Upp, a aba do navegador diz o agente e de qual cliente ele é.
  useEffect(() => {
    if (empresa) document.title = `${agente.nome} · ${empresa.nome} · Personalizador`;
  }, [empresa, agente.nome]);
  const buscarRegistro = useCallback((cursor?: string, sinal?: AbortSignal) => registroApi.doAgente(empresaId, agenteId, cursor, sinal), [empresaId, agenteId]);

  // Sem os eventos da empresa, a Upp pergunta de novo enquanto falta conteúdo num card da base (o item pode ter acabado de ficar pronto).
  const esperandoCard = naUpp && !arquivado && etapaId === 'conhecimento' && (agente.conhecimento?.vinculos.length ?? 0) > 0 && (agente.conhecimento?.cards ?? []).some((c) => !c.preenchido || (c.itensProcessando ?? 0) > 0);
  useEffect(() => {
    if (!esperandoCard) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') atualizarEstado();
    }, INTERVALO_CARDS_MS);
    return () => window.clearInterval(t);
  }, [esperandoCard, atualizarEstado]);

  // Ligação com o Uppchannel (para a Upp, "Consumo e webhook", com a estimativa): um bloco so, recolhido, com a situacao no resumo. Na tela
  // larga fica acima das etapas; na estreita (celular) vai para depois do cartao da etapa, para o conteudo da etapa aparecer sem rolar.
  const blocoLigacao = arquivado ? null : (
    <details className="u-editor__resumo">
      <summary>
        <span className="u-editor__resumo-titulo">{naUpp ? 'Consumo e webhook' : 'Ligação com o Uppchannel'}</span>
        {agente.canal.configurado ? <Selo status="concluido">{naUpp ? 'Webhook ativo' : 'Pronto para receber mensagens'}</Selo> : <Selo status="pendente">{naUpp ? 'Webhook ainda não gerado' : 'Falta ligar ao Uppchannel'}</Selo>}
        <Icone nome="chevron-baixo" />
      </summary>
      <div className="u-stack u-editor__resumo-corpo">
        {/* Publicado sem webhook: o alerta fica FORA do bloco (acima), para aparecer sem abrir. Aqui, só antes da primeira publicação. */}
        {!agente.canal.configurado && !agente.versaoPublicada && <AvisoSemWebhook publicado={false} aoGerar={() => setWebhookAberto(true)} />}
        {naUpp ? (
          <IndicadorConsumo />
        ) : (
          <>
            {agente.canal.configurado && sessao.papel === 'CLIENTE_GESTOR' && (
              <div><Botao variante="outline-primary" tamanho="sm" onClick={() => setWebhookAberto(true)}>Ver endereço de ligação</Botao></div>
            )}
            <p className="u-help">Em Integração você vê o que está ligado. <LinkTexto href="/integracao">Abrir Integração</LinkTexto></p>
          </>
        )}
      </div>
    </details>
  );
  const paginaDoTeste = mostrarDock;

  return (
    <ProvedorEditor valor={contexto}>
      <Pagina larga>
        <Link href={raiz} className="u-link u-voltar"><Icone nome="chevron-esquerda" />Agentes</Link>
        <CabecalhoPagina
          titulo={nomeExibido}
          descricao={`Perfil: ${perfil.nome}`}
          acoesSecundarias={
            <>
              {/* O guia rápido é o do cliente; a Upp tem o dela no menu. */}
              {!naUpp && (
                <Botao variante="secondary" icone="ajuda" aria-haspopup="dialog" onClick={() => setGuiaAberto(true)}>
                  {TEXTOS_GUIA.guiaRapido}
                </Botao>
              )}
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
          <UltimaAlteracao alteracao={agente.ultimaAlteracao} />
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
                  <li key={i}>
                    {p.mensagem}
                    {/* EMP-5: a pendência de empresa nunca publicada leva a "Sobre a empresa". Rótulo aprovado pelo João em 21/12. */}
                    {p.referencia === 'empresa' && (
                      <>
                        {' '}
                        <Link href={linkDaEmpresa.href}>Abrir os dados da empresa</Link>
                      </>
                    )}
                  </li>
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
          {/* Fora do bloco recolhido da ligação: o agente está no ar e não recebe conversa nenhuma, tem de aparecer sem abrir nada. */}
          {!arquivado && agente.versaoPublicada && !agente.canal.configurado && <AvisoSemWebhook publicado aoGerar={() => setWebhookAberto(true)} />}
          {/* Também fora do bloco recolhido: publicado e sem o token do Uppchannel, o agente responde e a resposta não sai. */}
          {!arquivado && agente.versaoPublicada && <AvisoSemTokenUppchannel agenteId={agenteId} />}
          {arquivado && (
            <Alerta tom="warning" titulo="Este agente está arquivado" acao={agente.permissoes.restaurar ? <Botao variante="outline-primary" tamanho="sm" onClick={() => { setErroAcao(null); setArquivando(true); }}>{textosArquivar.rotuloConfirmar}</Botao> : undefined}>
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
          {!estreita && blocoLigacao}
        </div>

        <div className={paginaDoTeste ? 'u-editor__grade u-editor__grade--teste' : 'u-editor__grade'}>
          <nav className="u-editor__nav" aria-label="Etapas do agente">
            <ol>
              {etapas.map((e, i) => {
                const pend = pendenciasPorEtapa.get(e.id) ?? 0;
                const liberada = etapaLiberada(i);
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      className="u-editor__etapa"
                      aria-current={e.id === etapa.id ? 'step' : undefined}
                      aria-disabled={liberada ? undefined : true}
                      aria-describedby={liberada ? undefined : 'editor-etapa-trava'}
                      onClick={() => liberada && setEtapaId(e.id)}
                    >
                      <span className="u-editor__etapa-num" aria-hidden="true">{i + 1}</span>
                      <span className="u-editor__etapa-nome">{e.curto}</span>
                      {!liberada && (
                        <span className="u-editor__etapa-trava">
                          <Icone nome="cadeado" />
                        </span>
                      )}
                      {liberada && pend > 0 && (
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
            {primeiraAberta >= 0 && primeiraAberta < etapas.length - 1 && (
              // Texto aprovado pelo João em 21/12 (esteira, seção 1.3).
              <p id="editor-etapa-trava" className="u-help">Na criação do agente, as etapas abrem em ordem. Conclua &ldquo;{etapas[primeiraAberta].curto}&rdquo; para seguir.</p>
            )}
          </nav>

          <div className="u-editor__miolo">
            <div className="u-editor__seletor">
              <Campo rotulo={`Etapa ${indice + 1} de ${etapas.length}`}>
                <Select valor={etapa.id} opcoes={etapas.map((e, i) => ({ valor: e.id, desabilitada: !etapaLiberada(i), rotulo: `${i + 1}. ${tituloDe(e)}${!etapaLiberada(i) ? ' (bloqueada)' : (pendenciasPorEtapa.get(e.id) ?? 0) > 0 ? ' (com pendências)' : ''}` }))} aoMudar={(x) => x && setEtapaId(x as IdEtapa)} />
              </Campo>
            </div>
            <section className="u-card u-editor__cartao" aria-labelledby="titulo-etapa">
              <header className="u-card__head">
                <div className="u-break">
                  <h2 id="titulo-etapa" ref={tituloEtapa} tabIndex={-1} className="u-card__titulo">{tituloDe(etapa)}</h2>
                  <p className="u-card__desc">{falar(etapa.descricao)}</p>
                </div>
              </header>
              <div className="u-card__body">
                <PendenciasDaEtapa id={etapa.id} naTela={etapas} />
                <OcultosAoCliente campos={etapa.campos} />
                {/* Fica montado para nao perder o que foi digitado ao trocar de etapa (este formulario salva por botao). */}
                <div hidden={etapa.id !== 'empresa'}><SobreAEmpresa somenteLeitura={arquivado} produtosNaBase={produtosNaBase} /></div>
                <ConteudoEtapa id={etapa.id} />
                {avisoAberto === etapa.id && <AvisoEstouCiente ref={avisoRef} itens={avisoDaEtapa(etapa.id)} aoCiente={marcarCiente} />}
              </div>
              <footer className="u-card__foot u-editor__rodape">
                <Botao variante="secondary" icone="chevron-esquerda" disabled={indice === 0} onClick={() => setEtapaId(etapas[indice - 1].id)}>Etapa anterior</Botao>
                {indice === etapas.length - 1 && podeUsarTeste ? (
                  // Ultima etapa: o passo seguinte e testar. Texto aprovado pelo João em 21/12.
                  <Botao icone="enviar" onClick={abrirTeste}>Testar o agente</Botao>
                ) : (
                  <Botao id="editor-proxima-etapa" variante={indice === etapas.length - 1 ? 'secondary' : 'primary'} iconeFinal="chevron-direita" disabled={indice === etapas.length - 1} carregando={avancando} textoCarregando="Conferindo..." onClick={avancar}>Próxima etapa</Botao>
                )}
                {travaVisivel === etapa.id && (bloqueios.get(etapa.id) ?? 0) > 0 && (
                  // Texto aprovado pelo João em 21/12 (esteira, seção 1.3).
                  <p ref={travaRef} className="u-esteira-motivo" role="alert">
                    {(bloqueios.get(etapa.id) ?? 0) === 1 ? 'Para continuar, resolva o item que falta nesta etapa. Ele está marcado acima.' : `Para continuar, resolva os ${bloqueios.get(etapa.id)} itens que faltam nesta etapa. Eles estão marcados acima.`}
                  </p>
                )}
              </footer>
            </section>
            {estreita && blocoLigacao}
          </div>

          {mostrarDock && <aside className="u-editor__teste" aria-label="Teste do agente">{painelTeste(() => setTesteEscolha(false))}</aside>}
        </div>
        {naUpp && (
          <div className="u-agente-espaco-topo">
            <QuadroRegistro buscar={buscarRegistro} marca={`${agente.revisaoRascunho}/${agente.versaoPublicada?.numero ?? 0}/${agente.estado}/${testesFeitos}`} rotulos={ROTULO_CAMPO} />
          </div>
        )}
      </Pagina>

      {mostrarTela && <TesteTelaCheia aoFechar={() => setTesteEscolha(false)}>{painelTeste(() => setTesteEscolha(false))}</TesteTelaCheia>}

      <ModalPublicar
        aberto={publicando}
        aoFechar={() => setPublicando(false)}
        aoAguardarSalvamento={rascunho.descarregarOuFalhar}
        revisaoAtual={rascunho.revisaoAtual}
        seguiuSem={itensAviso}
        aoIrParaEtapa={(id) => {
          setPublicando(false);
          setEtapaId(id);
        }}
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
      {!naUpp && <ModalWebhookAgente agente={webhookAberto ? { id: agenteId, nome: agente.nome } : null} aoFechar={() => setWebhookAberto(false)} aoAlterado={() => recarregarDetalheRef.current()} />}
      <ModalDuplicar limite={perfil.limites['identidade.nome']} agente={duplicando ? { id: agenteId, nome: agente.nome } : null} aoFechar={() => setDuplicando(false)} aoDuplicado={(novoId) => { setDuplicando(false); router.push(`${raiz}/${novoId}`); }} />
      <ModalConfirmacao
        aberto={arquivando}
        aoFechar={() => setArquivando(false)}
        aoConfirmar={alternarArquivamento}
        carregando={acaoCarregando}
        erro={erroAcao}
        destrutivo={!arquivado}
        titulo={textosArquivar.titulo}
        rotuloConfirmar={textosArquivar.rotuloConfirmar}
        descricao={textosArquivar.descricao}
      />
    </ProvedorEditor>
  );
}

import { useEditor } from './_editor/contexto';

/** Área da Upp: os campos desta etapa que o cliente não vê, para a pessoa contar na nota o que mudou neles. Texto aprovado pelo João em 21/12. */
function OcultosAoCliente({ campos }: { campos: string[] }) {
  const { agente } = useEditor();
  const nomes = campos.filter((c) => agente.perfil.ocultosAoCliente?.includes(c)).map((c) => ROTULO_CAMPO[c] ?? c);
  if (nomes.length === 0) return null;
  return (
    <p className="u-help u-agente-espaco">
      {nomes.length === 1 ? 'O cliente não vê este campo' : 'O cliente não vê estes campos'}: {nomes.join(', ')}.
    </p>
  );
}

/** Pendencias da etapa vindas de /validation, menos as que ja aparecem marcadas no proprio campo. */
function PendenciasDaEtapa({ id, naTela }: { id: IdEtapa; naTela: ReadonlyArray<{ id: string }> }) {
  const { validacao, agente } = useEditor();
  if (id === 'revisao' || id === 'empresa') return null; // 'revisao' ainda vem de /validation, mas nao e mais uma etapa da tela
  const camposMarcados = new Set(agente.pendencias.map((p) => p.campo).filter(Boolean));
  // A etapa do objetivo escondida neste agente: a pendência dela aparece no passo 1.
  const lista = (validacao?.etapas.filter((e) => etapaDaPendencia(e.id, naTela) === id).flatMap((e) => e.pendencias) ?? []).filter((p) => !(p.campo && camposMarcados.has(p.campo)));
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
    case 'objetivo':
      return <EtapaObjetivo />;
    case 'empresa':
      return null;
    case 'identidade':
      return <EtapaIdentidade />;
    case 'regras':
      return <EtapaRegras />;
    case 'conhecimento':
      return <EtapaConhecimento />;
    case 'respostas':
      return <EtapaFormatacao />;
    case 'habilidades':
      return <EtapaHabilidades />;
    case 'horarios':
      return <EtapaHorarioEquipe />;
    case 'tom': // etapa antiga: o conteudo vive em 'identidade'
    case 'ia': // etapa antiga: o conteudo vive em 'respostas'
      return null;
    case 'revisao':
      return null;
  }
}
