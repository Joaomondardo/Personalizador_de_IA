'use client';

import { Botao, CaixaSelecao, Campo, Select } from '@/componentes';
import type { CardBaseCatalogo, CondicaoObrigatorio, ExigenciaDoObjetivo, ObjetivoCatalogo, PerguntaObjetivo } from '../../../../_api/perfis';

// "Obrigatório se" (PR T2; G13, opção (a) do Ruda). A Upp escolhe uma condição simples, sem E/OU: a resposta de uma pergunta, ou o objetivo
// escolhido. Os textos desta tela foram aprovados pelo João em 21/12.

type Modo = 'nenhuma' | 'resposta' | 'objetivo';
type Erros = Record<string, string>;

const ROTULO_MODO: Record<Modo, string> = { nenhuma: 'Sem condição', resposta: 'Se uma resposta for…', objetivo: 'Se o objetivo for…' };
const ROTULO_SIM_NAO = [{ valor: 'sim', rotulo: 'Sim' }, { valor: 'nao', rotulo: 'Não' }];

/** Perguntas que podem ser a base de uma condição: as que têm resposta de lista fechada. */
const comListaFechada = (p: PerguntaObjetivo) => p.tipo === 'sim_nao' || p.tipo === 'escolha' || p.tipo === 'multipla';

function respostasDa(p: PerguntaObjetivo) {
  return p.tipo === 'sim_nao' ? ROTULO_SIM_NAO : (p.opcoes ?? []).map((o) => ({ valor: o.id, rotulo: o.texto || o.id }));
}
const paraValor = (p: PerguntaObjetivo, resposta: string | boolean): string => (p.tipo === 'sim_nao' ? (resposta === true ? 'sim' : 'nao') : String(resposta));
const deValor = (p: PerguntaObjetivo, v: string): string | boolean => (p.tipo === 'sim_nao' ? v === 'sim' : v);

function primeiraResposta(p: PerguntaObjetivo): string | boolean {
  return p.tipo === 'sim_nao' ? true : (p.opcoes?.[0]?.id ?? '');
}

/** Pergunta + resposta: a metade "uma resposta" da condição. */
function EscolhaDeResposta({ valor, aoMudar, perguntas, nome }: { valor: { pergunta: string; resposta: string | boolean }; aoMudar: (v: { pergunta: string; resposta: string | boolean }) => void; perguntas: PerguntaObjetivo[]; nome: string }) {
  const atual = perguntas.find((p) => p.id === valor.pergunta);
  return (
    <>
      <Select
        aria-label={`${nome}: pergunta`}
        valor={valor.pergunta}
        opcoes={perguntas.map((p) => ({ valor: p.id, rotulo: p.texto || p.id }))}
        aoMudar={(id) => {
          const p = perguntas.find((x) => x.id === id);
          if (p) aoMudar({ pergunta: p.id, resposta: primeiraResposta(p) });
        }}
        placeholder="Escolha a pergunta"
      />
      {atual && (
        <Select
          aria-label={`${nome}: resposta`}
          valor={paraValor(atual, valor.resposta)}
          opcoes={respostasDa(atual)}
          aoMudar={(v) => v && aoMudar({ pergunta: atual.id, resposta: deValor(atual, v) })}
          placeholder="Escolha a resposta"
        />
      )}
    </>
  );
}

/**
 * Editor de uma condição "obrigatório se". `permiteObjetivo`: na pergunta a condição é só a resposta de outra pergunta do mesmo objetivo;
 * no card, também pode ser o objetivo escolhido.
 */
