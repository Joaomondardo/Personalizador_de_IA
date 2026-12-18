'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alerta, Botao, CaixaSelecao, Campo, EstadoErro, EstadoVazio, Modal, ModalConfirmacao, Select, Selo, Tabela, useToast, type StatusSelo } from '@/componentes';
import { codigoDeErro, mensagemDeErro } from '@/lib/erros';
import { formatarDataHora } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { ROTULO_CANAL } from '../../../../_api/agentes';
import { MAXIMO_LOTE, ROTULO_BLOQUEIO, ROTULO_CODIGO_FALHA, ROTULO_STATUS_FALHA, falhasApi, type ItemFalha, type ResultadoLote, type StatusFalha } from '../../../../_api/falhas';
import { webhooksApi } from '../../../../_api/webhooks';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

const POR_PAGINA = 25;
const STATUS_ORDEM: StatusFalha[] = ['PENDENTE', 'REPROCESSANDO', 'REPROCESSADA', 'DESCARTADA', 'EXPIRADA'];
const SELO_STATUS: Record<StatusFalha, StatusSelo> = { PENDENTE: 'pendente', REPROCESSANDO: 'info', REPROCESSADA: 'concluido', DESCARTADA: 'inativo', EXPIRADA: 'inativo' };
const TEXTO_REPROCESSAR = 'O contato receberá uma resposta nova do agente, usando a versão publicada atual.';

