'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alerta, Botao, EstadoErro, Esqueleto, Icone, Selo } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { useMedia } from '@/lib/usarMedia';
import { detalhesDe } from '../../../../_api/agentes-http';
import { NOMES_ACAO, TEXTO_ENCERRAMENTO, type AcaoSimulada, type ConsumoTeste, type EstadoTeste, type FonteConsultada, type MensagemTeste, type PendenciaTeste, type RespostaTeste } from '../../../../_api/teste';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { SimularSituacao, errosDaSimulacao, type ValoresSimulacao } from './SimularSituacao';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { etapaDaPendencia } from '../_editor/vocabulario';
import { brasiliaLocal, instanteDeBrasilia } from '../_editor/horario-equipe';
import type { FaixaEquipe } from '../../../../_api/agentes';

type ItemChat =
  | { tipo: 'mensagem'; m: MensagemTeste }
  | { tipo: 'sistema'; id: string; texto: string }
  | { tipo: 'falha'; id: string; texto: string }
  | { tipo: 'encerrada'; id: string; texto: string };

/** Limite do servidor por mensagem de teste. */
const MENSAGEM_MAX = 4000;

interface Props {
  agenteId: string;
  /** Rascunho sem pendencia bloqueante (GET /validation). */
  podeTestar: boolean;
  /** Pendencias que bloqueiam o teste, cada uma com a etapa onde se resolve (quando ha). */
  motivosBloqueio: Array<{ mensagem: string; etapa?: string }>;
  /** Etapas que existem na tela deste agente: so para elas o botao "Ir para a etapa" aparece. */
  etapas?: Array<{ id: string; curto: string }>;
  aoIrParaEtapa?: (id: string) => void;
  /** Pode enviar mensagens de teste (falso enquanto o agente esta arquivado). */
  podeEnviar: boolean;
  testeValido: boolean;
  /** Grava o que foi digitado no editor antes de testar, para o teste usar o rascunho de agora. */
  aoAguardarSalvamento: () => Promise<void>;
  /** O teste mudou (resposta recebida, conversa reiniciada): o editor atualiza estado e validacao. */
  aoTesteMudou: () => void;
  /** Atraso de digitacao do agente (`ia.envio`), so para a nota: o teste nao o aplica. */
  atrasoDigitacao?: number;
  /** Destinos do limite de transferencia do rascunho (pode estar vazio): ajudam a nomear o marcador "Atendimento transferido para ...". */
  destinos?: Array<{ chave: string; nome: string }>;
  /** O agente le os numeros dos agentes de IA (Gestores): no teste a lista de quem pode conversar nao e conferida, e a nota avisa. */
  leNumerosDosAgentes?: boolean;
  aoFechar?: () => void;
  /** Faixas do horário da equipe do rascunho: o chat mostra se a equipe está dentro ou fora, pelo horário simulado. */
  faixasEquipe?: FaixaEquipe[];
}

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
function hora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : HORA.format(d);
}

/** Transferir e concluir ja aparecem no marcador do fim da conversa; o detalhe delas cita a chave interna do destino e nao vai para a tela. */
const ACOES_TRANSFERIR = ['transferir_atendimento', 'transferir_para_equipe', 'transferir_para_atendente'];
const ACOES_QUE_ENCERRAM = [...ACOES_TRANSFERIR, 'concluir_atendimento'];

function textoAcao(a: AcaoSimulada): string {
  const nome = NOMES_ACAO[a.acao] ?? a.acao;
  const detalhe = a.detalhe && !(a.sucesso && ACOES_QUE_ENCERRAM.includes(a.acao)) ? `: ${a.detalhe}` : '';
  const prefixo = a.simulada ? 'Ação simulada' : 'Ação';
  return `${prefixo}: ${nome}${detalhe}${a.sucesso ? '' : ' (não foi concluída)'}`;
}

