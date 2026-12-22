'use client';

import { useCallback, useRef, useState } from 'react';
import { Alerta, Botao, CabecalhoPagina, EstadoErro, EstadoSemPermissao, EstadoVazio, Pagina, Selo, Tabela, useToast, type ColunaTabela } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { formatarDataHora } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { administradoresUppApi, ROTULO_ACESSO_UPP, type AdministradorUpp, type RegistroHistoricoAdmin } from '../../../_api/administradores-upp';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { ehMaster } from '../../../_sessao/permissoes';
import { ModalConceder } from './_componentes/ModalConceder';
import { ModalRevogar } from './_componentes/ModalRevogar';

/** So MASTER (a API confere de novo: 403 em qualquer outro papel). */
export function ConteudoAdministradores() {
  const { sessao } = useSessao();
  if (!ehMaster(sessao)) {
    return (
      <Pagina larga>
        <CabecalhoPagina titulo="Administradores da Upp" />
        <EstadoSemPermissao mensagem="Só administradores (MASTER) da Upp veem e alteram quem tem acesso à área da Upp. Se você precisa deste acesso, peça a um administrador." />
      </Pagina>
    );
  }
  return <Painel />;
}

/**
 * Depois de fechar o modal a linha que o abriu pode nao existir mais (revogada, ou removida pela recarga): o foco iria para o body.
 * Leva o foco ao titulo da pagina. `soSePerdeu`: so age se o foco ficou no body (Cancelar/Esc devolvem ao botao da linha).
 */
function focarTitulo(soSePerdeu = false) {
  window.setTimeout(() => {
    if (soSePerdeu && document.activeElement && document.activeElement !== document.body) return;
    const h1 = document.querySelector<HTMLElement>('h1');
    if (!h1) return;
    h1.tabIndex = -1;
    h1.focus();
  }, 50);
}

function ehSemPermissao(e: unknown): boolean {
  return e instanceof ErroApi && e.status === 403;
}