/** Tempo que falta para a falha ser apagada. */
function tempoRestante(expiraEm: string, agora: number): string {
  const t = new Date(expiraEm).getTime();
  if (Number.isNaN(t)) return 'Não informado';
  const min = Math.floor((t - agora) / 60000);
  if (min <= 0) return 'Vencida';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

function motivoDe(codigo: string | undefined): string {
  return (codigo && ROTULO_BLOQUEIO[codigo]) || 'Não foi possível reprocessar.';
}

/** Por que a linha nao pode ser reprocessada (texto simples, tambem usado pelos botoes desligados). */
function motivoDaLinha(f: ItemFalha): string {
  if (f.motivoBloqueio) return motivoDe(f.motivoBloqueio);
  if (f.status === 'REPROCESSANDO') return 'Já está sendo reprocessada';
  if (f.status === 'REPROCESSADA') return 'Já foi reprocessada';
  if (f.status === 'DESCARTADA') return 'Foi descartada';
  if (f.status === 'EXPIRADA') return ROTULO_BLOQUEIO.FALHA_EXPIRADA;
  return 'Esta falha não pode ser reprocessada';
}

type Alvo = { tipo: 'um'; falha: ItemFalha } | { tipo: 'lote'; ids: string[] } | { tipo: 'descartar'; falha: ItemFalha };

/** Falhas de mensagem da empresa (so a conta Upp). A tela nunca mostra texto, nome ou telefone do contato. */
export function AbaFalhas({ tenantId }: { tenantId: string }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [agenteId, setAgenteId] = useState('');
  const [status, setStatus] = useState<StatusFalha | ''>('PENDENTE');
  const lista = useCarregar((s) => falhasApi.listar(tenantId, { agenteId, status, limite: POR_PAGINA }, s), [tenantId, agenteId, status]);
  const agentes = useCarregar((s) => webhooksApi.listar(tenantId, s), [tenantId]);

  const [extras, setExtras] = useState<ItemFalha[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [selecionadas, setSelecionadas] = useState<ReadonlySet<string>>(new Set());
  const [avisoLimite, setAvisoLimite] = useState(false);
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoLote | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  // "Expira em" se atualiza sozinho a cada minuto.
  useEffect(() => {
    const t = window.setInterval(() => setAgora(Date.now()), 60000);
    return () => window.clearInterval(t);
  }, []);

  // Nova primeira pagina (filtro mudou ou recarga): descarta as paginas extras e a selecao.
  useEffect(() => {
    setExtras([]);
    setCursor(lista.dados?.proximoCursor ?? null);
    setSelecionadas(new Set());
    setAvisoLimite(false);
  }, [lista.dados]);

  const itens = useMemo(() => {
    const vistos = new Set<string>();
    return [...(lista.dados?.itens ?? []), ...extras].filter((i) => (vistos.has(i.id) ? false : (vistos.add(i.id), true)));
  }, [lista.dados, extras]);
  const porId = useMemo(() => new Map(itens.map((i) => [i.id, i])), [itens]);
  const selecionaveis = itens.filter((i) => i.reprocessavel);

  const opcoesAgente = (agentes.dados?.itens ?? []).map((a) => ({ valor: a.agenteId, rotulo: a.nome }));
  const opcoesStatus = STATUS_ORDEM.map((s) => ({ valor: s, rotulo: ROTULO_STATUS_FALHA[s] }));
  const filtrando = agenteId !== '' || status !== 'PENDENTE';

  async function carregarMais() {
    if (!cursor) return;
    setCarregandoMais(true);
    try {
      const p = await falhasApi.listar(tenantId, { agenteId, status, limite: POR_PAGINA, cursor });
      setExtras((e) => [...e, ...p.itens]);
      setCursor(p.proximoCursor);
    } catch (e) {
      if (!tratarErro(e)) toast.erro(mensagemDeErro(e));
    } finally {
      setCarregandoMais(false);
    }
  }

  function alternar(id: string, marcar: boolean) {
    const novo = new Set(selecionadas);
    if (!marcar) {
      novo.delete(id);
      setAvisoLimite(false);
    } else if (novo.size >= MAXIMO_LOTE) {
      setAvisoLimite(true);
      return;
    } else {
      novo.add(id);
    }
    setSelecionadas(novo);
  }

  function alternarTodas(marcar: boolean) {
    if (!marcar) {
      setSelecionadas(new Set());
      setAvisoLimite(false);
      return;
    }
    setSelecionadas(new Set(selecionaveis.slice(0, MAXIMO_LOTE).map((i) => i.id)));
    setAvisoLimite(selecionaveis.length > MAXIMO_LOTE);
  }

  function abrir(a: Alvo) {
    setErroAcao(null);
    setAlvo(a);
  }

  async function confirmar() {
    if (!alvo) return;
    setOcupado(true);
    setErroAcao(null);
    try {
      if (alvo.tipo === 'um') {
        await falhasApi.reprocessar(tenantId, alvo.falha.id);
        toast.sucesso('A mensagem foi enviada para reprocessamento. O agente responde em instantes.');
      } else if (alvo.tipo === 'descartar') {
        await falhasApi.descartar(tenantId, alvo.falha.id);
        toast.sucesso('Falha descartada. Essa mensagem não será respondida.');
      } else {
        setResultado(await falhasApi.reprocessarLote(tenantId, alvo.ids));
      }
      setAlvo(null);
      lista.recarregarSilencioso();
    } catch (e) {
      if (tratarErro(e)) return;
      const codigo = codigoDeErro(e);
      setErroAcao(codigo && ROTULO_BLOQUEIO[codigo] ? `Não foi possível: ${ROTULO_BLOQUEIO[codigo].toLowerCase()}.` : mensagemDeErro(e));
      if (codigo && ROTULO_BLOQUEIO[codigo]) lista.recarregarSilencioso();
    } finally {
      setOcupado(false);
    }
  }

  const todasMarcadas = selecionaveis.length > 0 && selecionaveis.slice(0, MAXIMO_LOTE).every((i) => selecionadas.has(i.id));

  return (
    <div className="u-stack">
      <p className="u-apoio">
        Aqui ficam as mensagens que o agente não conseguiu responder. Elas são guardadas por 24 horas, para você tentar de novo. O conteúdo da conversa não aparece nesta tela.
      </p>

      <div className="u-toolbar">
        <div style={{ minWidth: '12rem', flex: '1 1 12rem', maxWidth: '18rem' }}>
          <Campo rotulo="Agente" semMargem>
            <Select opcoes={opcoesAgente} valor={agenteId} aoMudar={setAgenteId} opcaoVazia="Todos os agentes" carregando={agentes.carregando} erroCarregar={agentes.erro ? 'Não foi possível carregar os agentes.' : null} aoTentarDeNovo={agentes.recarregar} />
          </Campo>
        </div>
        <div style={{ minWidth: '12rem', flex: '1 1 12rem', maxWidth: '18rem' }}>
          <Campo rotulo="Situação" semMargem>
            <Select opcoes={opcoesStatus} valor={status} aoMudar={(v) => setStatus(v as StatusFalha | '')} opcaoVazia="Todas as situações" />
          </Campo>
        </div>
        <div style={{ marginLeft: 'auto', alignSelf: 'flex-end' }}>
          <Botao
            variante="primary"
            disabled={selecionadas.size === 0}
            onClick={() => abrir({ tipo: 'lote', ids: Array.from(selecionadas) })}
          >
            {selecionadas.size > 0 ? `Reprocessar selecionadas (${selecionadas.size})` : 'Reprocessar selecionadas'}
          </Botao>
        </div>
      </div>

      {avisoLimite && <Alerta tom="warning">Você pode reprocessar até {MAXIMO_LOTE} mensagens por vez. Reprocesse essas e depois escolha as próximas.</Alerta>}

      {lista.erro ? (
        <EstadoErro aoTentarDeNovo={lista.recarregar} tentando={lista.recarregando} mensagem="Não foi possível carregar as falhas da empresa." />
      ) : (
        <Tabela
          legenda="Mensagens que o agente não conseguiu responder"
          carregando={lista.carregando}
          linhas={itens}
          chave={(f) => f.id}
          selecionadas={selecionadas}
          vazio={
            filtrando ? (
              <EstadoVazio nivel="tabela" icone="busca" titulo="Nenhuma falha encontrada" descricao="Nenhuma falha combina com o filtro escolhido." acao={<Botao variante="outline-primary" onClick={() => { setAgenteId(''); setStatus('PENDENTE'); }}>Limpar filtros</Botao>} />
            ) : (
              <EstadoVazio nivel="tabela" icone="sucesso" titulo="Nenhuma falha pendente" descricao="Quando um agente não conseguir responder uma mensagem, ela aparece aqui por 24 horas." />
            )
          }
          colunas={[
            {
              id: 'marcar',
              cabecalho: (
                <CaixaSelecao
                  rotulo={<span className="u-sr-only">Selecionar todas as falhas que podem ser reprocessadas (até {MAXIMO_LOTE})</span>}
                  checked={todasMarcadas}
                  disabled={selecionaveis.length === 0}
                  onChange={(e) => alternarTodas(e.target.checked)}
                />
              ),
              celula: (f) => (
                <CaixaSelecao
                  rotulo={<span className="u-sr-only">{`Selecionar a falha de ${f.agenteNome} em ${formatarDataHora(f.criadoEm)}`}</span>}
                  checked={selecionadas.has(f.id)}
                  disabled={!f.reprocessavel}
                  onChange={(e) => alternar(f.id, e.target.checked)}
                />
              ),
            },
            { id: 'quando', cabecalho: 'Data e hora', larguraMinima: '9rem', celula: (f) => formatarDataHora(f.criadoEm) },
            { id: 'agente', cabecalho: 'Agente', larguraMinima: '10rem', celula: (f) => <strong style={{ fontWeight: 'var(--up-font-weight-medium)', color: 'var(--up-text-heading)', overflowWrap: 'anywhere' }}>{f.agenteNome}</strong> },
            { id: 'canal', cabecalho: 'Canal', celula: (f) => ROTULO_CANAL[f.canalTipo] ?? f.canalTipo },
            { id: 'motivo', cabecalho: 'Motivo', larguraMinima: '10rem', celula: (f) => ROTULO_CODIGO_FALHA[f.codigo] ?? 'Erro não identificado' },
            { id: 'tentativas', cabecalho: 'Tentativas', alinhamento: 'centro', celula: (f) => f.tentativasReprocesso },
            { id: 'expira', cabecalho: 'Expira em', celula: (f) => (f.status === 'PENDENTE' || f.status === 'REPROCESSANDO' ? tempoRestante(f.expiraEm, agora) : <span className="u-apoio">Não se aplica</span>) },
            {
              id: 'situacao',
              cabecalho: 'Situação',
              larguraMinima: '12rem',
              celula: (f) => (
                <div>
                  <Selo status={SELO_STATUS[f.status]}>{ROTULO_STATUS_FALHA[f.status]}</Selo>
                  {!f.reprocessavel && f.status === 'PENDENTE' && <div className="u-linha-campo__apoio" id={`motivo-${f.id}`}>{motivoDaLinha(f)}</div>}
                </div>
              ),
            },
            {
              id: 'acoes',
              cabecalho: 'Ações',
              rotuloOculto: true,
              alinhamento: 'direita',
              larguraMinima: '15rem',
              celula: (f) => {
                const motivo = f.reprocessavel ? undefined : motivoDaLinha(f);
                const descricao = motivo ? `motivo-${f.id}` : undefined;
                return (
                  <div className="u-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                    <Botao variante="outline-primary" tamanho="sm" disabled={!f.reprocessavel} title={motivo} aria-describedby={descricao} aria-label={`Reprocessar a falha de ${f.agenteNome} em ${formatarDataHora(f.criadoEm)}${motivo ? ` (indisponível: ${motivo.toLowerCase()})` : ''}`} onClick={() => abrir({ tipo: 'um', falha: f })}>
                      Reprocessar
                    </Botao>
                    <Botao variante="secondary" tamanho="sm" disabled={!f.reprocessavel} title={motivo} aria-label={`Descartar a falha de ${f.agenteNome} em ${formatarDataHora(f.criadoEm)}${motivo ? ` (indisponível: ${motivo.toLowerCase()})` : ''}`} onClick={() => abrir({ tipo: 'descartar', falha: f })}>
                      Descartar
                    </Botao>
                  </div>
                );
              },
            },
          ]}
        />
      )}

      {cursor && !lista.erro && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <Botao variante="outline-primary" onClick={carregarMais} carregando={carregandoMais} textoCarregando="Carregando...">
            Carregar mais
          </Botao>
        </div>
      )}

      <ModalConfirmacao
        aberto={alvo?.tipo === 'um'}
        aoFechar={() => setAlvo(null)}
        aoConfirmar={confirmar}
        carregando={ocupado}
        erro={erroAcao}
        destrutivo={false}
        titulo="Reprocessar esta mensagem?"
        rotuloConfirmar="Reprocessar"
        descricao={<p>{TEXTO_REPROCESSAR}</p>}
      />
      <ModalConfirmacao
        aberto={alvo?.tipo === 'lote'}
        aoFechar={() => setAlvo(null)}
        aoConfirmar={confirmar}
        carregando={ocupado}
        erro={erroAcao}
        destrutivo={false}
        titulo={alvo?.tipo === 'lote' ? `Reprocessar ${alvo.ids.length === 1 ? '1 mensagem' : `${alvo.ids.length} mensagens`}?` : 'Reprocessar mensagens?'}
        rotuloConfirmar="Reprocessar"
        descricao={<p>Cada contato receberá uma resposta nova do agente, usando a versão publicada atual. As respostas saem uma de cada vez, com um pequeno intervalo.</p>}
      />
      <ModalConfirmacao
        aberto={alvo?.tipo === 'descartar'}
        aoFechar={() => setAlvo(null)}
        aoConfirmar={confirmar}
        carregando={ocupado}
        erro={erroAcao}
        titulo="Descartar esta falha?"
        rotuloConfirmar="Descartar"
        descricao={<p>O contato não receberá resposta para essa mensagem. Não dá para desfazer.</p>}
      />

      <Modal
        aberto={resultado !== null}
        aoFechar={() => setResultado(null)}
        titulo="Resultado do reprocessamento"
        tamanho="md"
        rodape={<Botao onClick={() => setResultado(null)} data-foco-inicial>Fechar</Botao>}
      >
        {resultado && (
          <div className="u-stack">
            <p>
              <strong>{resultado.aceitos === 1 ? '1 mensagem aceita' : `${resultado.aceitos} mensagens aceitas`}</strong> para reprocessamento
              {resultado.recusados.length > 0 && (
                <>
                  ; <strong>{resultado.recusados.length === 1 ? '1 recusada' : `${resultado.recusados.length} recusadas`}</strong>
                </>
              )}
              .
            </p>
            {resultado.recusados.length > 0 && (
              <ul className="u-stack" style={{ paddingLeft: 'var(--up-space-5)', margin: 0 }}>
                {resultado.recusados.map((r) => {
                  const f = porId.get(r.id);
                  return (
                    <li key={r.id}>
                      {f ? `${f.agenteNome}, ${formatarDataHora(f.criadoEm)}` : 'Mensagem'}: {motivoDe(r.motivo).toLowerCase()}.
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
