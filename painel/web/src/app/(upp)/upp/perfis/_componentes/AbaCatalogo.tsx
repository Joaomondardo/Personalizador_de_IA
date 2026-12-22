'use client';

import { Alternador, AreaTexto, Botao, CaixaSelecao, Campo, Cartao, Entrada, Select } from '@/componentes';
import { LIMITES_PERGUNTA, LIMITES_SELOS, ROTULO_CAMPO, ROTULO_OBRIGAVEL, type DefinicaoPerfil, type ModeloPerfil, type ObjetivoCatalogo, type OpcaoPergunta, type PerguntaObjetivo, type TipoPergunta } from '../../../../_api/perfis';
import type { Erros, Mudar } from './abas-simples';
import { EditorCondicao, EditorCondicaoDosCards, EditorExigencias } from './EditorCondicao';

/** Uma linha por item: exemplos e opcoes das perguntas sao listas curtas. */
const paraLinhas = (itens: string[]) => itens.join('\n');
const deLinhas = (texto: string) => texto.split('\n').map((l) => l.trim()).filter(Boolean);

function idSugerido(titulo: string, existentes: string[]): string {
  const base =
    titulo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 34) || 'objetivo';
  let id = base;
  for (let n = 2; existentes.includes(id); n += 1) id = `${base}-${n}`;
  return id;
}

/**
 * Catalogo (E1.1, decisoes de 18/12): o perfil e o agente do catalogo. Aqui a Upp decide se ele aparece para o cliente escolher,
 * quais campos sao obrigatorios para publicar (ids da lista C2) e quais objetivos o cliente pode escolher.
 */