/** Marcador discreto depois da despedida. O nome do destino so aparece quando a resposta do teste o traz (ou a chave usada bate com um destino do limite); sem isso, nada e inventado. */
function textoEncerramento(r: RespostaTeste, destinos: Array<{ chave: string; nome: string }>): string {
  if (r.encerramento === 'transferido') {
    const chamadas = (r.mensagensAgente ?? (r.mensagemAgente ? [r.mensagemAgente] : [])).flatMap((m) => m.detalhes?.ferramentas ?? []).filter((f) => ACOES_TRANSFERIR.includes(f.nome));
    const lerTexto = (o: unknown, campo: string): string | undefined => {
      const v = o && typeof o === 'object' ? (o as Record<string, unknown>)[campo] : undefined;
      return typeof v === 'string' && v.trim() ? v.trim() : undefined;
    };
    for (const f of chamadas) {
      const nomeNaResposta = lerTexto(f.resultado, 'destinoNome') ?? lerTexto(f.resultado, 'nome') ?? lerTexto(f.argumentos, 'destinoNome') ?? lerTexto(f.argumentos, 'nome');
      if (nomeNaResposta) return `Atendimento transferido para ${nomeNaResposta}`;
      const chave = lerTexto(f.argumentos, 'destino');
      const destino = chave ? destinos.find((d) => d.chave === chave) : undefined;
      if (destino) return `Atendimento transferido para ${destino.nome}`;
    }
    return 'Atendimento transferido';
  }
  if (r.encerramento === 'concluido') return 'Atendimento concluído';
  return TEXTO_ENCERRAMENTO.nao_confirmado;
}

function Fontes({ fontes }: { fontes: FonteConsultada[] }) {
  // Mesma fonte consultada mais de uma vez aparece uma vez so.
  const unicas = fontes.filter((f, i) => fontes.findIndex((g) => g.baseNome === f.baseNome && g.titulo === f.titulo) === i);
  const rotulo = (f: FonteConsultada) => (f.titulo ? `${f.baseNome}: ${f.titulo}` : f.baseNome);
  const comTrecho = unicas.some((f) => f.trecho);
  if (!comTrecho) {
    return (
      <p className="u-teste-fontes">
        <Icone nome="livro" />
        Fonte: {unicas.map(rotulo).join('; ')}
      </p>
    );
  }
  return (
    <details className="u-teste-fontes">
      <summary>
        <Icone nome="livro" />
        Fonte: {unicas.map(rotulo).join('; ')}
      </summary>
      <ul>
        {unicas.map((f, i) => (
          <li key={i}>
            <strong>{rotulo(f)}</strong>
            {f.trecho && <q className="u-teste-fontes__trecho">{f.trecho}</q>}
          </li>
        ))}
      </ul>
    </details>
  );
}

