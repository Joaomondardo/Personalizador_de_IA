'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AbasPilula, Alerta, Botao, Busca, CabecalhoPagina, Esqueleto, EstadoErro, EstadoSemPermissao, EstadoVazio, Icone, ModalConfirmacao, Pagina, Paginacao, Selo, textoContador, useToast } from '@/componentes';
import { codigoDeErro, mensagemDeErro } from '@/lib/erros';
import { formatarData } from '@/lib/formatar';
import { useAtrasado, useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { ROTULO_CANAL, ROTULO_FILTRO, agentesApi, type FiltroEstado, type ItemAgente, type VagasAgentes } from '../../_api/agentes';
import { MenuAcoes } from './_componentes/MenuAcoes';
import { ModalDuplicar } from './_componentes/ModalDuplicar';
import { ModalNovoAgente } from './_componentes/ModalNovoAgente';
import { ModalWebhookAgente } from './_componentes/ModalWebhookAgente';
import { SeloEstado } from './_componentes/SeloEstado';

const FILTROS: FiltroEstado[] = ['ATIVOS', 'RASCUNHO', 'PUBLICADO', 'ARQUIVADO', 'TODOS'];
const POR_PAGINA = 12;

const ROTULO_TOM: Record<string, string> = {
  profissional: 'Tom profissional e acolhedor',
  proximo: 'Tom natural e próximo',
  formal: 'Tom formal e objetivo',
  consultivo: 'Tom consultivo e persuasivo',
  tecnico: 'Tom técnico e didático',
  descontraido: 'Tom descontraído e humanizado',
};

function IndicadorVagas({ vagas }: { vagas: VagasAgentes }) {
  const pct = vagas.limite > 0 ? Math.min(100, Math.round((vagas.usados / vagas.limite) * 100)) : 100;
  return (
    <div className="u-agente-vagas">
      <p className="u-agente-vagas__texto">
        <strong>
          {vagas.usados} de {vagas.limite}
        </strong>{' '}
        {vagas.limite === 1 ? 'agente em uso' : 'agentes em uso'}
      </p>
      <div className="u-progress" role="progressbar" aria-label="Agentes em uso" aria-valuemin={0} aria-valuemax={vagas.limite} aria-valuenow={vagas.usados} aria-valuetext={`${vagas.usados} de ${vagas.limite} agentes em uso`}>
        <div className="u-progress__barra" style={{ width: `${pct}%` }} />
      </div>
      <p className="u-agente-vagas__apoio">Agentes arquivados não ocupam vaga.</p>
    </div>
  );
}

function CartaoAgente({ agente, podeVerWebhook, aoWebhook, aoDuplicar, aoArquivar, aoRestaurar }: { agente: ItemAgente; podeVerWebhook: boolean; aoWebhook: (a: ItemAgente) => void; aoDuplicar: (a: ItemAgente) => void; aoArquivar: (a: ItemAgente) => void; aoRestaurar: (a: ItemAgente) => void }) {
  const arquivado = agente.estado === 'ARQUIVADO';
  const acoes = [
    { rotulo: 'Abrir', icone: 'editar' as const, href: `/agentes/${agente.id}` },
    { rotulo: 'Histórico de versões', icone: 'relogio' as const, href: `/agentes/${agente.id}/versoes` },
    ...(podeVerWebhook ? [{ rotulo: 'Webhook', icone: 'agente' as const, aoClicar: () => aoWebhook(agente) }] : []),
    ...(!arquivado ? [{ rotulo: 'Duplicar', icone: 'copiar' as const, aoClicar: () => aoDuplicar(agente) }] : []),
    ...(!arquivado ? [{ rotulo: 'Arquivar', icone: 'caixa' as const, aoClicar: () => aoArquivar(agente), perigo: true }] : []),
    ...(arquivado ? [{ rotulo: 'Restaurar', icone: 'recarregar' as const, aoClicar: () => aoRestaurar(agente) }] : []),
  ];
  return (
    <article className={arquivado ? 'u-item-card u-item-card--arquivado' : 'u-item-card'}>
      <div className="u-item-card__topo">
        <h2 className="u-item-card__titulo">
          <Link href={`/agentes/${agente.id}`}>{agente.nome}</Link>
        </h2>
        <div className="u-agente-menu-topo">
          <MenuAcoes rotulo={`Ações do agente ${agente.nome}`} acoes={acoes} />
        </div>
      </div>
      <div className="u-row">
        <SeloEstado estado={agente.estado} />
        <Selo>{agente.perfil.nome}</Selo>
        {agente.tom && ROTULO_TOM[agente.tom] && <Selo>{ROTULO_TOM[agente.tom]}</Selo>}
      </div>
      <p className="u-item-card__desc">{agente.resumo || 'Sem descrição.'}</p>
      <div className="u-item-card__meta">
        {agente.versaoPublicada ? (
          <span>
            <Icone nome="sucesso" />
            Versão {agente.versaoPublicada.numero} publicada em {formatarData(agente.versaoPublicada.publicadaEm)}
          </span>
        ) : (
          <span>
            <Icone nome="editar" />
            Ainda não publicado
          </span>
        )}
        <span>
          <Icone nome="agente" />
          {agente.canal.configurado ? `Webhook ativo (${ROTULO_CANAL[agente.canal.tipo] ?? agente.canal.tipo})` : 'Webhook ainda não gerado'}
        </span>
        <span>Atualizado em {formatarData(agente.atualizadoEm)}</span>
      </div>
      {agente.estado === 'PUBLICADO_COM_ALTERACOES' && <p className="u-agente-aviso-card">Há alterações que ainda não foram publicadas.</p>}
    </article>
  );
}

function EsqueletoCartoes() {
  return (
    <div className="u-cards-grid" role="status" aria-live="polite">
      <span className="u-sr-only">Carregando agentes</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="u-item-card" aria-hidden="true">
          <Esqueleto largura="70%" altura="1.25rem" />
          <Esqueleto largura="8rem" altura="1.5rem" forma="pilula" />
          <Esqueleto />
          <Esqueleto largura="60%" />
        </div>
      ))}
    </div>
  );
}