function Painel() {
  const { sessao, tratarErro } = useSessao();
  const toast = useToast();
  const lista = useCarregar((s) => administradoresUppApi.listar(s), []);
  const historico = useCarregar((s) => administradoresUppApi.historico(null, s), []);
  const [maisHistorico, setMaisHistorico] = useState<RegistroHistoricoAdmin[]>([]);
  const [cursorExtra, setCursorExtra] = useState<{ valor: string | null; usado: boolean }>({ valor: null, usado: false });
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erroMais, setErroMais] = useState<string | null>(null);
  const [conceder, setConceder] = useState(false);
  const [revogar, setRevogar] = useState<AdministradorUpp | null>(null);

  // Cada recarga abre uma nova geracao: a resposta de um "Carregar mais" anterior a ela e descartada (nao anexa pagina velha).
  const geracao = useRef(0);
  // Primeira pagina que a recarga vai trocar: enquanto ela esta na tela, o cursor e velho e "Carregar mais" fica desligado.
  const [historicoVelho, setHistoricoVelho] = useState<typeof historico.dados>(null);
  const cursorVelho = historico.dados !== null && historico.dados === historicoVelho && !historico.erro;
  const meuId = sessao.assinada ? sessao.pessoa?.id : undefined;

  const zerarExtras = () => {
    geracao.current += 1;
    setMaisHistorico([]);
    setCursorExtra({ valor: null, usado: false });
    setErroMais(null);
    setCarregandoMais(false);
    setHistoricoVelho(historico.dados);
  };
  /** Depois de uma escrita: recarrega sem piscar. */
  const recarregarTudo = useCallback(() => {
    zerarExtras();
    lista.recarregarSilencioso();
    historico.recarregarSilencioso();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lista, historico]);
  /** Botao Recarregar: com retorno visual (o botao mostra o carregamento). */
  const recarregarManual = () => {
    zerarExtras();
    lista.recarregar();
    historico.recarregar();
  };

  const proximoCursor = cursorExtra.usado ? cursorExtra.valor : (historico.dados?.proximoCursor ?? null);
  async function carregarMais() {
    if (!proximoCursor) return;
    const minha = geracao.current;
    setCarregandoMais(true);
    setErroMais(null);
    try {
      const p = await administradoresUppApi.historico(proximoCursor);
      if (minha !== geracao.current) return;
      setMaisHistorico((atual) => [...atual, ...p.itens]);
      setCursorExtra({ valor: p.proximoCursor, usado: true });
    } catch (e) {
      if (minha !== geracao.current) return;
      if (!tratarErro(e)) setErroMais(mensagemDeErro(e));
    } finally {
      if (minha === geracao.current) setCarregandoMais(false);
    }
  }

  // 403 ao carregar: o acesso foi revogado depois de a pagina abrir.
  if (ehSemPermissao(lista.erro)) {
    return (
      <Pagina larga>
        <CabecalhoPagina titulo="Administradores da Upp" />
        <EstadoSemPermissao mensagem="Seu acesso de administrador não vale mais. Recarregue a página; se continuar, peça a um administrador que confira a sua concessão." />
      </Pagina>
    );
  }

  const itens = lista.dados?.itens ?? [];
  const registros = [...(historico.dados?.itens ?? []), ...maisHistorico];

  const colunas: ColunaTabela<AdministradorUpp>[] = [
    {
      id: 'nome',
      cabecalho: 'Pessoa',
      larguraMinima: '12rem',
      celula: (a) => (
        <span>
          {a.pessoaRotulo}
          {meuId !== undefined && a.pessoaId === meuId && <>{' '}<Selo>Você</Selo></>}
        </span>
      ),
    },
    { id: 'acesso', cabecalho: 'Acesso', larguraMinima: '8.5rem', celula: (a) => ROTULO_ACESSO_UPP[a.papel] },
    { id: 'id', cabecalho: 'Identificador', celula: (a) => <code>{a.pessoaId}</code> },
    { id: 'quando', cabecalho: 'Acesso desde', celula: (a) => formatarDataHora(a.concedidoEm) },
    { id: 'quem', cabecalho: 'Concedido por', celula: (a) => (a.concedidoPorOperador ? 'Instalação ou emergência (operador)' : a.concedidoPorNome) },
    {
      id: 'acoes',
      cabecalho: 'Ações',
      rotuloOculto: true,
      alinhamento: 'direita',
      celula: (a) => (
        <span className="u-acao-fixa">
          <Botao variante="outline-primary" tamanho="sm" aria-label={`Revogar o acesso de ${a.pessoaRotulo} (${a.pessoaId})`} onClick={() => setRevogar(a)}>
            Revogar
          </Botao>
        </span>
      ),
    },
  ];

  const colunasHistorico: ColunaTabela<RegistroHistoricoAdmin>[] = [
    { id: 'quando', cabecalho: 'Quando', celula: (r) => formatarDataHora(r.criadoEm) },
    { id: 'acao', cabecalho: 'O que aconteceu', celula: (r) => <Selo status={r.acao === 'CONCEDER' ? 'ativo' : 'inativo'}>{r.acao === 'CONCEDER' ? 'Acesso concedido' : 'Acesso revogado'}</Selo> },
    { id: 'acesso', cabecalho: 'Acesso', larguraMinima: '8.5rem', celula: (r) => ROTULO_ACESSO_UPP[r.papel] },
    { id: 'pessoa', cabecalho: 'Pessoa', larguraMinima: '10rem', celula: (r) => (r.pessoaRotulo ? `${r.pessoaRotulo} (${r.pessoaId})` : r.pessoaId) },
    { id: 'quem', cabecalho: 'Por', celula: (r) => (r.porOperador ? 'Instalação ou emergência (operador)' : r.responsavelNome) },
    { id: 'motivo', cabecalho: 'Motivo', larguraMinima: '14rem', celula: (r) => r.motivo },
  ];

  const daEquipe = itens.filter((a) => a.papel === 'UPP').length;
  const administradores = itens.length - daEquipe;
  const contador = `${administradores} ${administradores === 1 ? 'administrador' : 'administradores'}${daEquipe ? ` e ${daEquipe} ${daEquipe === 1 ? 'pessoa' : 'pessoas'} da equipe` : ''}`;

  return (
    <Pagina larga>
      <CabecalhoPagina
        titulo="Administradores da Upp"
        contador={lista.dados ? contador : undefined}
        descricao="Quem entra na área da Upp. O administrador vê e altera tudo; a equipe trabalha só nas empresas clientes. Só administradores concedem ou revogam acessos."
        acaoPrimaria={
          <Botao icone="mais" onClick={() => setConceder(true)} disabled={!lista.dados}>
            Conceder acesso
          </Botao>
        }
        aoRecarregar={recarregarManual}
        recarregando={lista.recarregando || historico.recarregando}
      />

      <section aria-labelledby="adm-vigentes" className="u-stack">
        <h2 id="adm-vigentes" className="u-sr-only">
          Acessos atuais
        </h2>
        {lista.erro ? (
          <EstadoErro titulo="Não foi possível carregar os administradores" mensagem={mensagemDeErro(lista.erro)} aoTentarDeNovo={lista.recarregar} tentando={lista.carregando} />
        ) : (
          <Tabela
            legenda="Quem tem acesso à área da Upp"
            colunas={colunas}
            linhas={itens}
            chave={(a) => a.pessoaId}
            carregando={lista.carregando}
            vazio={<EstadoVazio nivel="tabela" titulo="Nenhum administrador no momento" descricao="Sem administrador, ninguém acessa a área da Upp. Quem instala o painel cria o primeiro acesso pelo procedimento de instalação." />}
          />
        )}
      </section>

      <section aria-labelledby="adm-historico" className="u-stack" style={{ marginTop: 'var(--up-space-8, 2rem)' }}>
        <h2 id="adm-historico" className="u-h3">
          Histórico
        </h2>
        <Alerta tom="info">O histórico é permanente: concessões e revogações não podem ser apagadas nem alteradas.</Alerta>
        {historico.erro ? (
          <EstadoErro titulo="Não foi possível carregar o histórico" mensagem={mensagemDeErro(historico.erro)} aoTentarDeNovo={historico.recarregar} tentando={historico.carregando} />
        ) : (
          <>
            <Tabela
              legenda="Histórico de concessões e revogações, do mais novo ao mais antigo"
              colunas={colunasHistorico}
              linhas={registros}
              chave={(r) => `${r.criadoEm}|${r.acao}|${r.pessoaId}`}
              carregando={historico.carregando}
              vazio={<EstadoVazio nivel="tabela" titulo="Nada registrado ainda" />}
            />
            {erroMais && (
              <Alerta tom="danger" titulo="Não foi possível carregar mais registros">
                {erroMais}
              </Alerta>
            )}
            {proximoCursor && (
              <div>
                <Botao variante="outline-primary" onClick={() => void carregarMais()} carregando={carregandoMais} disabled={cursorVelho}>
                  Carregar mais
                </Botao>
              </div>
            )}
          </>
        )}
      </section>

      {conceder && (
        <ModalConceder
          aoFechar={() => setConceder(false)}
          aoConceder={(item) => {
            setConceder(false);
            toast.sucesso(`${item.papel === 'UPP' ? 'Acesso de equipe' : 'Acesso de administrador'} concedido a ${item.pessoaRotulo} (${item.pessoaId}).`);
            recarregarTudo();
          }}
          aoListaDesatualizada={recarregarTudo}
        />
      )}
      {revogar && (
        <ModalRevogar
          alvo={revogar}
          ehVoce={meuId !== undefined && revogar.pessoaId === meuId}
          aoFechar={() => {
            setRevogar(null);
            focarTitulo(true);
          }}
          aoRevogar={() => {
            const nome = `${revogar.pessoaRotulo} (${revogar.pessoaId})`;
            setRevogar(null);
            toast.sucesso(`Acesso de ${nome} revogado.`);
            recarregarTudo();
            focarTitulo();
          }}
          aoListaDesatualizada={recarregarTudo}
        />
      )}
    </Pagina>
  );
}