function texto(v: unknown): string {
  if (v === null || v === undefined) return 'sem valor';
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

/** So aparece para a Upp (a API so envia `detalhes` a ela). Recolhido por padrao. */
function Detalhes({ m, consumo }: { m: MensagemTeste; consumo?: ConsumoTeste }) {
  const d = m.detalhes;
  if (!d) return null;
  return (
    <details className="u-teste-fontes u-teste-detalhes">
      <summary>
        <Icone nome="info" />
        Ver detalhes
      </summary>
      <dl className="u-teste-detalhes__lista">
        <div>
          <dt>Duração</dt>
          <dd>{d.duracaoMs < 1000 ? `${d.duracaoMs} ms` : `${(d.duracaoMs / 1000).toFixed(1).replace('.', ',')} s`}</dd>
        </div>
        {consumo && (
          <div>
            <dt>Consumo</dt>
            <dd>
              {consumo.tokensEntrada} tokens de entrada e {consumo.tokensSaida} de saída, {consumo.chamadasModelo === 1 ? '1 chamada' : `${consumo.chamadasModelo} chamadas`} ao modelo{consumo.modelo ? ` (${consumo.modelo})` : ''}
            </dd>
          </div>
        )}
        <div>
          <dt>Ferramentas usadas</dt>
          <dd>
            {d.ferramentas.length === 0 ? (
              'Nenhuma'
            ) : (
              <ul>
                {d.ferramentas.map((f, i) => (
                  <li key={i}>
                    <strong>{NOMES_ACAO[f.nome] ?? f.nome}</strong>
                    <span className="u-teste-detalhes__valor">Pedido: {texto(f.argumentos)}</span>
                    <span className="u-teste-detalhes__valor">Resultado: {texto(f.resultado)}</span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        {d.trechos.length > 0 && (
          <div>
            <dt>Trechos consultados</dt>
            <dd>
              <ul>
                {d.trechos.map((t, i) => (
                  <li key={i}>
                    <strong>{t.fonte}</strong>
                    <q className="u-teste-fontes__trecho">{t.texto}</q>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </details>
  );
}

function Bolha({ m, consumo }: { m: MensagemTeste; consumo?: ConsumoTeste }) {
  const doAgente = m.papel === 'agente';
  return (
    <div className={doAgente ? 'u-bolha-linha u-bolha-linha--agente' : 'u-bolha-linha u-bolha-linha--usuario'}>
      <span className="u-sr-only">{doAgente ? 'O agente disse:' : 'Você disse:'}</span>
      <div className={doAgente ? 'u-bolha u-bolha--agente' : 'u-bolha u-bolha--usuario'}>
        {m.texto}
        <span className="u-bolha__hora">{hora(m.criadoEm)}</span>
      </div>
      {m.acoes?.map((a, i) => (
        <p key={i} className="u-teste-acao">
          <Icone nome="info" />
          {textoAcao(a)}
        </p>
      ))}
      {m.fontes && m.fontes.length > 0 && <Fontes fontes={m.fontes} />}
      {m.detalhes && <Detalhes m={m} consumo={consumo} />}
    </div>
  );
}

function textoFormatacaoNaoAplicada(motivo: string | null): string {
  if (motivo === 'resposta_longa') return 'A resposta é longa demais para ser dividida; ela seria enviada em uma mensagem só.';
  if (motivo === 'motor_sem_formatador') return 'A formatação está indisponível no momento; a resposta seria enviada em uma mensagem só.';
  return 'A formatação não foi aplicada nesta resposta; ela seria enviada em uma mensagem só.';
}

let contador = 0;
const idLocal = () => `local-${(contador += 1)}`;

export function PainelTeste({ agenteId, podeTestar, motivosBloqueio, etapas = [], aoIrParaEtapa, podeEnviar, testeValido, aoAguardarSalvamento, aoTesteMudou, atrasoDigitacao = 0, destinos = [], leNumerosDosAgentes = false, aoFechar, faixasEquipe = [] }: Props) {
  const { tratarErro } = useSessao();
  const { teste, empresa, falar } = useAmbienteAgentes();
  const [rodada, setRodada] = useState(0);
  const estado = useCarregar((s) => teste.obter(agenteId, s), [agenteId, rodada, teste]);
  const [itens, setItens] = useState<ItemChat[]>([]);
  const [conversaId, setConversaId] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const toque = useMedia('(pointer: coarse)');
  const [digitando, setDigitando] = useState(false);
  const [erro, setErro] = useState<{ tom: 'danger' | 'warning' | 'info'; titulo: string; texto: string; lista?: string[] } | null>(null);
  const [demonstracao, setDemonstracao] = useState(false);
  // Comeca com o que o servidor disse ao abrir; qualquer envio ou reinicio abre sessao com o rascunho atual.
  const [rascunhoMudou, setRascunhoMudou] = useState(false);
  // Consumo por mensagem do agente (so a Upp o ve, dentro de "Ver detalhes").
  const [consumos, setConsumos] = useState<Record<string, ConsumoTeste>>({});
  const [reiniciando, setReiniciando] = useState(false);
  // Simulacao da sessao: contato. `aplicada` e o que a API ja tem (para avisar que a mudanca vale na proxima mensagem).
  const [sim, setSim] = useState<ValoresSimulacao>({ nome: '', telefone: '', agora: '' });
  const [simAplicada, setSimAplicada] = useState<ValoresSimulacao | null>(null);
  const [envios, setEnvios] = useState(0);
  const campo = useRef<HTMLTextAreaElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const aplicado = useRef<EstadoTeste | null>(null);
  const conversaAnterior = useRef<string | null>(null);
  conversaAnterior.current = conversaId;

  // Adota o historico do servidor uma vez por carga.
  useEffect(() => {
    const d = estado.dados;
    if (!d || aplicado.current === d) return;
    aplicado.current = d;
    // As mensagens da sessao ficam so em memoria no servidor: sem conversa (ou depois de a API reiniciar), o chat recomeca.
    const perdeuConversa = d.conversaId === null && conversaAnterior.current !== null;
    setConversaId(d.conversaId);
    setRascunhoMudou(d.desatualizada);
    setConsumos({});
    const doServidorSim: ValoresSimulacao = { nome: d.contatoTeste?.nome ?? '', telefone: d.contatoTeste?.telefone ?? '', agora: brasiliaLocal(d.agoraSimulado) };
    setSim(doServidorSim);
    setSimAplicada(doServidorSim);
    const doServidor: ItemChat[] = d.mensagens.map((m) => (m.papel === 'sistema' ? { tipo: 'sistema', id: m.id, texto: m.texto } : { tipo: 'mensagem', m }));
    setItens(perdeuConversa ? [{ tipo: 'sistema', id: idLocal(), texto: 'A conversa anterior não está mais disponível. O teste recomeçou.' }] : doServidor);
  }, [estado.dados]);

  useEffect(() => {
    // Só a caixa da conversa: `scrollIntoView` rolaria também a página, que voltava ao topo quando a conversa terminava de carregar.
    const caixa = fim.current?.closest('.u-teste__corpo');
    if (caixa) caixa.scrollTop = caixa.scrollHeight;
  }, [itens, digitando]);

  // As pendencias vieram na abertura do teste. Se a validacao viva passou de "nao pode testar" para "pode", elas ja foram resolvidas.
  const [pendenciasResolvidas, setPendenciasResolvidas] = useState(false);
  const podiaTestar = useRef(podeTestar);
  useEffect(() => {
    if (!podiaTestar.current && podeTestar) {
      setPendenciasResolvidas(true);
      setErro((e) => (e && e.titulo === 'O teste está bloqueado' ? null : e));
    }
    if (!podeTestar) setPendenciasResolvidas(false);
    podiaTestar.current = podeTestar;
  }, [podeTestar]);
  useEffect(() => setPendenciasResolvidas(false), [estado.dados]);

  const pendenciasServidor: PendenciaTeste[] = pendenciasResolvidas ? [] : (estado.dados?.pendencias ?? []).filter((p) => p.bloqueante !== false);
  const bloqueado = !podeTestar || pendenciasServidor.length > 0;
  const errosSim = errosDaSimulacao(sim);
  const simInvalida = Object.keys(errosSim).length > 0;
  const simAlterada = simAplicada !== null && (sim.nome.trim() !== simAplicada.nome.trim() || sim.telefone.trim() !== simAplicada.telefone.trim() || sim.agora !== simAplicada.agora);
  const motivos: Array<{ mensagem: string; etapa?: string }> = motivosBloqueio.length ? motivosBloqueio : pendenciasServidor.map((p) => ({ mensagem: p.mensagem, etapa: p.etapa ? etapaDaPendencia(p.etapa, etapas) : undefined }));

  const enviar = useCallback(async () => {
    const mensagem = texto.trim();
    if (!mensagem || digitando || bloqueado || !podeEnviar || simInvalida) return;
    const otimista: MensagemTeste = { id: idLocal(), papel: 'usuario', texto: mensagem, criadoEm: new Date().toISOString() };
    setItens((l) => [...l, { tipo: 'mensagem', m: otimista }]);
    setTexto('');
    setErro(null);
    setDigitando(true);
    try {
      await aoAguardarSalvamento();
      const r = await teste.enviar(agenteId, mensagem, conversaId, { contatoTeste: { nome: sim.nome, telefone: sim.telefone }, ...(sim.agora ? { agoraSimulado: instanteDeBrasilia(sim.agora) } : {}) });
      setSimAplicada(sim);
      setEnvios((x) => x + 1);
      // A API abriu outra sessao (rascunho mudou, memoria perdida): o historico antigo nao vale mais.
      const recomecou = Boolean(conversaId) && r.conversaId !== conversaId;
      setConversaId(r.conversaId);
      setRascunhoMudou(false);
      setDemonstracao(Boolean(r.demonstracao));
      // Varias bolhas por resposta (formatacao); sem `mensagensAgente`, a API antiga manda so a primeira.
      const bolhasDoAgente = r.mensagensAgente && r.mensagensAgente.length > 0 ? r.mensagensAgente : r.mensagemAgente ? [r.mensagemAgente] : [];
      if (r.mensagemAgente && r.consumo) {
        const id = r.mensagemAgente.id;
        const consumo = r.consumo;
        setConsumos((c) => ({ ...(recomecou ? {} : c), [id]: consumo }));
      } else if (recomecou) setConsumos({});
      setItens((l) => {
        const anteriores: ItemChat[] = recomecou ? [{ tipo: 'sistema', id: idLocal(), texto: 'O rascunho mudou ou a conversa anterior não está mais disponível. O teste recomeçou com a versão atual.' }] : l;
        const base = anteriores.filter((x) => !(x.tipo === 'mensagem' && x.m.id === otimista.id));
        const novos: ItemChat[] = [{ tipo: 'mensagem', m: r.mensagemUsuario ?? otimista }];
        for (const m of bolhasDoAgente) novos.push({ tipo: 'mensagem', m });
        if (r.formatacao && (r.formatacao.status === 'falhou' || r.formatacao.status === 'ignorada') && r.formatacao.motivo !== 'resposta_curta') novos.push({ tipo: 'sistema', id: idLocal(), texto: textoFormatacaoNaoAplicada(r.formatacao.motivo) });
        if (r.status === 'falha') novos.push({ tipo: 'falha', id: idLocal(), texto: r.mensagemFalha || 'O agente não conseguiu responder desta vez.' });
        if (r.encerramento) novos.push({ tipo: 'encerrada', id: idLocal(), texto: textoEncerramento(r, destinos) });
        return [...base, ...novos];
      });
      aoTesteMudou();
    } catch (e) {
      // Nao perde o que foi digitado: a mensagem volta para o campo.
      setItens((l) => l.filter((x) => !(x.tipo === 'mensagem' && x.m.id === otimista.id)));
      setTexto(mensagem);
      if (!tratarErro(e)) {
        if (e instanceof ErroApi && e.codigo === 'TESTE_BLOQUEADO') {
          const lista = (detalhesDe<{ pendencias?: Array<{ mensagem?: string }> }>(e)?.pendencias ?? []).map((p) => p.mensagem ?? '').filter(Boolean);
          setErro({ tom: 'warning', titulo: 'O teste está bloqueado', texto: e.message, lista });
        } else if (e instanceof ErroApi && e.codigo === 'TESTE_EM_ANDAMENTO') {
          setErro({ tom: 'info', titulo: 'Já existe um teste em andamento', texto: 'Espere a resposta do agente e envie de novo.' });
        } else if (e instanceof ErroApi && e.codigo === 'TESTES_SIMULTANEOS') {
          setErro({ tom: 'info', titulo: 'Testes em andamento', texto: falar('Já há dois testes em andamento na sua empresa. Tente de novo em alguns segundos.') });
        } else if (e instanceof ErroApi && e.codigo === 'COTA_TESTE_ATINGIDA') {
          const limite = detalhesDe<{ limiteDiario?: number }>(e)?.limiteDiario;
          const quanto = typeof limite === 'number' ? `${new Intl.NumberFormat('pt-BR').format(limite)} mensagens de teste` : 'mensagens de teste';
          setErro({ tom: 'warning', titulo: 'Limite diário de testes atingido', // A Upp tem cota própria nesta empresa: o texto dela vem da API.
            texto: empresa ? e.message : `A empresa atingiu o limite de ${quanto} por dia. O limite renova amanhã.` });
        } else if (e instanceof ErroApi && e.codigo === 'TRAVA_INDISPONIVEL') {
          setErro({ tom: 'warning', titulo: 'O sistema está ocupado', texto: 'O sistema está ocupado agora. Tente de novo.' });
        } else if (e instanceof ErroApi && e.status === 403) {
          setErro({ tom: 'warning', titulo: 'Não foi possível testar o agente', texto: 'Esta conta não tem permissão para testar este agente. Abra o painel de novo pelo Uppchannel e tente outra vez.' });
        } else if (e instanceof ErroApi && (e.status === 404 || e.status === 501)) {
          setErro({ tom: 'danger', titulo: 'O chat de teste ainda não está disponível', texto: 'Tente de novo em instantes.' });
        } else {
          setErro({ tom: 'danger', titulo: 'Não foi possível enviar a mensagem', texto: mensagemDeErro(e) });
        }
      }
    } finally {
      setDigitando(false);
      // Devolve o foco ao campo para a próxima mensagem, mas só se a pessoa não foi para outro lugar enquanto esperava (ex.: abriu a janela
      // de publicar): tirar o foco dela deixaria quem usa teclado ou leitor de tela preso atrás da janela.
      window.setTimeout(() => {
        const foco = document.activeElement;
        if (!foco || foco === document.body || campo.current?.form?.contains(foco)) campo.current?.focus();
      }, 0);
    }
  }, [texto, digitando, bloqueado, podeEnviar, simInvalida, sim, aoAguardarSalvamento, agenteId, conversaId, aoTesteMudou, tratarErro]);

  async function reiniciar() {
    setReiniciando(true);
    setErro(null);
    try {
      await teste.reiniciar(agenteId);
      aplicado.current = null;
      setConversaId(null);
      setConsumos({});
      setItens([{ tipo: 'sistema', id: idLocal(), texto: 'O teste recomeçou. O agente não lembra da conversa anterior.' }]);
      setRodada((n) => n + 1);
      aoTesteMudou();
    } catch (e) {
      if (!tratarErro(e)) setErro({ tom: 'danger', titulo: 'Não foi possível reiniciar', texto: mensagemDeErro(e) });
    } finally {
      setReiniciando(false);
      campo.current?.focus();
    }
  }

  const vazio = itens.filter((i) => i.tipo === 'mensagem').length === 0;
  const indisponivel = estado.erro instanceof ErroApi && (estado.erro.status === 404 || estado.erro.status === 501);

  return (
    <section className="u-teste" aria-label="Chat de teste">
      <header className="u-teste__cab">
        <div className="u-teste__titulos">
          <h2 className="u-teste__titulo">Testar o agente</h2>
          <p className="u-teste__sub">Simule uma conversa real. Nada chega a clientes de verdade.</p>
        </div>
        <div className="u-row">
          <Botao variante="secondary" tamanho="sm" icone="recarregar" onClick={reiniciar} carregando={reiniciando} textoCarregando="Reiniciando..." disabled={digitando || !podeEnviar}>
            Reiniciar conversa
          </Botao>
          {aoFechar && <Botao soIcone icone="x" variante="ghost" tamanho="sm" aria-label="Fechar o teste" onClick={aoFechar} />}
        </div>
      </header>

      {/* Teste bloqueado: nada na tela manda escrever (a caixa fica desabilitada e as pendencias dizem o que falta). */}
      {(testeValido || !bloqueado) && (
        <div className="u-teste__estado">
          {testeValido ? <Selo status="ativo">Teste válido para este rascunho</Selo> : <Selo status="pendente">{estado.dados && estado.dados.hashDaSessao === null ? 'Este agente ainda não foi testado. Envie uma mensagem para testar.' : 'O rascunho mudou desde o último teste. Envie uma mensagem para testar de novo.'}</Selo>}
        </div>
      )}
      {rascunhoMudou && conversaId && !bloqueado && (
        <p className="u-teste__legenda u-teste__nota">O rascunho mudou depois desta conversa. Ao enviar a próxima mensagem, o teste recomeça com a versão atual.</p>
      )}
      {demonstracao && <div className="u-teste__demo"><Icone nome="info" />Respostas simuladas: ambiente de demonstração.</div>}
      {/* GA-1: texto aprovado pelo João em 21/12/2026. */}
      {leNumerosDosAgentes && <p className="u-teste__legenda u-teste__nota">No teste você vê os números. No WhatsApp, só os telefones de &ldquo;Quem pode conversar com o Gestor?&rdquo; recebem.</p>}

      {podeEnviar && simAplicada && <SimularSituacao faixasEquipe={faixasEquipe} valores={sim} aoMudar={setSim} alterado={simAlterada} desabilitado={digitando || bloqueado} recolherQuando={envios} />}

      <div className="u-teste__corpo">
        {estado.carregando ? (
          <div className="u-stack" role="status" aria-live="polite">
            <span className="u-sr-only">Carregando o teste</span>
            <Esqueleto altura="3rem" largura="70%" />
            <Esqueleto altura="3rem" largura="50%" />
          </div>
        ) : estado.erro ? (
          <EstadoErro titulo={indisponivel ? 'O chat de teste ainda não está disponível' : 'Não foi possível abrir o teste'} mensagem={indisponivel ? 'Estamos preparando esta parte. Tente de novo em instantes.' : mensagemDeErro(estado.erro)} aoTentarDeNovo={estado.recarregar} tentando={estado.recarregando} />
        ) : (
          <>
            {bloqueado && (
              <Alerta tom="warning" titulo="O teste está bloqueado">
                {motivos.length > 0 ? (
                  <ul className="u-teste__pendencias">
                    {motivos.map((m, i) => {
                      const etapa = m.etapa && aoIrParaEtapa ? etapas.find((e) => e.id === m.etapa) : undefined;
                      return (
                        <li key={i}>
                          {m.mensagem}
                          {etapa && (
                            // Texto aprovado pelo João em 21/12. O nome da etapa vai no nome acessivel, para os botoes nao ficarem iguais.
                            <Botao variante="outline-primary" tamanho="sm" iconeFinal="chevron-direita" aria-label={`Ir para a etapa ${etapa.curto}`} onClick={() => aoIrParaEtapa?.(etapa.id)}>
                              Ir para a etapa
                            </Botao>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  'Resolva as pendências do agente para poder testá-lo.'
                )}
              </Alerta>
            )}
            {atrasoDigitacao > 0 && <p className="u-teste__legenda">{`Simulação de digitação: ${atrasoDigitacao} s antes de cada mensagem (não aplicada no teste).`}</p>}
            <div className="u-bolhas" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversa de teste">
              {vazio && !bloqueado && <p className="u-teste__legenda">Escreva abaixo para conversar com o rascunho do agente.</p>}
              {itens.map((i) =>
                i.tipo === 'mensagem' ? (
                  <Bolha key={i.m.id} m={i.m} consumo={consumos[i.m.id]} />
                ) : i.tipo === 'sistema' ? (
                  <p key={i.id} className="u-bolha-sistema">{i.texto}</p>
                ) : i.tipo === 'encerrada' ? (
                  <p key={i.id} className="u-bolha-sistema"><Icone nome="sucesso" />{i.texto}</p>
                ) : (
                  <Alerta key={i.id} tom="danger" titulo="O agente não conseguiu responder">
                    {i.texto}
                    <span className="u-teste__legenda"> Em produção, o cliente receberia a mensagem de problemas configurada no agente.</span>
                  </Alerta>
                ),
              )}
              {digitando && (
                <div className="u-bolha-linha u-bolha-linha--agente" role="status">
                  <span className="u-sr-only">O agente está digitando</span>
                  <div className="u-bolha u-bolha--agente u-bolha--digitando" aria-hidden="true">
                    <span /><span /><span />
                  </div>
                </div>
              )}
              <div ref={fim} />
            </div>
          </>
        )}
      </div>

      {erro && (
        <div className="u-teste__erro">
          <Alerta tom={erro.tom} titulo={erro.titulo} aoFechar={() => setErro(null)}>
            {erro.texto}
            {erro.lista && erro.lista.length > 0 && (
              <ul className="u-agente-resumo__lista">
                {erro.lista.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            )}
          </Alerta>
        </div>
      )}

      <form
        className="u-teste__envio"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <label htmlFor={`teste-msg-${agenteId}`} className="u-sr-only">Mensagem para o agente</label>
        <textarea
          ref={campo}
          id={`teste-msg-${agenteId}`}
          className="u-input u-teste__campo"
          rows={2}
          value={texto}
          placeholder={bloqueado ? undefined : toque ? 'Escreva uma mensagem.' : 'Escreva uma mensagem. Enter envia, Shift+Enter quebra a linha.'}
          maxLength={MENSAGEM_MAX}
          disabled={!podeEnviar || bloqueado || Boolean(estado.erro)}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void enviar();
            }
          }}
        />
        <Botao type="submit" icone="enviar" aria-label="Enviar mensagem" soIcone disabled={!texto.trim() || digitando || bloqueado || !podeEnviar || simInvalida || Boolean(estado.erro)} />
      </form>
      {digitando && texto.trim() && <p className="u-teste__legenda u-teste__nota" role="status">Aguarde a resposta do agente para enviar esta mensagem.</p>}
      {texto.length >= MENSAGEM_MAX * 0.9 && <p className="u-teste__legenda u-teste__nota">{`${texto.length}/${MENSAGEM_MAX} caracteres (limite por mensagem).`}</p>}
      {simInvalida && podeEnviar && simAplicada && <p className="u-teste__legenda u-teste__nota">Corrija os campos de &ldquo;Simular situação&rdquo; para enviar.</p>}
    </section>
  );
}