export function ConteudoAgentes() {
  const router = useRouter();
  const toast = useToast();
  const { sessao, tratarErro } = useSessao();
  const [busca, setBusca] = useState('');
  const [estado, setEstado] = useState<FiltroEstado>('ATIVOS');
  const [pagina, setPagina] = useState(1);
  const [novo, setNovo] = useState(false);
  const [duplicando, setDuplicando] = useState<ItemAgente | null>(null);
  const [arquivando, setArquivando] = useState<ItemAgente | null>(null);
  const [restaurando, setRestaurando] = useState<ItemAgente | null>(null);
  const [verWebhook, setVerWebhook] = useState<ItemAgente | null>(null);
  const [acaoCarregando, setAcaoCarregando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const buscaAtrasada = useAtrasado(busca.trim());
  const empresaId = sessao.conta.id;
  // O endereco do webhook so e visto pelo gestor da empresa e pela Upp.
  const podeVerWebhook = sessao.papel === 'CLIENTE_GESTOR' || sessao.papel === 'MASTER';

  const lista = useCarregar((s) => agentesApi.listar({ busca: buscaAtrasada, estado, pagina, porPagina: POR_PAGINA }, s), [buscaAtrasada, estado, pagina, empresaId]);
  const vagasCarga = useCarregar((s) => agentesApi.vagas(s), [empresaId]);

  // Voltar do editor para a lista mantem a busca e o filtro de antes (so durante a sessao do navegador).
  const [restaurado, setRestaurado] = useState(false);
  useEffect(() => {
    try {
      const salvo = JSON.parse(window.sessionStorage.getItem('agentes.filtro') ?? 'null') as { busca?: string; estado?: FiltroEstado } | null;
      if (salvo?.busca) setBusca(salvo.busca);
      if (salvo?.estado) setEstado(salvo.estado);
    } catch {
      /* armazenamento indisponivel: segue sem lembrar */
    }
    setRestaurado(true);
  }, []);
  useEffect(() => {
    if (!restaurado) return;
    try {
      window.sessionStorage.setItem('agentes.filtro', JSON.stringify({ busca, estado }));
    } catch {
      /* idem */
    }
  }, [busca, estado, restaurado]);

  useEffect(() => setPagina(1), [buscaAtrasada, estado]);

  const vagas = vagasCarga.dados;
  const itens = lista.dados?.itens ?? [];
  const total = lista.dados?.total ?? 0;
  const filtrando = Boolean(buscaAtrasada) || estado !== 'ATIVOS';
  const semAcesso = vagas ? !vagas.acessoHabilitado : false;
  const noLimite = vagas ? vagas.acessoHabilitado && vagas.disponiveis <= 0 : false;
  const podeCriar = !semAcesso && !noLimite;

  function atualizarTudo() {
    lista.recarregarSilencioso();
    vagasCarga.recarregarSilencioso();
  }

  async function alternarArquivamento(alvo: ItemAgente, restaurar: boolean) {
    setAcaoCarregando(true);
    setErroAcao(null);
    try {
      if (restaurar) await agentesApi.restaurar(alvo.id);
      else await agentesApi.arquivar(alvo.id);
      toast.sucesso(restaurar ? 'Agente restaurado. Ele voltou a ocupar uma vaga.' : 'Agente arquivado. O histórico foi preservado e a vaga foi liberada.');
      setArquivando(null);
      setRestaurando(null);
      atualizarTudo();
    } catch (e) {
      if (!tratarErro(e)) setErroAcao(codigoDeErro(e) === 'LIMITE_ATINGIDO' ? `${mensagemDeErro(e)} Arquive outro agente ou fale com a Upp para ampliar o limite.` : mensagemDeErro(e));
    } finally {
      setAcaoCarregando(false);
    }
  }

  const botaoNovo = (
    <Botao icone="mais" onClick={() => setNovo(true)} disabled={!podeCriar} aria-describedby={!podeCriar && vagas ? 'aviso-vagas' : undefined}>
      Novo agente
    </Botao>
  );

  return (
    <Pagina>
      <CabecalhoPagina
        titulo="Agentes"
        contador={lista.dados ? textoContador(total, 'agente', 'agentes') : undefined}
        descricao="Crie, teste e publique os agentes que atendem os clientes da sua empresa."
        acaoPrimaria={botaoNovo}
        aoRecarregar={atualizarTudo}
        recarregando={lista.recarregando || vagasCarga.recarregando}
      />

      {vagasCarga.carregando ? null : vagas && !semAcesso ? (
        <div className="u-agente-vagas-bloco">
          <IndicadorVagas vagas={vagas} />
          {noLimite && (
            <div id="aviso-vagas">
              <Alerta tom="warning" titulo="Você chegou ao limite de agentes">
                Para criar outro agente, arquive um que não use mais ou fale com a Upp para ampliar o limite da sua empresa.
              </Alerta>
            </div>
          )}
        </div>
      ) : null}

      {semAcesso ? (
        <EstadoSemPermissao
          titulo="O acesso aos agentes ainda não foi liberado"
          mensagem="A sua empresa ainda não está habilitada para criar agentes. Fale com a Upp para liberar o acesso."
        />
      ) : (
        <>
          <div className="u-toolbar">
            <div className="u-toolbar__busca">
              <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar agentes pelo nome" placeholder="Buscar agentes pelo nome" />
            </div>
            <AbasPilula rotulo="Filtrar por estado" ativa={estado} aoMudar={setEstado} itens={FILTROS.map((f) => ({ id: f, rotulo: ROTULO_FILTRO[f] }))} />
          </div>

          {lista.carregando ? (
            <EsqueletoCartoes />
          ) : lista.erro ? (
            <EstadoErro mensagem="Não foi possível carregar os agentes. Verifique sua conexão e tente de novo." aoTentarDeNovo={lista.recarregar} tentando={lista.recarregando} />
          ) : itens.length === 0 ? (
            filtrando ? (
              <EstadoVazio
                icone="busca"
                titulo="Nenhum agente encontrado"
                descricao="Nenhum agente combina com a busca ou com o filtro escolhido."
                acao={<Botao variante="outline-primary" onClick={() => { setBusca(''); setEstado('ATIVOS'); }}>Limpar filtros</Botao>}
              />
            ) : (
              <EstadoVazio
                icone="agente"
                titulo="Você ainda não criou nenhum agente"
                descricao="Escolha um perfil, dê um nome e personalize o agente. Ele só atende clientes depois de publicado."
                acao={podeCriar ? botaoNovo : undefined}
              />
            )
          ) : (
            <>
              <div className="u-cards-grid">
                {itens.map((a) => (
                  <CartaoAgente key={a.id} agente={a} podeVerWebhook={podeVerWebhook} aoWebhook={setVerWebhook} aoDuplicar={(x) => setDuplicando(x)} aoArquivar={(x) => { setErroAcao(null); setArquivando(x); }} aoRestaurar={(x) => { setErroAcao(null); setRestaurando(x); }} />
                ))}
              </div>
              {total > POR_PAGINA && <Paginacao pagina={pagina} totalPaginas={Math.ceil(total / POR_PAGINA)} aoMudar={setPagina} />}
            </>
          )}
        </>
      )}

      <ModalNovoAgente aberto={novo} aoFechar={() => setNovo(false)} aoCriado={(a) => { setNovo(false); lista.recarregarSilencioso(); vagasCarga.recarregarSilencioso(); router.push(`/agentes/${a.id}`); }} />
      <ModalWebhookAgente agente={verWebhook} aoFechar={() => setVerWebhook(null)} aoAlterado={atualizarTudo} />
      <ModalDuplicar agente={duplicando} aoFechar={() => setDuplicando(null)} aoDuplicado={(id) => { setDuplicando(null); router.push(`/agentes/${id}`); }} />
      <ModalConfirmacao
        aberto={arquivando !== null}
        aoFechar={() => setArquivando(null)}
        aoConfirmar={() => arquivando && alternarArquivamento(arquivando, false)}
        carregando={acaoCarregando}
        erro={erroAcao}
        titulo="Arquivar este agente?"
        rotuloConfirmar="Arquivar agente"
        descricao={
          <p>
            <strong>{arquivando?.nome}</strong> deixa de atender novas conversas e libera uma vaga. O histórico e as versões publicadas ficam guardados, e você pode restaurá-lo quando houver vaga.
          </p>
        }
      />
      <ModalConfirmacao
        aberto={restaurando !== null}
        aoFechar={() => setRestaurando(null)}
        aoConfirmar={() => restaurando && alternarArquivamento(restaurando, true)}
        carregando={acaoCarregando}
        erro={erroAcao}
        destrutivo={false}
        titulo="Restaurar este agente?"
        rotuloConfirmar="Restaurar agente"
        descricao={<p>O agente volta para a lista e ocupa uma vaga. O histórico e a última versão publicada são preservados.</p>}
      />
    </Pagina>
  );
}
