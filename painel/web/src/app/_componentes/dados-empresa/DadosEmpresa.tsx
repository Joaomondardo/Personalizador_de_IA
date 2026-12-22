'use client';

import '@/componentes/dados-empresa.css';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Alerta, AreaTexto, Botao, CaixaSelecao, Campo, Cartao, Entrada, EstadoErro, EstadoVazio, Gaveta, Modal, ModalConfirmacao, Selo, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { formatarDataHora } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { useGuardaNavegacao } from '@/lib/usarGuardaNavegacao';
import { CAMPOS_DADOS_EMPRESA, LIMITES_DADOS_EMPRESA, NOTA_MAXIMA_EMPRESA, dadosEmpresaApi, type CampoDadosEmpresa, type DadosEmpresa, type DetalheVersaoEmpresa } from '../../_api/empresas';
import { registroApi } from '../../_api/registro';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { QuadroRegistro } from '../registro/QuadroRegistro';
import { formatarCnpj } from './cnpj';
import { horariosIguais, normalizar, textoDoDia } from './horario';
import { HorarioFuncionamento } from './HorarioFuncionamento';
import { LinhaDoQueMudou, TEXTOS_DO_QUE_MUDOU } from '../../(app)/agentes/[id]/_componentes/ResumoPorEtapa';
import { CanaisContato } from './CanaisContato';
import { CompararVersoes, nomeDoCampo } from './CompararVersoes';
import { canaisIguaisNaTela, canaisParaTela, linhasDosCanais } from './canais';
import { ROTULOS_DO_REGISTRO, TEXTOS_CANAIS, TEXTOS_DADOS_EMPRESA as T, TEXTOS_HORARIO } from './textos';

/** 409 da API quando outra pessoa gravou depois que esta tela leu (EMP-3). */
const DESATUALIZADO = 'RASCUNHO_DESATUALIZADO';

interface DefinicaoCampo {
  campo: CampoDadosEmpresa;
  rotulo: string;
  ajuda?: string;
  /** Exigido para publicar (a API confere); o rascunho aceita em branco. */
  obrigatorio?: boolean;
  /** Linhas da area de texto; sem isto, entrada de uma linha. */
  linhas?: number;
  /** Sem contador: o CNPJ e conferido pela API (14 caracteres, com ou sem mascara). */
  semContador?: boolean;
}

const CAMPOS: readonly DefinicaoCampo[] = [
  { campo: 'razaoSocial', rotulo: T.razaoSocial, obrigatorio: true },
  { campo: 'nomeFantasia', rotulo: T.nomeFantasia, obrigatorio: true },
  { campo: 'cnpj', rotulo: T.cnpj, obrigatorio: true, semContador: true },
  { campo: 'setor', rotulo: T.setor, ajuda: T.setorAjuda },
  { campo: 'diferenciais', rotulo: T.diferenciais, ajuda: T.diferenciaisAjuda, linhas: 4 },
  { campo: 'publicoAlvo', rotulo: T.publicoAlvo, ajuda: T.publicoAlvoAjuda, linhas: 3 },
];

/** Como os dados salvos aparecem nos campos: o CNPJ, os telefones e o CEP vem formatados; sem canais, os campos vazios. */
function paraTela(dados: DadosEmpresa): DadosEmpresa {
  return { ...dados, cnpj: formatarCnpj(dados.cnpj), canais: canaisParaTela(dados.canais) };
}

/** Campos do rascunho salvo que estao diferentes da versao publicada, pelos nomes da tela e na ordem dela. */
function camposDoRascunho(rascunho: DadosEmpresa, publicada: DadosEmpresa): string[] {
  const mudou = CAMPOS_DADOS_EMPRESA.filter((k) => rascunho[k] !== publicada[k]).map((k) => nomeDoCampo(k));
  if (!horariosIguais(rascunho.horario, publicada.horario)) mudou.push(nomeDoCampo('horario'));
  if (!canaisIguaisNaTela(rascunho.canais, publicada.canais)) mudou.push(nomeDoCampo('canais'));
  return mudou;
}

/** So a area da Upp (com `tenantId`): quem fez cada mudanca, com o nome da pessoa. O cliente le "Equipe Upp" no historico. */
function RegistroDaEmpresa({ tenantId, marca }: { tenantId: string; marca: unknown }) {
  const buscar = useCallback((cursor?: string, sinal?: AbortSignal) => registroApi.daEmpresa(tenantId, cursor, sinal), [tenantId]);
  return <QuadroRegistro buscar={buscar} marca={marca} rotulos={ROTULOS_DO_REGISTRO} />;
}