export function EditorCondicao({
  rotulo,
  ajuda,
  nome,
  valor,
  aoMudar,
  perguntas,
  objetivos,
  permiteObjetivo,
  erro,
}: {
  rotulo: string;
  ajuda?: string;
  nome: string;
  valor: CondicaoObrigatorio | undefined;
  aoMudar: (v: CondicaoObrigatorio | undefined) => void;
  perguntas: PerguntaObjetivo[];
  objetivos: ObjetivoCatalogo[];
  permiteObjetivo: boolean;
  erro?: string;
}) {
  const candidatas = perguntas.filter(comListaFechada);
  const modo: Modo = !valor ? 'nenhuma' : 'objetivos' in valor ? 'objetivo' : 'resposta';
  const modos: Modo[] = permiteObjetivo ? ['nenhuma', 'resposta', 'objetivo'] : ['nenhuma', 'resposta'];
  const mudarModo = (m: Modo | '') => {
    if (m === 'nenhuma' || m === '') aoMudar(undefined);
    else if (m === 'objetivo') aoMudar({ objetivos: [] });
    else if (candidatas[0]) aoMudar({ pergunta: candidatas[0].id, resposta: primeiraResposta(candidatas[0]) });
  };
  return (
    <Campo rotulo={rotulo} opcional ajuda={ajuda} erro={erro}>
      <div className="u-stack">
        <Select aria-label={`${nome}: tipo de condição`} valor={modo} opcoes={modos.map((m) => ({ valor: m, rotulo: ROTULO_MODO[m] }))} aoMudar={mudarModo} />
        {valor && 'pergunta' in valor && (candidatas.length > 0 ? <EscolhaDeResposta valor={valor} aoMudar={aoMudar} perguntas={candidatas} nome={nome} /> : <p className="u-help">Não há pergunta de sim ou não, de escolha ou de várias opções para usar na condição.</p>)}
        {valor && 'objetivos' in valor && (
          <div className="u-stack" role="group" aria-label={`${nome}: objetivos`}>
            {objetivos.map((o) => (
              <CaixaSelecao
                key={o.id}
                rotulo={o.titulo || o.id}
                checked={valor.objetivos.includes(o.id)}
                onChange={(e) => aoMudar({ objetivos: e.target.checked ? [...valor.objetivos, o.id] : valor.objetivos.filter((x) => x !== o.id) })}
              />
            ))}
          </div>
        )}
      </div>
    </Campo>
  );
}

/** As perguntas de todos os objetivos, sem repetir o mesmo id (o mesmo id em objetivos diferentes é a mesma pergunta). */
export function perguntasDoCatalogo(objetivos: ObjetivoCatalogo[]): PerguntaObjetivo[] {
  const vistos = new Map<string, PerguntaObjetivo>();
  for (const o of objetivos) for (const p of o.perguntas ?? []) if (!vistos.has(p.id)) vistos.set(p.id, p);
  return [...vistos.values()];
}

const CAMPOS_EXIGIVEIS = [
  { valor: 'conhecimento.bases', rotulo: 'Base de conhecimento vinculada' },
  { valor: 'empresa.site', rotulo: 'Site da empresa preenchido' },
  { valor: 'habilidade', rotulo: 'Habilidade ligada' },
];