export function AbaCatalogo({ def, mudar, modelo, erros, nomesHabilidades = {} }: { def: DefinicaoPerfil; mudar: Mudar; modelo: ModeloPerfil; erros: Erros; nomesHabilidades?: Record<string, string> }) {
  const fixos = modelo.obrigatoriosFixos ?? [];
  const obrigaveis = modelo.idsObrigaveis ?? [];
  const marcados = new Set([...fixos, ...(def.obrigatorios ?? [])]);
  const objetivos = def.objetivos ?? [];
  const selos = def.selos ?? [];
  // Os campos vazios do meio seguem para a API, que aponta o selo em branco; só os vazios do fim saem.
  const mudarSelo = (i: number, texto: string) => {
    const proximo = Array.from({ length: LIMITES_SELOS.quantidade }, (_, j) => (j === i ? texto : selos[j] ?? ''));
    while (proximo.length > 0 && proximo[proximo.length - 1].trim() === '') proximo.pop();
    mudar({ selos: proximo });
  };

  const alternarObrigatorio = (id: string, v: boolean) => {
    const proximo = new Set(marcados);
    if (v) proximo.add(id);
    else proximo.delete(id);
    mudar({ obrigatorios: obrigaveis.filter((x) => proximo.has(x)) });
  };
  const mudarObjetivo = (i: number, p: Partial<ObjetivoCatalogo>) => mudar({ objetivos: objetivos.map((o, j) => (j === i ? { ...o, ...p } : o)) });

  return (
    <div className="u-stack" style={{ maxWidth: '48rem' }}>
      {/* Texto aprovado pelo João em 21/12: título, descrição e ajuda do cartão abaixo. */}
      <Cartao titulo="Cartão no catálogo" descricao="Os selos aparecem no cartão do agente quando o cliente escolhe no catálogo. A descrição do cartão fica na aba Geral.">
        {Array.from({ length: LIMITES_SELOS.quantidade }, (_, i) => (
          <Campo key={i} rotulo={`Selo ${i + 1}`} opcional erro={erros[`selos.${i}`]} ajuda={i === 0 ? `Até ${LIMITES_SELOS.quantidade} selos, de até ${LIMITES_SELOS.texto} caracteres cada.` : undefined}>
            <Entrada value={selos[i] ?? ''} maxLength={LIMITES_SELOS.texto} onChange={(e) => mudarSelo(i, e.target.value)} />
          </Campo>
        ))}
        {erros.selos && <p className="u-error" role="alert">{erros.selos}</p>}
      </Cartao>

      <Cartao titulo="Situação no catálogo" descricao="Só os agentes publicados aparecem para o cliente escolher. Os agentes que já nasceram deste modelo continuam funcionando se ele voltar para rascunho.">
        <Alternador
          marcado={def.situacaoCatalogo === 'PUBLICADO'}
          aoMudar={(v) => mudar({ situacaoCatalogo: v ? 'PUBLICADO' : 'RASCUNHO' })}
          rotulo="Publicado no catálogo"
          descricao={def.ativo ? 'Também depende das empresas liberadas na aba Empresas.' : 'O perfil está inativo: mesmo publicado, não aparece para o cliente.'}
        />
      </Cartao>

      <Cartao titulo="Campos obrigatórios" descricao="O cliente precisa preencher estes campos para publicar o agente. Nome, saudação e horário valem para todos os agentes.">
        {erros.obrigatorios && <p className="u-error" role="alert">{erros.obrigatorios}</p>}
        <div className="u-stack">
          {obrigaveis.map((id) => {
            const fixo = fixos.includes(id);
            return (
              <CaixaSelecao
                key={id}
                checked={marcados.has(id)}
                disabled={fixo}
                onChange={(e) => alternarObrigatorio(id, e.target.checked)}
                rotulo={ROTULO_OBRIGAVEL[id] ?? ROTULO_CAMPO[id] ?? id}
                descricao={fixo ? 'Obrigatório para todos os agentes.' : undefined}
              />
            );
          })}
        </div>
      </Cartao>

      <Cartao
        titulo="Objetivos que o cliente pode escolher"
        descricao="O cliente escolhe o objetivo do agente nesta lista. As perguntas viram campos na etapa do objetivo; os exemplos ajudam a completar: um por linha."
        rodape={
          <Botao variante="outline-primary" icone="mais" onClick={() => mudar({ objetivos: [...objetivos, { id: idSugerido('', objetivos.map((o) => o.id)), titulo: '', descricao: '', perguntas: [], exemplos: [] }] })}>
            Adicionar objetivo
          </Botao>
        }
      >
        {erros.objetivos && <p className="u-error" role="alert">{erros.objetivos}</p>}
        {objetivos.length === 0 && <p className="u-apoio">Nenhum objetivo ainda. Sem objetivos, o cliente não tem o que escolher na etapa de objetivo.</p>}
        <div className="u-stack">
          {objetivos.map((o, i) => (
            <Cartao
              key={i}
              nivel={3}
              titulo={o.titulo || `Objetivo ${i + 1}`}
              acoes={<Botao variante="ghost" soIcone icone="lixeira" aria-label={`Remover ${o.titulo || `objetivo ${i + 1}`}`} onClick={() => mudar({ objetivos: objetivos.filter((_, j) => j !== i) })} />}
            >
              <Campo rotulo="Título" obrigatorio erro={erros[`objetivos.${i}.titulo`]} contador={{ atual: o.titulo.length, max: 80 }}>
                <Entrada
                  value={o.titulo}
                  autoComplete="off"
                  onChange={(e) => {
                    const titulo = e.target.value;
                    // Enquanto o identificador segue o sugerido, acompanha o titulo; depois de editado a mao, fica.
                    const outros = objetivos.filter((_, j) => j !== i).map((x) => x.id);
                    const seguia = o.id === idSugerido(o.titulo, outros);
                    mudarObjetivo(i, seguia ? { titulo, id: idSugerido(titulo, outros) } : { titulo });
                  }}
                />
              </Campo>
              <Campo rotulo="Identificador" obrigatorio erro={erros[`objetivos.${i}.id`]} ajuda="Letras minúsculas, números e hífen. O agente guarda este identificador: evite mudar depois de publicado.">
                <Entrada value={o.id} autoComplete="off" onChange={(e) => mudarObjetivo(i, { id: e.target.value })} />
              </Campo>
              <Campo rotulo="Descrição" opcional erro={erros[`objetivos.${i}.descricao`]} contador={{ atual: o.descricao.length, max: 500 }}>
                <AreaTexto value={o.descricao} rows={2} onChange={(e) => mudarObjetivo(i, { descricao: e.target.value })} />
              </Campo>
              <EditorPerguntas perguntas={o.perguntas ?? []} base={`objetivos.${i}.perguntas`} erros={erros} aoMudar={(perguntas) => mudarObjetivo(i, { perguntas })} />
              <EditorExigencias
                exige={o.exige ?? []}
                perguntas={o.perguntas ?? []}
                habilidades={Object.keys(def.habilidades).map((chave) => ({ chave, nome: nomesHabilidades[chave] ?? chave }))}
                onde={`objetivos.${i}.exige`}
                erros={erros}
                aoMudar={(exige) => {
                  const { exige: _e, ...resto } = o;
                  mudar({ objetivos: objetivos.map((x, j) => (j === i ? (exige.length > 0 ? { ...resto, exige } : resto) : x)) });
                }}
              />
              <Campo rotulo="Exemplos" opcional erro={erros[`objetivos.${i}.exemplos`]} ajuda="Um por linha, até 10. Sem dados de clientes reais.">
                <AreaTexto value={paraLinhas(o.exemplos)} rows={3} onChange={(e) => mudarObjetivo(i, { exemplos: deLinhas(e.target.value) })} />
              </Campo>
            </Cartao>
          ))}
        </div>
      </Cartao>

      {/* PR T2: título e descrição deste cartão foram aprovados pelo João em 21/12. */}
      {(def.cardsBase ?? []).length > 0 && (
        <Cartao
          titulo="Cards da base"
          descricao="Cada card pode ser obrigatório sempre ou só numa condição: uma resposta do passo 2 ou um dos objetivos escolhido. Para publicar, pelo menos um card tem de ser obrigatório, sempre ou com condição."
        >
          <EditorCondicaoDosCards cards={def.cardsBase ?? []} objetivos={objetivos} erros={erros} aoMudar={(cardsBase) => mudar({ cardsBase })} />
        </Cartao>
      )}
    </div>
  );
}

