import { Selo, type StatusSelo } from '@/componentes';
import type { ItemDeResumo, Mudanca, TipoMudanca, ValorResumido } from '../../../../_api/agentes';

// O resumo por etapa da API (DEV-366), usado pelo histórico e pela revisão final. Rótulos e valores já vêm em texto: aqui não se monta
// diferença nem se traduz campo. Textos de tela: PROPOSTA (aguardam aprovação da Upp).

const MARCA: Record<TipoMudanca, { texto: string; status: StatusSelo }> = {
  adicionado: { texto: 'Novo', status: 'ativo' },
  removido: { texto: 'Removido', status: 'erro' },
  editado: { texto: 'Alterado', status: 'info' },
};
const Marca = ({ tipo }: { tipo: TipoMudanca }) => <Selo status={MARCA[tipo].status}>{MARCA[tipo].texto}</Selo>;

/** "Tom de voz: 1 alteração". */
export const tituloComContagem = (titulo: string, n: number) => `${titulo}: ${n} ${n === 1 ? 'alteração' : 'alterações'}`;

/** O texto da API é cortado em 200 caracteres. Quando o corte esconde a diferença, mostra o texto inteiro. */
function textoInteiro(valor: ValorResumido): string {
  const { bruto } = valor;
  if (typeof bruto === 'string') return bruto;
  const texto = typeof bruto === 'object' && bruto !== null ? (bruto as { texto?: unknown }).texto : undefined;
  return typeof texto === 'string' ? texto : valor.texto;
}

/** O que mudou nos campos de uma etapa. `antes` e `depois`: como o leitor de tela anuncia cada lado. */
export function ListaDeMudancas({ mudancas, antes, depois }: { mudancas: Mudanca[]; antes: string; depois: string }) {
  return (
    <ul className="u-agente-diferencas">
      {mudancas.map((m) => {
        const texto = m.antes && m.depois && m.antes.texto === m.depois.texto ? textoInteiro : (v: ValorResumido) => v.texto;
        return (
          <li key={m.campo}>
            <span className="u-agente-mudanca__linha">
              <span className="u-agente-diferencas__campo">{m.rotulo}</span>
              {!m.itens && <Marca tipo={m.tipo} />}
            </span>
            {m.itens ? (
              <ul className="u-agente-mudanca__itens">
                {m.itens.map((i, n) => (
                  <li key={n} className="u-agente-mudanca__linha">
                    <Marca tipo={i.tipo} />
                    <span className="u-agente-diferencas__para">{i.texto}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                {m.antes && <span className="u-agente-diferencas__de"><span className="u-sr-only">{antes}: </span>{texto(m.antes)}</span>}
                {m.depois && <span className="u-agente-diferencas__para"><span className="u-sr-only">{depois}: </span>{texto(m.depois)}</span>}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** O que uma etapa tem: um campo por linha. */
export function ListaDoResumo({ itens }: { itens: ItemDeResumo[] }) {
  return (
    <dl className="u-agente-resumo-etapa">
      {itens.map((i) => (
        <div key={i.campo} className="u-meta">
          <dt>{i.rotulo}</dt>
          {i.valor.itens?.length ? i.valor.itens.map((t, n) => <dd key={n}>{t}</dd>) : <dd>{i.valor.texto}</dd>}
        </div>
      ))}
    </dl>
  );
}