/** O que o objetivo exige para publicar (PR T2): base, site da empresa ou uma habilidade, cada um com a sua condição opcional. */
export function EditorExigencias({
  exige,
  perguntas,
  habilidades,
  onde,
  erros,
  aoMudar,
}: {
  exige: ExigenciaDoObjetivo[];
  perguntas: PerguntaObjetivo[];
  habilidades: Array<{ chave: string; nome: string }>;
  onde: string;
  erros: Erros;
  aoMudar: (e: ExigenciaDoObjetivo[]) => void;
}) {
  const candidatas = perguntas.filter(comListaFechada);
  const trocar = (i: number, e: ExigenciaDoObjetivo) => aoMudar(exige.map((x, j) => (j === i ? e : x)));
  const tipoDe = (campo: string) => (campo.startsWith('habilidade:') ? 'habilidade' : campo);
  return (
    <fieldset className="u-field" style={{ border: 0, padding: 0, margin: '0 0 var(--up-space-4)', minWidth: 0 }}>
      <legend className="u-label" style={{ padding: 0 }}>
        O que este objetivo exige <span className="u-label__opt">(opcional)</span>
      </legend>
      <p className="u-help">Sem isso preenchido, o agente com este objetivo não publica. Cada item pode valer só quando uma resposta for a escolhida.</p>
      <div className="u-stack">
        {exige.map((e, i) => (
          <div key={i} className="u-stack" style={{ borderLeft: '2px solid var(--up-border, #ddd)', paddingLeft: 'var(--up-space-3)' }}>
            <Select
              aria-label={`Exigência ${i + 1}`}
              valor={tipoDe(e.campo)}
              opcoes={CAMPOS_EXIGIVEIS}
              aoMudar={(v) => v && trocar(i, { ...e, campo: v === 'habilidade' ? `habilidade:${habilidades[0]?.chave ?? ''}` : v })}
            />
            {e.campo.startsWith('habilidade:') && (
              <Select
                aria-label={`Exigência ${i + 1}: habilidade`}
                valor={e.campo.slice('habilidade:'.length)}
                opcoes={habilidades.map((h) => ({ valor: h.chave, rotulo: h.nome }))}
                aoMudar={(v) => v && trocar(i, { ...e, campo: `habilidade:${v}` })}
              />
            )}
            <EditorCondicao
              rotulo="Vale quando"
              nome={`Exigência ${i + 1}`}
              valor={e.se}
              perguntas={candidatas}
              objetivos={[]}
              permiteObjetivo={false}
              aoMudar={(v) => {
                const { se: _se, ...resto } = e;
                trocar(i, v && 'pergunta' in v ? { ...resto, se: v } : resto);
              }}
              {...(erros[`${onde}.${i}.se`] ? { erro: erros[`${onde}.${i}.se`] } : {})}
            />
            {erros[`${onde}.${i}.campo`] && <p className="u-error" role="alert">{erros[`${onde}.${i}.campo`]}</p>}
            <div>
              <Botao variante="ghost" tamanho="sm" icone="lixeira" onClick={() => aoMudar(exige.filter((_, j) => j !== i))}>
                Remover exigência {i + 1}
              </Botao>
            </div>
          </div>
        ))}
      </div>
      <div>
        <Botao variante="outline-primary" tamanho="sm" icone="mais" onClick={() => aoMudar([...exige, { campo: 'conhecimento.bases' }])}>
          Adicionar exigência
        </Botao>
      </div>
    </fieldset>
  );
}

/** Cards da base do agente do catálogo: a Upp muda só o nível (sempre ou "obrigatório se"); o resto do card segue como está (PR T2). */
export function EditorCondicaoDosCards({ cards, objetivos, erros, aoMudar }: { cards: CardBaseCatalogo[]; objetivos: ObjetivoCatalogo[]; erros: Erros; aoMudar: (c: CardBaseCatalogo[]) => void }) {
  const perguntas = perguntasDoCatalogo(objetivos);
  const trocar = (i: number, c: CardBaseCatalogo) => aoMudar(cards.map((x, j) => (j === i ? c : x)));
  return (
    <div className="u-stack">
      {cards.map((c, i) => (
        <div key={c.id} className="u-stack">
          <CaixaSelecao
            rotulo={`${c.titulo}: obrigatório sempre`}
            checked={c.obrigatorio}
            onChange={(e) => {
              const { obrigatorioSe: _c, ...resto } = c;
              trocar(i, { ...resto, obrigatorio: e.target.checked });
            }}
          />
          {!c.obrigatorio && (
            <EditorCondicao
              rotulo={`${c.titulo}: obrigatório se`}
              nome={`Card ${c.titulo}`}
              valor={c.obrigatorioSe}
              perguntas={perguntas}
              objetivos={objetivos}
              permiteObjetivo
              aoMudar={(v) => {
                const { obrigatorioSe: _c, ...resto } = c;
                trocar(i, v ? { ...resto, obrigatorioSe: v } : resto);
              }}
              {...(erros[`cardsBase.${i}.obrigatorioSe`] ? { erro: erros[`cardsBase.${i}.obrigatorioSe`] } : {})}
            />
          )}
          {erros[`cardsBase.${i}.id`] && <p className="u-error" role="alert">{erros[`cardsBase.${i}.id`]}</p>}
        </div>
      ))}
      {erros.cardsBase && <p className="u-error" role="alert">{erros.cardsBase}</p>}
    </div>
  );
}
