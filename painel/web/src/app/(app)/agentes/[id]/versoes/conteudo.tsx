'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alerta, Botao, BotaoLink, CabecalhoPagina, CaixaSelecao, EsqueletoPagina, EstadoErro, EstadoVazio, Gaveta, Icone, Modal, ModalConfirmacao, Pagina, Selo, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { formatarDataHora } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { type CampoNaoRestaurado, type Comparacao, type DetalheVersao, type IdEtapa, type RevisaoFinal, type VersaoDaLista } from '../../../../_api/agentes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { LinhaDoQueMudou, ListaDeMudancas, ListaDoResumo, TEXTOS_DO_QUE_MUDOU, tituloComContagem } from '../_componentes/ResumoPorEtapa';
import { ETAPAS, ROTULO_CAMPO } from '../_editor/vocabulario';

function juntar(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? '';
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** Nome curto de cada etapa, o mesmo do menu do editor. */
const nomesDasEtapas = (etapas: Array<{ etapa: IdEtapa; titulo: string }>) => etapas.map((e) => ETAPAS.find((x) => x.id === e.etapa)?.curto ?? e.titulo);

/** Frases do aviso de restauracao parcial, em linguagem simples. Campos internos entram so como contagem. */
export function frasesRestauracao(nao: CampoNaoRestaurado[], internos: number, basesArquivadas: string[] = []): string[] {
  const nome = (c: CampoNaoRestaurado) => ROTULO_CAMPO[c.campo] ?? 'um campo do agente';
  const definidos = nao.filter((c) => c.motivo === 'SOMENTE_LEITURA').map(nome);
  const grandes = nao.filter((c) => c.motivo === 'LIMITE_EXCEDIDO').map(nome);
  const frases: string[] = [];
  if (internos > 0) definidos.push(internos === 1 ? '1 configuração interna da Upp' : `${internos} configurações internas da Upp`);
  if (definidos.length > 0) {
    frases.push(`${definidos.length === 1 ? 'Um campo não foi restaurado porque é definido' : 'Alguns campos não foram restaurados porque são definidos'} pela Upp: ${juntar(definidos)}.`);
  }
  if (grandes.length > 0) {
    frases.push(`${grandes.length === 1 ? 'O texto de' : 'Os textos de'} ${juntar(grandes)} ${grandes.length === 1 ? 'passa' : 'passam'} do limite atual do perfil e ${grandes.length === 1 ? 'ficou' : 'ficaram'} como estava${grandes.length === 1 ? '' : 'm'} no rascunho.`);
  }
  // Textos aprovados pelo João em 21/12 (DEV-363, seção 7).
  if (basesArquivadas.length === 1) frases.push(`Uma base desta versão foi arquivada (${basesArquivadas[0]}). Troque ou remova a base para publicar.`);
  if (basesArquivadas.length > 1) frases.push(`Algumas bases desta versão foram arquivadas (${juntar(basesArquivadas)}). Troque ou remova essas bases para publicar.`);
  return frases;
}

function VerVersao({ id, numero, aoFechar }: { id: string; numero: number | null; aoFechar: () => void }) {
  const { api } = useAmbienteAgentes();
  const carga = useCarregar((s) => (numero ? api.versao(id, numero, s) : Promise.resolve(null as DetalheVersao | null)), [id, numero]);
  const v = carga.dados;
  return (
    <Gaveta aberto={numero !== null} aoFechar={aoFechar} titulo={numero ? `Versão ${numero}` : 'Versão'} descricao={v ? `Publicada por ${v.autorNome} em ${formatarDataHora(v.criadoEm)}. Somente leitura.` : undefined}>
      {carga.carregando ? (
        <p role="status">Carregando a versão...</p>
      ) : carga.erro ? (
        <EstadoErro mensagem="Não foi possível carregar esta versão." aoTentarDeNovo={carga.recarregar} />
      ) : v ? (
        <div className="u-stack">
          <p className="u-versao__nota"><strong>Nota:</strong> {v.nota || 'Sem nota.'}</p>
          {v.resumo.map((e) => (
            <section key={e.etapa} className="u-agente-grupo">
              <h3 className="u-agente-grupo__titulo">{e.titulo}</h3>
              <ListaDoResumo itens={e.itens} />
            </section>
          ))}
        </div>
      ) : null}
    </Gaveta>
  );
}

function ModalComparar({ id, par, aoFechar }: { id: string; par: [number, number] | null; aoFechar: () => void }) {
  const { api } = useAmbienteAgentes();
  const carga = useCarregar((s) => (par ? api.comparar(id, par[0], par[1], s) : Promise.resolve(null as Comparacao | null)), [id, par?.[0], par?.[1]]);
  return (
    <Modal aberto={par !== null} aoFechar={aoFechar} tamanho="lg" titulo={par ? `Versão ${par[0]} comparada com a versão ${par[1]}` : 'Comparar versões'} descricao="Só aparecem os campos que mudaram." rodape={<Botao onClick={aoFechar}>Fechar</Botao>}>
      {carga.carregando ? (
        <p role="status">Comparando...</p>
      ) : carga.erro ? (
        <EstadoErro mensagem="Não foi possível comparar as versões." aoTentarDeNovo={carga.recarregar} />
      ) : carga.dados && carga.dados.etapas.length === 0 ? (
        <p>As duas versões são iguais nos campos que você pode ver.</p>
      ) : (
        <ul className="u-revisao">
          {carga.dados?.etapas.map((e) => (
            <li key={e.etapa} className="u-revisao__etapa">
              <h3 className="u-agente-grupo__titulo">{tituloComContagem(e.titulo, e.mudancas.length)}</h3>
              <ListaDeMudancas mudancas={e.mudancas} antes={`Na versão ${par?.[0]}`} depois={`Na versão ${par?.[1]}`} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** O rascunho com alterações não publicadas, no topo do histórico. A revisão final já compara o rascunho com a versão vigente. */
function RascunhoNaoPublicado({ id, revisao, href }: { id: string; revisao: number; href: string }) {
  const { api } = useAmbienteAgentes();
  const carga = useCarregar((s): Promise<RevisaoFinal> => api.revisaoFinal(id, s), [id, revisao]);
  return (
    <li className="u-versao">
      <div className="u-versao__corpo">
        <div className="u-versao__topo">
          <span className="u-versao__titulo">{TEXTOS_DO_QUE_MUDOU.rascunho}</span>
          <Selo status="rascunho">{TEXTOS_DO_QUE_MUDOU.naoPublicado}</Selo>
        </div>
        {/* Os dois textos abaixo: Aprovado pelo João em 22/12, 08h58 (textos-para-aprovar.md, seção 34). */}
        {carga.dados ? (
          <LinhaDoQueMudou nomes={nomesDasEtapas(carga.dados.etapas.filter((e) => e.situacao === 'alterada'))} />
        ) : (
          <p className="u-apoio" role="status">{carga.erro ? 'Não foi possível ver o que mudou no rascunho.' : 'Vendo o que mudou...'}</p>
        )}
      </div>
      <div className="u-versao__acoes">
        <BotaoLink href={href} variante="outline-primary" tamanho="sm" icone="editar">Abrir o editor</BotaoLink>
      </div>
    </li>
  );
}

export function ConteudoVersoes() {
  // Na Área da Upp, `[id]` é a empresa e o agente vem em `[agenteId]`.
  const parametros = useParams<{ id: string; agenteId?: string }>();
  const id = parametros.agenteId ?? parametros.id;
  const router = useRouter();
  const toast = useToast();
  const { tratarErro } = useSessao();
  const { api, raiz, empresaId, empresa } = useAmbienteAgentes();
  const agente = useCarregar((s) => api.obter(id, s), [id, empresaId]);
  const versoes = useCarregar((s) => api.versoes(id, s), [id, empresaId]);
  const [marcadas, setMarcadas] = useState<number[]>([]);
  /** Quantas vezes a pessoa recarregou a tela: refaz também a leitura do rascunho. */
  const [recargas, setRecargas] = useState(0);
  const [vendo, setVendo] = useState<number | null>(null);
  const [comparando, setComparando] = useState<[number, number] | null>(null);
  const [restaurar, setRestaurar] = useState<{ numero: number; precisaConfirmar: boolean } | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  /** O rascunho mudou em outra aba ou por outra pessoa (409): nada foi substituído; a tela pede para atualizar. */
  const [desatualizado, setDesatualizado] = useState(false);
  const [parcial, setParcial] = useState<{ numero: number; frases: string[] } | null>(null);

  useEffect(() => setMarcadas([]), [id]);
  const nomeAgente = agente.dados?.nome;
  useEffect(() => {
    if (empresa && nomeAgente) document.title = `Histórico de ${nomeAgente} · ${empresa.nome} · Personalizador`;
  }, [empresa, nomeAgente]);

  if (versoes.carregando || agente.carregando) return <EsqueletoPagina rotulo="Carregando o histórico" />;
  const naoExiste = agente.erro instanceof ErroApi && agente.erro.status === 404;
  if (naoExiste || agente.erro || versoes.erro || !agente.dados) {
    return (
      <Pagina>
        {naoExiste ? (
          <EstadoVazio icone="agente" titulo="Agente não encontrado" acao={<BotaoLink href={raiz} variante="outline-primary">Voltar para os agentes</BotaoLink>} />
        ) : (
          <EstadoErro mensagem="Não foi possível carregar o histórico de versões." aoTentarDeNovo={() => { agente.recarregar(); versoes.recarregar(); }} />
        )}
      </Pagina>
    );
  }

  const a = agente.dados;
  const lista: VersaoDaLista[] = versoes.dados ?? [];
  const podeRestaurar = a.permissoes.editar && a.estado !== 'ARQUIVADO';

  function alternar(n: number, on: boolean) {
    setMarcadas((m) => (on ? (m.length >= 2 ? [m[1], n] : [...m, n]) : m.filter((x) => x !== n)));
  }

  async function confirmarRestauracao(confirmar: boolean) {
    if (!restaurar || !agente.dados) return;
    setCarregando(true);
    setErro(null);
    try {
      const r = await api.restaurarVersao(id, restaurar.numero, agente.dados.revisaoRascunho, confirmar);
      // O rascunho mudou: a tela passa a mostrar (e a enviar) a revisão nova. Sem isso, restaurar outra versão em seguida seria recusado.
      agente.setDados(r);
      const frases = frasesRestauracao(r.camposNaoRestaurados ?? [], r.camposInternosNaoRestaurados ?? 0, (r.vinculosIndisponiveis ?? []).map((v) => v.baseNome));
      setRestaurar(null);
      if (frases.length > 0) {
        // Fica na pagina: o aviso precisa ser lido antes de abrir o rascunho.
        setParcial({ numero: restaurar.numero, frases });
        toast.sucesso(`Versão ${restaurar.numero} copiada para o rascunho, com ressalvas. Nada foi publicado.`);
        return;
      }
      toast.sucesso(`Versão ${restaurar.numero} copiada para o rascunho. Nada foi publicado: publique para valer.`);
      router.push(`${raiz}/${id}`);
    } catch (e) {
      if (tratarErro(e)) return;
      if (e instanceof ErroApi && e.codigo === 'CONFIRMACAO_NECESSARIA') setRestaurar({ numero: restaurar.numero, precisaConfirmar: true });
      else if (e instanceof ErroApi && e.codigo === 'RASCUNHO_DESATUALIZADO') {
        setRestaurar(null);
        setDesatualizado(true);
      } else setErro(mensagemDeErro(e));
    } finally {
      setCarregando(false);
    }
  }

  /** Busca o rascunho e a lista de novo. As versões marcadas para comparar e o aviso de restauração parcial ficam como estão. */
  function atualizarTela() {
    setDesatualizado(false);
    agente.recarregar();
    versoes.recarregar();
    setRecargas((n) => n + 1);
  }

  return (
    <Pagina>
      <Link href={`${raiz}/${id}`} className="u-link u-voltar"><Icone nome="chevron-esquerda" />{a.nome}</Link>
      <CabecalhoPagina
        titulo="Histórico de versões"
        descricao="Cada publicação cria uma versão que não muda mais. Restaurar copia uma versão para o rascunho e não publica nada."
        acoesSecundarias={marcadas.length === 2 ? <Button2 onClick={() => setComparando([marcadas[0], marcadas[1]].sort((x, y) => x - y) as [number, number])} /> : lista.length === 1 ? <Botao icone="busca" disabled aria-describedby="versao-unica">Comparar versões</Botao> : undefined}
        aoRecarregar={atualizarTela}
        recarregando={versoes.recarregando || agente.recarregando}
      />
      {desatualizado && (
        // Textos aprovados pelo João em 21/12.
        <div className="u-agente-espaco">
          <Alerta tom="warning" titulo="O rascunho mudou" acao={<Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={atualizarTela}>Atualizar a tela</Botao>}>
            Alguém alterou este agente depois que você abriu esta tela, ou ele foi alterado em outra aba. A versão não foi restaurada e o rascunho continua como estava. Atualize a tela e, se ainda quiser, restaure de novo.
          </Alerta>
        </div>
      )}
      {parcial && (
        <div className="u-agente-espaco">
          <Alerta
            tom="warning"
            titulo={`A versão ${parcial.numero} foi restaurada só em parte`}
            aoFechar={() => setParcial(null)}
            acao={<BotaoLink href={`${raiz}/${id}`} variante="outline-primary" tamanho="sm">Abrir o rascunho</BotaoLink>}
          >
            <ul className="u-agente-resumo__lista">
              {parcial.frases.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
            <span className="u-teste__legenda">O resto foi copiado para o rascunho. Nada foi publicado: revise e publique.</span>
          </Alerta>
        </div>
      )}
      {lista.length > 1 && marcadas.length < 2 && <p className="u-apoio u-agente-espaco">Marque duas versões para compará-las.</p>}
      {/* Textos aprovados pelo João em 21/12 (DEV-366, seção 7). */}
      {lista.length === 1 && <p id="versao-unica" className="u-apoio u-agente-espaco">Esta é a primeira versão. Não há uma anterior para comparar. Publique uma segunda versão para comparar.</p>}
      {lista.length === 0 ? (
        <EstadoVazio icone="relogio" titulo="Nenhuma versão publicada ainda" descricao="Quando você publicar o agente, a primeira versão aparece aqui." acao={<BotaoLink href={`${raiz}/${id}`} variante="outline-primary">Voltar ao editor</BotaoLink>} />
      ) : (
        <ul className="u-versoes-lista">
          {a.alteracoesPendentes && <RascunhoNaoPublicado key={recargas} id={id} revisao={a.revisaoRascunho} href={`${raiz}/${id}`} />}
          {lista.map((v, i) => (
            <li key={v.id} className="u-versao">
              <div className="u-versao__corpo">
                <div className="u-versao__topo">
                  <span className="u-versao__titulo">Versão {v.numero}</span>
                  {v.vigente && <Selo status="ativo">Vigente</Selo>}
                  {v.origem === 'RESTAURACAO' && <Selo>Restaurada</Selo>}
                  {/* DEV-364: selo de quem publicou mesmo com o aviso de regras em conflito (texto aprovado pelo João, 21/12). */}
                  {v.publicadaComConflito && <Selo status="pendente">Publicada com conflito confirmado</Selo>}
                </div>
                <p className="u-apoio">Por {v.autorNome} em {formatarDataHora(v.criadoEm)}</p>
                <p className="u-versao__nota">{v.nota || 'Sem nota.'}</p>
                <LinhaDoQueMudou nomes={v.mudou && nomesDasEtapas(v.mudou)} />
              </div>
              <div className="u-versao__acoes">
                {lista.length > 1 && <CaixaSelecao rotulo="Comparar" aria-label={`Marcar a versão ${v.numero} para comparar`} checked={marcadas.includes(v.numero)} onChange={(e) => alternar(v.numero, e.target.checked)} />}
                <Botao variante="outline-primary" tamanho="sm" icone="olho" onClick={() => setVendo(v.numero)}>Ver</Botao>
                {v.mudou && v.mudou.length > 0 && (
                  <Botao variante="outline-primary" tamanho="sm" icone="busca" aria-label={`${TEXTOS_DO_QUE_MUDOU.verMudancas} na versão ${v.numero}`} onClick={() => setComparando([lista[i + 1].numero, v.numero])}>{TEXTOS_DO_QUE_MUDOU.verMudancas}</Botao>
                )}
                {podeRestaurar && (!v.vigente || a.alteracoesPendentes) && (
                  <Botao variante="secondary" tamanho="sm" icone="recarregar" onClick={() => { setErro(null); setRestaurar({ numero: v.numero, precisaConfirmar: false }); }}>Restaurar para o rascunho</Botao>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <VerVersao id={id} numero={vendo} aoFechar={() => setVendo(null)} />
      <ModalComparar id={id} par={comparando} aoFechar={() => setComparando(null)} />
      <ModalConfirmacao
        aberto={restaurar !== null}
        aoFechar={() => setRestaurar(null)}
        aoConfirmar={() => confirmarRestauracao(Boolean(restaurar?.precisaConfirmar))}
        carregando={carregando}
        erro={erro}
        destrutivo={restaurar?.precisaConfirmar ?? false}
        titulo={restaurar?.precisaConfirmar ? (empresa ? `Substituir o rascunho atual no cliente ${empresa.nome}?` : 'Substituir o rascunho atual?') : empresa ? `Restaurar a versão ${restaurar?.numero ?? ''} no cliente ${empresa.nome}?` : `Restaurar a versão ${restaurar?.numero ?? ''} para o rascunho?`}
        rotuloConfirmar={restaurar?.precisaConfirmar ? 'Substituir o rascunho' : 'Restaurar para o rascunho'}
        descricao={
          restaurar?.precisaConfirmar ? (
            <p>O rascunho atual tem alterações que ainda não foram publicadas e será substituído e esta tela não o recupera depois. Se quiser guardá-lo, cancele e use "Duplicar" no menu do agente antes de restaurar.</p>
          ) : (
            <>
              <p>A configuração desta versão vai para o rascunho. <strong>Isso não publica nada</strong>: a versão vigente continua atendendo até você publicar de novo.</p>
              {/* Texto aprovado pelo João em 21/12 (DEV-361, seção 5). */}
              {empresa && <p>A versão volta inteira, inclusive os campos que o cliente não vê.</p>}
            </>
          )
        }
      />
    </Pagina>
  );
}

function Button2({ onClick }: { onClick: () => void }) {
  return <Botao icone="busca" onClick={onClick}>Comparar as 2 versões marcadas</Botao>;
}