const ROTULO_TIPO: Record<TipoPergunta, string> = { texto: 'Texto curto', sim_nao: 'Sim ou não', escolha: 'Escolha de uma opção', multipla: 'Várias opções', link: 'Link' };

/**
 * Id de uma opção nova (PR T1): as respostas dos agentes guardam o id, então uma opção nova nunca reaproveita o id de outra, nem o de uma
 * opção que acabou de ser removida (as respostas antigas a ela não podem passar a apontar para a nova).
 */
function idNovoDeOpcao(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return `op-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}
const opcoesVazias = (): OpcaoPergunta[] => [{ id: idNovoDeOpcao(), texto: '' }, { id: idNovoDeOpcao(), texto: '' }];
const OPCOES_TIPO = (Object.keys(ROTULO_TIPO) as TipoPergunta[]).map((valor) => ({ valor, rotulo: ROTULO_TIPO[valor] }));

/**
 * Troca o tipo guardando só o que o tipo novo usa (limite só no texto, opções na escolha e nas várias opções, "Outro" só nas várias opções,
 * orientações só no sim ou não; o link não tem nada além do texto).
 */
function comTipo(p: PerguntaObjetivo, tipo: TipoPergunta): PerguntaObjetivo {
  const { limite: _l, opcoes: _o, maximo: _m, permiteOutro: _po, instrucaoSim: _s, instrucaoNao: _n, ...base } = p;
  if (tipo === 'escolha') return { ...base, tipo, opcoes: p.opcoes ?? opcoesVazias() };
  if (tipo === 'multipla') return { ...base, tipo, opcoes: p.opcoes ?? opcoesVazias(), ...(p.maximo !== undefined ? { maximo: p.maximo } : {}) };
  if (tipo === 'link') return { ...base, tipo };
  if (tipo === 'sim_nao') return { ...base, tipo, ...(p.instrucaoSim !== undefined ? { instrucaoSim: p.instrucaoSim } : {}), ...(p.instrucaoNao !== undefined ? { instrucaoNao: p.instrucaoNao } : {}) };
  return { ...base, tipo, ...(p.limite !== undefined ? { limite: p.limite } : {}) };
}

/**
 * Perguntas de um objetivo (Frente P): a Upp define o texto, o tipo, o limite do texto curto e as opções da escolha. No sim ou não, as
 * orientações dizem o que o agente passa a fazer em cada resposta; o cliente não as vê. Esteira por agente (21/12): a pergunta pode ser
 * obrigatória (sem resposta, o agente não publica) e a opcional pode ter o texto do risco, mostrado no aviso "Estou ciente". O identificador é o que o agente guarda com a
 * resposta: mudar depois de haver agentes respondendo faz as respostas daquela pergunta se perderem.
 */
function EditorPerguntas({ perguntas, base, erros, aoMudar }: { perguntas: PerguntaObjetivo[]; base: string; erros: Erros; aoMudar: (p: PerguntaObjetivo[]) => void }) {
  const mudarPergunta = (j: number, p: PerguntaObjetivo) => aoMudar(perguntas.map((x, k) => (k === j ? p : x)));
  return (
    <fieldset className="u-stack" style={{ border: 0, padding: 0, margin: '0 0 var(--up-space-4)', minWidth: 0 }}>
      <legend className="u-label" style={{ padding: 0 }}>
        Perguntas <span className="u-label__opt">(opcional)</span>
      </legend>
      <p className="u-help">
        Cada pergunta vira um campo para o cliente responder, até {LIMITES_PERGUNTA.porObjetivo}. A obrigatória impede publicar sem resposta; a opcional pode ter o texto do risco, mostrado no aviso &quot;Estou ciente&quot;.
      </p>
      {erros[base] && <p className="u-error" role="alert">{erros[base]}</p>}
      {perguntas.map((p, j) => {
        const onde = `${base}.${j}`;
        const outros = perguntas.filter((_, k) => k !== j).map((x) => x.id);
        return (
          <Cartao
            key={j}
            nivel={4}
            titulo={p.texto || `Pergunta ${j + 1}`}
            acoes={<Botao variante="ghost" soIcone icone="lixeira" aria-label={`Remover pergunta ${j + 1}`} onClick={() => aoMudar(perguntas.filter((_, k) => k !== j))} />}
          >
            <Campo rotulo="Pergunta" obrigatorio erro={erros[`${onde}.texto`]} ajuda="Em linguagem simples, como o cliente vai ler." contador={{ atual: p.texto.length, max: LIMITES_PERGUNTA.texto }}>
              <Entrada
                value={p.texto}
                autoComplete="off"
                onChange={(e) => {
                  const texto = e.target.value;
                  // Enquanto o identificador segue o sugerido, acompanha o texto; depois de editado a mao, fica.
                  const seguia = p.id === idSugerido(p.texto, outros) || p.id === '';
                  mudarPergunta(j, seguia ? { ...p, texto, id: idSugerido(texto, outros) } : { ...p, texto });
                }}
              />
            </Campo>
            <Campo rotulo="Tipo de resposta" obrigatorio erro={erros[`${onde}.tipo`]}>
              <Select valor={p.tipo} opcoes={OPCOES_TIPO} aoMudar={(v) => v && mudarPergunta(j, comTipo(p, v))} />
            </Campo>
            {p.tipo === 'texto' && (
              <Campo rotulo="Limite de caracteres da resposta" opcional erro={erros[`${onde}.limite`]} ajuda={`Sem valor, o limite é ${LIMITES_PERGUNTA.respostaPadrao}. Máximo ${LIMITES_PERGUNTA.respostaMaximo}.`}>
                <Entrada
                  type="number"
                  min={1}
                  max={LIMITES_PERGUNTA.respostaMaximo}
                  value={p.limite ?? ''}
                  onChange={(e) => {
                    const { limite: _l, ...resto } = p;
                    mudarPergunta(j, e.target.value === '' ? resto : { ...resto, limite: Number(e.target.value) });
                  }}
                />
              </Campo>
            )}
            {(p.tipo === 'escolha' || p.tipo === 'multipla') && (
              <EditorOpcoes opcoes={p.opcoes ?? []} onde={onde} erro={erros[`${onde}.opcoes`]} aoMudar={(opcoes) => mudarPergunta(j, { ...p, opcoes })} />
            )}
            {p.tipo === 'multipla' && (
              <div className="u-field">
                <CaixaSelecao
                  rotulo='Permite "Outro"'
                  // PR T1: texto aprovado pelo João em 21/12.
                  descricao="O cliente vê a opção Outro por último e, ao marcar, escreve até 60 caracteres. Conta para o máximo."
                  checked={p.permiteOutro === true}
                  onChange={(e) => {
                    const { permiteOutro: _po, ...resto } = p;
                    mudarPergunta(j, e.target.checked ? { ...resto, permiteOutro: true } : resto);
                  }}
                />
                {erros[`${onde}.permiteOutro`] && <p className="u-error" role="alert">{erros[`${onde}.permiteOutro`]}</p>}
              </div>
            )}
            {p.tipo === 'multipla' && (
              <Campo rotulo="Quantas opções o cliente pode marcar" opcional erro={erros[`${onde}.maximo`]} ajuda={p.permiteOutro ? 'Sem valor, pode marcar todas. O "Outro" conta.' : 'Sem valor, pode marcar todas.'}>
                <Entrada
                  type="number"
                  min={1}
                  max={Math.max(1, (p.opcoes ?? []).length + (p.permiteOutro ? 1 : 0))}
                  value={p.maximo ?? ''}
                  onChange={(e) => {
                    const { maximo: _m, ...resto } = p;
                    mudarPergunta(j, e.target.value === '' ? resto : { ...resto, maximo: Number(e.target.value) });
                  }}
                />
              </Campo>
            )}
            {p.tipo === 'sim_nao' && (
              <>
                <Campo rotulo="Se a resposta for Sim, o agente" opcional erro={erros[`${onde}.instrucaoSim`]} ajuda="Escrito para o agente, não aparece para o cliente. Sem texto, só a resposta vai ao prompt." contador={{ atual: (p.instrucaoSim ?? '').length, max: LIMITES_PERGUNTA.instrucao }}>
                  <AreaTexto value={p.instrucaoSim ?? ''} rows={2} onChange={(e) => mudarPergunta(j, { ...p, instrucaoSim: e.target.value })} />
                </Campo>
                <Campo rotulo="Se a resposta for Não, o agente" opcional erro={erros[`${onde}.instrucaoNao`]} contador={{ atual: (p.instrucaoNao ?? '').length, max: LIMITES_PERGUNTA.instrucao }}>
                  <AreaTexto value={p.instrucaoNao ?? ''} rows={2} onChange={(e) => mudarPergunta(j, { ...p, instrucaoNao: e.target.value })} />
                </Campo>
              </>
            )}
            <div className="u-field">
              <CaixaSelecao
                rotulo="Obrigatória"
                descricao="Sem resposta, o cliente não passa desta etapa na criação e o agente não publica."
                checked={p.obrigatoria === true}
                onChange={(e) => {
                  const { obrigatoria: _o, ...resto } = p;
                  mudarPergunta(j, e.target.checked ? { ...resto, obrigatoria: true } : resto);
                }}
              />
            </div>
            {p.obrigatoria !== true && (
              <EditorCondicao
                rotulo="Obrigatória se"
                nome={`Pergunta ${j + 1}`}
                ajuda="Vira obrigatória só quando outra pergunta deste objetivo tem a resposta escolhida. Com a condição falsa, volta a ser opcional."
                valor={p.obrigatoriaSe}
                perguntas={perguntas.filter((_, k) => k !== j)}
                objetivos={[]}
                permiteObjetivo={false}
                aoMudar={(v) => {
                  const { obrigatoriaSe: _o, ...resto } = p;
                  mudarPergunta(j, v ? { ...resto, obrigatoriaSe: v } : resto);
                }}
                {...(erros[`${onde}.obrigatoriaSe`] ? { erro: erros[`${onde}.obrigatoriaSe`] } : {})}
              />
            )}
            {p.obrigatoria !== true && (
              <Campo rotulo="Risco de deixar sem resposta" opcional erro={erros[`${onde}.aviso`]} ajuda='Aparece para o cliente no aviso "Estou ciente" quando ele segue sem responder. Não vai ao prompt.' contador={{ atual: (p.aviso ?? '').length, max: LIMITES_PERGUNTA.texto }}>
                <AreaTexto value={p.aviso ?? ''} rows={2} onChange={(e) => mudarPergunta(j, { ...p, aviso: e.target.value })} />
              </Campo>
            )}
            <Campo rotulo="Identificador" obrigatorio erro={erros[`${onde}.id`]} ajuda="Letras minúsculas, números e hífen. O agente guarda a resposta com este identificador: mudar depois de publicado faz as respostas se perderem.">
              <Entrada value={p.id} autoComplete="off" onChange={(e) => mudarPergunta(j, { ...p, id: e.target.value })} />
            </Campo>
          </Cartao>
        );
      })}
      {perguntas.length < LIMITES_PERGUNTA.porObjetivo && (
        <div>
          <Botao variante="outline-primary" tamanho="sm" icone="mais" onClick={() => aoMudar([...perguntas, { id: idSugerido('', perguntas.map((x) => x.id)).replace(/^objetivo/, 'pergunta'), texto: '', tipo: 'texto' }])}>
            Adicionar pergunta
          </Botao>
        </div>
      )}
    </fieldset>
  );
}

/**
 * As opções de uma pergunta de escolha (PR T1): uma por linha, cada uma com o seu id. Trocar o texto mantém o id (as respostas dos agentes
 * continuam marcadas com o texto novo); remover tira a opção das respostas; a opção nova ganha um id que nunca foi usado.
 */
function EditorOpcoes({ opcoes, onde, erro, aoMudar }: { opcoes: OpcaoPergunta[]; onde: string; erro?: string; aoMudar: (o: OpcaoPergunta[]) => void }) {
  return (
    <fieldset className="u-field" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} aria-describedby={`${onde}-opcoes-ajuda`}>
      <legend className="u-label" style={{ padding: 0 }}>
        Opções
        <span className="u-label__req" aria-hidden="true">
          *
        </span>
      </legend>
      <p id={`${onde}-opcoes-ajuda`} className="u-help">
        De 2 a {LIMITES_PERGUNTA.opcoes}. Trocar o texto de uma opção mantém as respostas dos agentes que a marcaram.
      </p>
      <div className="u-stack">
        {opcoes.map((o, k) => (
          <div key={o.id} style={{ display: 'flex', gap: 'var(--up-space-2)', alignItems: 'center' }}>
            <Entrada
              aria-label={`Opção ${k + 1}`}
              value={o.texto}
              maxLength={LIMITES_PERGUNTA.opcao}
              autoComplete="off"
              aria-invalid={erro ? true : undefined}
              onChange={(e) => aoMudar(opcoes.map((x, m) => (m === k ? { ...x, texto: e.target.value } : x)))}
            />
            <Botao variante="ghost" soIcone icone="lixeira" aria-label={`Remover opção ${k + 1}`} onClick={() => aoMudar(opcoes.filter((_, m) => m !== k))} />
          </div>
        ))}
      </div>
      {opcoes.length < LIMITES_PERGUNTA.opcoes && (
        <div>
          <Botao variante="ghost" tamanho="sm" icone="mais" onClick={() => aoMudar([...opcoes, { id: idNovoDeOpcao(), texto: '' }])}>
            Adicionar opção
          </Botao>
        </div>
      )}
      {erro && (
        <p className="u-error" role="alert">
          {erro}
        </p>
      )}
    </fieldset>
  );
}
