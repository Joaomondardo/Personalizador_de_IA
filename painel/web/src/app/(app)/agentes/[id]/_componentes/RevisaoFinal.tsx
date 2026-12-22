import { Alerta, Botao, Esqueleto, LinkTexto } from '@/componentes';
import type { EtapaDaRevisao, IdEtapa, RevisaoFinal as Revisao } from '../../../../_api/agentes';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { ListaDeMudancas, ListaDoResumo, tituloComContagem } from './ResumoPorEtapa';

// Revisão final (DEV-366, seção 5.3): o rascunho por etapa, com o que muda desde a versão vigente. Só mostra o que `GET /agents/:id/review`
// devolve. Textos: PROPOSTA (aguardam aprovação da Upp), menos os dois de "nenhuma diferença", que já existiam na janela.

/** Publicar criaria uma versão igual ou seria recusado: a revisão já mostra o motivo. */
export function impedePublicar(r: Revisao): boolean {
  return r.estado === 'igual' || [r.pendencias, ...r.etapas.map((e) => e.pendencias)].flat().some((p) => p.bloqueia);
}

function fraseDoEstado(r: Revisao, promptDesatualizado: boolean): string | null {
  if (!r.vigente) return 'Esta é a primeira publicação. Confira o que o agente vai usar.';
  if (r.estado === 'igual') return `Nada mudou desde a versão ${r.vigente.numero}. Não há o que publicar.`;
  if (r.etapas.some((e) => e.situacao === 'alterada')) return null;
  if (r.soOrdemMudou) return 'A ordem de alguns itens mudou.';
  return promptDesatualizado
    ? 'Os seus campos não mudaram. As instruções do agente foram atualizadas pelo sistema e esta publicação as aplica.'
    : 'Nenhuma diferença nos campos que você pode ver. A mudança pode estar em campos definidos pela Upp.';
}

function Etapa({ e, vigente, aoEditar }: { e: EtapaDaRevisao; vigente: number | null; aoEditar?: (id: IdEtapa) => void }) {
  const bloqueios = e.pendencias.filter((p) => p.bloqueia);
  return (
    <li className="u-revisao__etapa">
      <div className="u-revisao__topo">
        <h4 className="u-agente-grupo__titulo">{e.situacao === 'alterada' ? tituloComContagem(e.titulo, e.mudancas.length) : e.titulo}</h4>
        {aoEditar && e.resumo.some((i) => i.editavel) && (
          <Botao variante="ghost" tamanho="sm" aria-label={`Editar: ${e.titulo}`} onClick={() => aoEditar(e.etapa)}>Editar</Botao>
        )}
      </div>
      {bloqueios.map((p, i) => (
        <p key={i} className="u-revisao__pendencia">{p.mensagem}</p>
      ))}
      {e.bases?.map((b) => (
        <p key={b.baseId} className="u-apoio"><strong>{b.nome}:</strong> {b.situacao === 'REVISAO_NOVA' ? 'Há uma revisão mais nova desta base.' : 'Indisponível'}</p>
      ))}
      {e.situacao === 'alterada' ? (
        <ListaDeMudancas mudancas={e.mudancas} antes="Antes" depois="Agora" />
      ) : e.situacao === 'nova' ? (
        <ListaDoResumo itens={e.resumo} />
      ) : (
        <details className="u-revisao__igual">
          <summary>Sem alterações desde a versão {vigente}</summary>
          <ListaDoResumo itens={e.resumo} />
        </details>
      )}
    </li>
  );
}

export function RevisaoFinal({ revisao: r, falhou, promptDesatualizado, aoEditar }: { revisao: Revisao | null; falhou: boolean; promptDesatualizado: boolean; aoEditar?: (id: IdEtapa) => void }) {
  const { rotaDadosDaEmpresa } = useAmbienteAgentes();
  const frase = r && fraseDoEstado(r, promptDesatualizado);
  return (
    <section aria-labelledby="pub-revisao" className="u-stack">
      <h3 id="pub-revisao" className="u-agente-grupo__titulo">Revise antes de publicar</h3>
      {falhou ? (
        <Alerta tom="warning">Não foi possível carregar a revisão. Você ainda pode publicar.</Alerta>
      ) : !r ? (
        <div className="u-stack" role="status" aria-live="polite">
          <span className="u-sr-only">Carregando a revisão</span>
          <Esqueleto /><Esqueleto largura="70%" />
        </div>
      ) : (
        <>
          {frase && <p className="u-apoio">{frase}</p>}
          {r.pendencias.filter((p) => p.bloqueia).map((p, i) => (
            <p key={i} className="u-revisao__pendencia">{p.mensagem}</p>
          ))}
          {r.empresa.situacao === 'alteracoes_nao_publicadas' && (
            <p className="u-apoio">
              Os dados da empresa têm alterações não publicadas.
              {r.empresa.podeEditar && <> <LinkTexto href={rotaDadosDaEmpresa}>Abrir os dados da empresa</LinkTexto></>}
            </p>
          )}
          <ul className="u-revisao">
            {r.etapas.map((e) => (
              <Etapa key={e.etapa} e={e} vigente={r.vigente?.numero ?? null} aoEditar={aoEditar} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