function VerVersao({ tenantId, numero, aoFechar }: { tenantId?: string; numero: number | null; aoFechar: () => void }) {
  const carga = useCarregar((s) => (numero ? dadosEmpresaApi(tenantId).versao(numero, s) : Promise.resolve(null as DetalheVersaoEmpresa | null)), [tenantId, numero]);
  const v = carga.dados;
  const dados = v ? paraTela(v.dados) : null;
  return (
    <Gaveta aberto={numero !== null} aoFechar={aoFechar} titulo={T.versao(numero ?? 0)} descricao={v ? T.verDescricao(v.autorNome, formatarDataHora(v.criadoEm)) : undefined}>
      {carga.carregando ? (
        <p role="status">{T.carregandoVersao}</p>
      ) : carga.erro ? (
        <EstadoErro mensagem={T.erroVersao} aoTentarDeNovo={carga.recarregar} />
      ) : v && dados ? (
        <div className="u-stack">
          <p className="u-empresa__versao-nota">
            <strong>{T.nota}</strong> {v.nota}
          </p>
          <dl>
            {CAMPOS.filter((c) => dados[c.campo] !== '').map((c) => (
              <div key={c.campo} className="u-meta">
                <dt>{c.rotulo}</dt>
                <dd style={{ whiteSpace: 'pre-wrap' }}>{dados[c.campo]}</dd>
              </div>
            ))}
            <div className="u-meta">
              <dt>{TEXTOS_HORARIO.titulo}</dt>
              <dd>
                {dados.horario ? (
                  <ul className="u-horario__resumo">
                    {dados.horario.dias.map((d, i) => (
                      <li key={i}>
                        {TEXTOS_HORARIO.dias[i]}: {textoDoDia(d)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  TEXTOS_HORARIO.semHorarioNaVersao
                )}
              </dd>
            </div>
            {v.dados.canais && (
              <div className="u-meta">
                <dt>{TEXTOS_CANAIS.titulo}</dt>
                <dd>
                  <ul className="u-horario__resumo">
                    {linhasDosCanais(v.dados.canais).map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
        </div>
      ) : null}
    </Gaveta>
  );
}

interface Props {
  /** Sem `tenantId`: a conta cliente na propria empresa. Com ele: a Upp na empresa aberta. */
  tenantId?: string;
  /** Gestor da empresa, master e Upp. O leitor ve tudo, sem os botoes de escrita. */
  podeEditar: boolean;
}

/**
 * Dados da empresa com rascunho, publicacao e versoes (EMP-6, DEV-364). Os campos editam o rascunho; publicar cria uma versao que os
 * agentes passam a usar. Toda escrita leva a revisao lida: se outra pessoa gravou antes, aparece o aviso de dados mudados e a tela
 * mantem o que foi digitado ate a pessoa recarregar.
 */
export function DadosEmpresa({ tenantId, podeEditar }: Props) {
  const api = useMemo(() => dadosEmpresaApi(tenantId), [tenantId]);
  const { tratarErro } = useSessao();
  const toast = useToast();
  const visao = useCarregar((s) => api.obter(s), [api]);
  const versoes = useCarregar((s) => api.versoes(s), [api]);

  const base = useMemo(() => (visao.dados ? paraTela(visao.dados.rascunho.dados) : null), [visao.dados]);
  const [valores, setValores] = useState<DadosEmpresa | null>(null);
  const [erroForm, setErroForm] = useState<unknown>(null);
  const [conflito, setConflito] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const [publicarAberto, setPublicarAberto] = useState(false);
  const [nota, setNota] = useState('');
  const [erroNota, setErroNota] = useState<string | null>(null);
  const [erroPublicar, setErroPublicar] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);

  const [descartarAberto, setDescartarAberto] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [erroDescartar, setErroDescartar] = useState<string | null>(null);

  const [restaurar, setRestaurar] = useState<{ numero: number; precisaConfirmar: boolean } | null>(null);
  const [restaurando, setRestaurando] = useState(false);
  const [erroRestaurar, setErroRestaurar] = useState<string | null>(null);
  const [vendo, setVendo] = useState<number | null>(null);
  const [marcadas, setMarcadas] = useState<number[]>([]);
  const [comparando, setComparando] = useState<[number, number] | null>(null);

  // O que veio do servidor substitui o que esta nos campos (carga, gravacao, publicacao, descarte, restauracao e recarga).
  // No 409 de dados mudados nada chega: o que a pessoa digitou fica ate ela recarregar.
  useEffect(() => setValores(base), [base]);

  const horarioMudou = Boolean(base && valores && !horariosIguais(valores.horario, base.horario));
  const canaisMudaram = Boolean(base && valores && !canaisIguaisNaTela(valores.canais, base.canais));
  const sujo = Boolean(base && valores && (CAMPOS_DADOS_EMPRESA.some((k) => valores[k].trim() !== base[k]) || horarioMudou || canaisMudaram));

  // O aviso de dados mudados e o erro do formulario ficam no topo; quem clicou em Salvar ou Publicar esta no fim da tela.
  const conflitoRef = useRef<HTMLDivElement>(null);
  const erroFormRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (conflito) conflitoRef.current?.scrollIntoView({ block: 'center' });
  }, [conflito]);
  useEffect(() => {
    if (erroForm !== null) erroFormRef.current?.scrollIntoView({ block: 'center' });
  }, [erroForm]);

  // QA de 21/12, achado 15: alem do aviso do navegador ao fechar a aba, o clique em um link do painel (menu, voltar) pede
  // confirmacao enquanto ha alteracoes nao salvas.
  const guarda = useGuardaNavegacao(sujo);

  /** Erro de escrita: sessao vencida, dados mudados (aviso com recarregar) ou validacao (nos campos). */
  function tratarFalha(e: unknown) {
    if (tratarErro(e)) return;
    if (e instanceof ErroApi && e.codigo === DESATUALIZADO) setConflito(true);
    else setErroForm(e);
  }

  /** Grava no rascunho so o que mudou. Devolve false se nao gravou. */
  async function gravar(): Promise<boolean> {
    if (!visao.dados || !valores || !base) return false;
    const mudou: Partial<DadosEmpresa> = {};
    for (const k of CAMPOS_DADOS_EMPRESA) if (valores[k].trim() !== base[k]) mudou[k] = valores[k].trim();
    if (horarioMudou) mudou.horario = valores.horario ? normalizar(valores.horario) : null;
    // A API confere e normaliza (telefone e CEP so com digitos, links com https); tudo vazio vira "sem canais".
    if (canaisMudaram) mudou.canais = valores.canais;
    if (Object.keys(mudou).length === 0) return true;
    setSalvando(true);
    setErroForm(null);
    try {
      visao.setDados(await api.salvar(visao.dados.rascunho.revisao, mudou));
      return true;
    } catch (e) {
      tratarFalha(e);
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!sujo || salvando) return;
    if (await gravar()) toast.sucesso(T.salvo);
  }

  async function abrirPublicar() {
    if (sujo && !(await gravar())) return;
    setNota('');
    setErroNota(null);
    setErroPublicar(null);
    setPublicarAberto(true);
  }

  async function confirmarPublicacao() {
    if (!visao.dados) return;
    const texto = nota.trim();
    if (!texto) {
      setErroNota(T.notaVazia);
      return;
    }
    if (texto.length > NOTA_MAXIMA_EMPRESA) {
      setErroNota(T.notaLonga(NOTA_MAXIMA_EMPRESA, texto.length));
      return;
    }
    setPublicando(true);
    setErroNota(null);
    setErroPublicar(null);
    try {
      const nova = await api.publicar(texto, visao.dados.rascunho.revisao);
      visao.setDados(nova);
      versoes.recarregarSilencioso();
      setErroForm(null);
      setPublicarAberto(false);
      if (nova.publicada) toast.sucesso(T.publicada(nova.publicada.numero));
    } catch (e) {
      if (tratarErro(e)) return;
      const campos = errosPorCampo(e);
      if (campos.nota) setErroNota(campos.nota);
      else if (e instanceof ErroApi && (e.codigo === DESATUALIZADO || Object.keys(campos).length > 0)) {
        // Dados mudados ou campos a corrigir: o aviso e os erros ficam na tela, junto dos campos.
        setPublicarAberto(false);
        tratarFalha(e);
      } else setErroPublicar(mensagemDeErro(e));
    } finally {
      setPublicando(false);
    }
  }

  async function confirmarDescarte() {
    if (!visao.dados) return;
    if (!visao.dados.temAlteracoes) {
      // So havia digitacao na tela: nada a pedir para a API.
      setValores(base);
      setErroForm(null);
      setDescartarAberto(false);
      return;
    }
    setDescartando(true);
    setErroDescartar(null);
    try {
      visao.setDados(await api.descartar(visao.dados.rascunho.revisao));
      setErroForm(null);
      setDescartarAberto(false);
    } catch (e) {
      if (tratarErro(e)) return;
      if (e instanceof ErroApi && e.codigo === DESATUALIZADO) {
        setDescartarAberto(false);
        setConflito(true);
      } else setErroDescartar(mensagemDeErro(e));
    } finally {
      setDescartando(false);
    }
  }

  async function confirmarRestauracao() {
    if (!restaurar || !visao.dados) return;
    setRestaurando(true);
    setErroRestaurar(null);
    try {
      const nova = await api.restaurar(restaurar.numero, { confirmar: restaurar.precisaConfirmar || undefined, revisaoBase: visao.dados.rascunho.revisao });
      visao.setDados(nova);
      setErroForm(null);
      toast.sucesso(T.restaurada(restaurar.numero));
      setRestaurar(null);
    } catch (e) {
      if (tratarErro(e)) return;
      if (e instanceof ErroApi && e.codigo === 'CONFIRMACAO_NECESSARIA') setRestaurar({ numero: restaurar.numero, precisaConfirmar: true });
      else if (e instanceof ErroApi && e.codigo === DESATUALIZADO) {
        setRestaurar(null);
        setConflito(true);
      } else setErroRestaurar(mensagemDeErro(e));
    } finally {
      setRestaurando(false);
    }
  }

  function recarregarTudo() {
    setConflito(false);
    setErroForm(null);
    visao.recarregar();
    versoes.recarregar();
  }

  if (visao.carregando || (!valores && !visao.erro)) return <p role="status">{T.carregando}</p>;
  if (visao.erro || !visao.dados || !valores) return <EstadoErro mensagem={T.erroCarregar} aoTentarDeNovo={visao.recarregar} />;

  const { publicada, temAlteracoes } = visao.dados;
  const erros = errosPorCampo(erroForm);
  const lista = versoes.dados ?? [];
  /** No maximo duas marcadas: a terceira tira a mais antiga, como no historico do agente. */
  const marcar = (n: number, ligada: boolean) => setMarcadas((m) => (ligada ? [...m.slice(-1), n] : m.filter((x) => x !== n)));
  const mostrarDescartar = podeEditar && publicada !== null && (temAlteracoes || sujo);
  /** "Publicar" fica desativado so quando nao ha nada novo: a tela diz isso em vez de deixar o botao mudo (QA de 21/12, achado 15). */
  const semOQuePublicar = !(sujo || temAlteracoes);

  return (
    <div className="u-empresa">
      {conflito && (
        <div ref={conflitoRef}>
          <Alerta tom="danger" acao={<Botao variante="secondary" tamanho="sm" icone="recarregar" onClick={recarregarTudo}>{T.recarregar}</Botao>}>
            {T.dadosMudaram}
          </Alerta>
        </div>
      )}

      <div className="u-empresa__situacao">
        {publicada ? (
          <div>
            <div className="u-empresa__vigente">
              <span className="u-empresa__vigente-titulo">{T.versao(publicada.numero)}</span>
              <Selo status="ativo">{T.vigente}</Selo>
            </div>
            <p className="u-apoio">{T.porEm(publicada.autorNome, formatarDataHora(publicada.criadoEm))}</p>
          </div>
        ) : (
          <Alerta tom="info">{T.vazio}</Alerta>
        )}
        {publicada && temAlteracoes && <Alerta tom="warning">{T.rascunho}</Alerta>}
        {!podeEditar && <Alerta tom="info">{T.leitor}</Alerta>}
      </div>

      <form onSubmit={enviar} noValidate>
        <Cartao
          rodape={
            podeEditar ? (
              <div className="u-empresa__acoes">
                {mostrarDescartar && (
                  <Botao variante="secondary" disabled={salvando || publicando} onClick={() => { setErroDescartar(null); setDescartarAberto(true); }}>
                    {T.descartar}
                  </Botao>
                )}
                <Botao type="submit" variante="secondary" disabled={!sujo} carregando={salvando} textoCarregando={T.salvando}>
                  {T.salvar}
                </Botao>
                <Botao disabled={!(sujo || temAlteracoes) || salvando} aria-describedby={semOQuePublicar ? 'empresa-publicar-motivo' : undefined} onClick={() => void abrirPublicar()}>
                  {T.publicar}
                </Botao>
                {semOQuePublicar && (
                  <p id="empresa-publicar-motivo" className="u-apoio u-empresa__motivo">{publicada ? T.publicarSemAlteracoes : T.publicarSemDados}</p>
                )}
              </div>
            ) : undefined
          }
        >
          {erroForm !== null && (
            <div ref={erroFormRef} style={{ marginBottom: 'var(--up-space-4)' }}>
              <Alerta tom="danger">{mensagemDeErro(erroForm)}</Alerta>
            </div>
          )}
          {CAMPOS.map((c) => {
            const valor = valores[c.campo];
            const mudar = (e: { target: { value: string } }) => setValores((x) => (x ? { ...x, [c.campo]: e.target.value } : x));
            return (
              <Campo
                key={c.campo}
                rotulo={c.rotulo}
                obrigatorio={c.obrigatorio}
                opcional={!c.obrigatorio}
                ajuda={c.ajuda}
                erro={erros[c.campo]}
                contador={c.semContador ? undefined : { atual: valor.length, max: LIMITES_DADOS_EMPRESA[c.campo] }}
              >
                {c.linhas ? (
                  <AreaTexto value={valor} onChange={mudar} readOnly={!podeEditar} rows={c.linhas} />
                ) : (
                  <Entrada value={valor} onChange={mudar} readOnly={!podeEditar} autoComplete="off" />
                )}
              </Campo>
            );
          })}
          <CanaisContato valor={valores.canais} aoMudar={(canais) => setValores((x) => (x ? { ...x, canais } : x))} podeEditar={podeEditar} erros={erros} />
          <HorarioFuncionamento valor={valores.horario} aoMudar={(horario) => setValores((x) => (x ? { ...x, horario } : x))} podeEditar={podeEditar} erros={erros} />
        </Cartao>
      </form>

      <Cartao titulo={T.historicoTitulo}>
        {versoes.carregando ? (
          <p role="status">{T.carregando}</p>
        ) : versoes.erro ? (
          <EstadoErro mensagem={T.erroHistorico} aoTentarDeNovo={versoes.recarregar} />
        ) : lista.length === 0 ? (
          <EstadoVazio nivel="cartao" titulo={T.historicoVazioTitulo} descricao={T.historicoVazioTexto} />
        ) : (
          <div className="u-stack">
          {lista.length > 1 && (marcadas.length === 2 ? (
            <div><Botao icone="busca" tamanho="sm" onClick={() => setComparando([Math.min(...marcadas), Math.max(...marcadas)])}>{T.compararMarcadas}</Botao></div>
          ) : (
            <p className="u-apoio">{T.compararAjuda}</p>
          ))}
          <ul className="u-empresa__versoes">
            {publicada && temAlteracoes && (
              <li className="u-empresa__versao">
                <div className="u-empresa__versao-corpo">
                  <div className="u-empresa__versao-topo">
                    <span className="u-empresa__vigente-titulo">{TEXTOS_DO_QUE_MUDOU.rascunho}</span>
                    <Selo status="rascunho">{TEXTOS_DO_QUE_MUDOU.naoPublicado}</Selo>
                  </div>
                  <LinhaDoQueMudou nomes={camposDoRascunho(visao.dados.rascunho.dados, publicada.dados)} />
                </div>
              </li>
            )}
            {lista.map((v, i) => (
              <li key={v.numero} className="u-empresa__versao">
                <div className="u-empresa__versao-corpo">
                  <div className="u-empresa__versao-topo">
                    <span className="u-empresa__vigente-titulo">{T.versao(v.numero)}</span>
                    {v.vigente && <Selo status="ativo">{T.vigente}</Selo>}
                  </div>
                  <p className="u-apoio">{T.porEm(v.autorNome, formatarDataHora(v.criadoEm))}</p>
                  <p className="u-empresa__versao-nota">{v.nota}</p>
                  <LinhaDoQueMudou nomes={v.mudou && v.mudou.map(nomeDoCampo)} />
                </div>
                <div className="u-empresa__versao-acoes">
                  {lista.length > 1 && <CaixaSelecao rotulo={T.comparar} aria-label={T.compararRotulo(v.numero)} checked={marcadas.includes(v.numero)} onChange={(e) => marcar(v.numero, e.target.checked)} />}
                  <Botao variante="outline-primary" tamanho="sm" icone="olho" onClick={() => setVendo(v.numero)}>
                    {T.ver}
                  </Botao>
                  {v.mudou && v.mudou.length > 0 && (
                    <Botao variante="outline-primary" tamanho="sm" icone="busca" aria-label={`${TEXTOS_DO_QUE_MUDOU.verMudancas} na versão ${v.numero}`} onClick={() => setComparando([lista[i + 1].numero, v.numero])}>
                      {TEXTOS_DO_QUE_MUDOU.verMudancas}
                    </Botao>
                  )}
                  {podeEditar && (!v.vigente || temAlteracoes) && (
                    <Botao variante="secondary" tamanho="sm" icone="recarregar" onClick={() => { setErroRestaurar(null); setRestaurar({ numero: v.numero, precisaConfirmar: false }); }}>
                      {T.restaurar}
                    </Botao>
                  )}
                </div>
              </li>
            ))}
          </ul>
          </div>
        )}
      </Cartao>

      {tenantId && <RegistroDaEmpresa tenantId={tenantId} marca={visao.dados} />}

      <VerVersao tenantId={tenantId} numero={vendo} aoFechar={() => setVendo(null)} />
      <CompararVersoes tenantId={tenantId} par={comparando} aoFechar={() => setComparando(null)} />

      <ModalConfirmacao
        aberto={guarda.pendente !== null}
        aoFechar={guarda.cancelar}
        aoConfirmar={guarda.confirmar}
        destrutivo
        titulo={T.sairTitulo}
        rotuloConfirmar={T.sairConfirmar}
        descricao={<p>{T.sairTexto}</p>}
      />

      <Modal
        aberto={publicarAberto}
        aoFechar={() => setPublicarAberto(false)}
        titulo={T.publicarTitulo}
        descricao={T.publicarTexto}
        tamanho="md"
        bloqueado={publicando}
        rodape={
          <>
            <Botao variante="secondary" onClick={() => setPublicarAberto(false)} disabled={publicando}>
              {T.cancelar}
            </Botao>
            <Botao onClick={() => void confirmarPublicacao()} carregando={publicando} textoCarregando={T.publicando}>
              {T.publicar}
            </Botao>
          </>
        }
      >
        {erroPublicar && (
          <div style={{ marginBottom: 'var(--up-space-4)' }}>
            <Alerta tom="danger" titulo={T.erroPublicarTitulo}>{erroPublicar}</Alerta>
          </div>
        )}
        <Campo rotulo={T.notaRotulo} obrigatorio erro={erroNota} contador={{ atual: nota.length, max: NOTA_MAXIMA_EMPRESA }} ajuda={T.notaAjuda}>
          <AreaTexto rows={3} value={nota} onChange={(e) => setNota(e.target.value)} />
        </Campo>
      </Modal>

      <ModalConfirmacao
        aberto={descartarAberto}
        aoFechar={() => setDescartarAberto(false)}
        aoConfirmar={() => void confirmarDescarte()}
        carregando={descartando}
        erro={erroDescartar}
        titulo={T.descartarTitulo}
        descricao={<p>{T.descartarTexto}</p>}
        rotuloConfirmar={T.descartar}
        rotuloCancelar={T.cancelar}
      />

      <ModalConfirmacao
        aberto={restaurar !== null}
        aoFechar={() => setRestaurar(null)}
        aoConfirmar={() => void confirmarRestauracao()}
        carregando={restaurando}
        erro={erroRestaurar}
        destrutivo={restaurar?.precisaConfirmar ?? false}
        titulo={restaurar?.precisaConfirmar ? T.substituirTitulo : T.restaurarTitulo(restaurar?.numero ?? 0)}
        rotuloConfirmar={restaurar?.precisaConfirmar ? T.substituir : T.restaurar}
        rotuloCancelar={T.cancelar}
        descricao={
          restaurar?.precisaConfirmar ? (
            <p>{T.substituirTexto(restaurar.numero)}</p>
          ) : (
            <p>
              {T.restaurarTextoInicio}
              <strong>{T.restaurarTextoDestaque}</strong>
              {T.restaurarTextoFim}
            </p>
          )
        }
      />
    </div>
  );
}
