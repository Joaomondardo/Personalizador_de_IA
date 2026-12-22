'use client';

import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Alerta, Alternador, AreaTexto, BloqueadoPelaUpp, Botao, Campo, CartaoRadio, Entrada, GrupoRadio, Selo, Select, useCampo } from '@/componentes';
import type { ProvedorDisponivel } from '../../../../_api/agentes';
import { DESCRICAO_FAIXA, FAIXAS, ROTULO_FAIXA, SIMBOLO_FAIXA, configDaFaixa, ehMaisBarata, faixaDe, faixaRecomendada, type FaixaId, type TabelaFaixas } from '../../../../_api/faixas';
import { CampoTexto, Grupo, ValorLeitura, useApresentacao } from './Campos';
import { DESCRICAO_ESFORCO, DESCRICAO_MEMORIA, MODOS_MEMORIA, ROTULO_CAMPO, ROTULO_CUSTO, ROTULO_ESFORCO, ROTULO_MEMORIA, TEMPERATURA_PADRAO_CONTROLE, descreverValor, faixaTemperatura } from './vocabulario';
import { useEditor } from './contexto';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { ehContaUpp } from '../../../../_tipos/acesso';

/** Linha somente leitura ou bloqueada de um valor ja formatado. Devolve null se editavel/oculto. */
function Fixo({ campo, texto, rotulo }: { campo: string; texto: string; rotulo?: string }) {
  const modo = useApresentacao(campo);
  const r = rotulo ?? ROTULO_CAMPO[campo];
  if (modo === 'bloqueado') return <BloqueadoPelaUpp rotulo={r} valor={texto} />;
  if (modo === 'leitura') return <ValorLeitura rotulo={r} valor={texto} />;
  return null;
}

function Deslizante({ valor, definido, aoMudar, entradaRef }: { valor: number; definido: boolean; aoMudar: (v: number) => void; entradaRef: RefObject<HTMLInputElement | null> }) {
  const campo = useCampo();
  const faixa = faixaTemperatura(valor);
  const texto = valor.toLocaleString('pt-BR');
  return (
    <div className="u-deslizante">
      <input
        ref={entradaRef}
        type="range"
        className={definido ? 'u-range' : 'u-range u-range--padrao'}
        id={campo?.id}
        min={0}
        max={1}
        step={0.1}
        value={valor}
        aria-describedby={campo?.descricaoIds}
        aria-valuetext={definido ? `${texto}, ${faixa.curto}` : 'Padrão do modelo (ainda não escolhido)'}
        onChange={(e) => aoMudar(Math.round(Number(e.target.value) * 10) / 10)}
      />
      <div className="u-deslizante__extremos" aria-hidden="true">
        <span>Restrito</span>
        <span className="u-deslizante__valor">{definido ? texto : 'Padrão do modelo'}</span>
        <span>Criativo</span>
      </div>
    </div>
  );
}

function Temperatura() {
  const { config, alterar, errosCampo, pendenciaDoCampo } = useEditor();
  const modo = useApresentacao('ia.temperatura');
  if (modo === 'oculto') return null;
  const entrada = useRef<HTMLInputElement>(null);
  const t = typeof config.ia?.temperatura === 'number' ? config.ia.temperatura : null;
  if (modo !== 'edicao') return <Fixo campo="ia.temperatura" texto={descreverValor('ia.temperatura', t)} />;
  const frase = t === null ? 'O agente usa o padrão do modelo. Mexa no controle para escolher o seu nível.' : faixaTemperatura(t).frase;
  return (
    <Campo
      rotulo={ROTULO_CAMPO['ia.temperatura']}
      erro={errosCampo['ia.temperatura'] ?? pendenciaDoCampo('ia.temperatura')}
      ajuda={
        <>
          <span>{frase}</span>
          {t !== null && (
            <>
              {' '}
              <Botao variante="ghost" tamanho="sm" onClick={() => {
                  alterar('ia.temperatura', null, { imediato: true });
                  setTimeout(() => entrada.current?.focus(), 0);
                }}>
                Voltar ao padrão do modelo
              </Botao>
            </>
          )}
        </>
      }
    >
      <Deslizante valor={t ?? TEMPERATURA_PADRAO_CONTROLE} definido={t !== null} aoMudar={(v) => alterar('ia.temperatura', v)} entradaRef={entrada} />
    </Campo>
  );
}

const SEPARADOR = '|';

/**
 * Escolha simples do modelo (retorno do Luciano de 19/12), para a conta cliente: cartoes com nome, uma linha "bom para", faixa de custo e o
 * selo "Recomendado" no padrao do perfil; depois o nivel de raciocinio, com uma linha cada. So aparecem os modelos que a Upp marcou para
 * oferecer, mais o que o agente ja usa e o recomendado do perfil (para nunca sumir a escolha atual). Textos aprovados pelo João em 21/12.
 */
function EscolhaDoModelo() {
  const { agente, config, alterar, alterarVarios, provedores, nivel, podeEditar, errosCampo, pendenciaDoCampo } = useEditor();
  const verModelo = nivel('ia.modelo') !== 'oculto';
  const verEsforco = nivel('ia.esforco') !== 'oculto';
  if (!verModelo) return null;
  const lista = provedores.dados ?? [];
  const provId = config.ia?.provedorId ?? '';
  const modeloId = config.ia?.modelo ?? '';
  const rec = agente.iaRecomendada ?? null;
  const editaModelo = podeEditar && nivel('ia.modelo') === 'edicao' && nivel('ia.provedorId') === 'edicao';
  const editaEsforco = podeEditar && nivel('ia.esforco') === 'edicao';

  const cartoes = lista
    .flatMap((p) =>
      p.modelos
        .filter((m) => m.oferecer === true || (p.id === provId && m.id === modeloId) || (rec && p.id === rec.provedorId && m.id === rec.modelo))
        .map((m) => ({ p, m, recomendado: Boolean(rec && p.id === rec.provedorId && m.id === rec.modelo), atual: p.id === provId && m.id === modeloId })),
    )
    .sort((a, b) => Number(b.recomendado) - Number(a.recomendado));
  const atual = lista.find((p) => p.id === provId)?.modelos.find((m) => m.id === modeloId);

  function escolher(valor: string) {
    const [pid, mid] = valor.split(SEPARADOR);
    const alvo = cartoes.find((c) => c.p.id === pid && c.m.id === mid);
    if (!alvo) return;
    const campos: Record<string, unknown> = { 'ia.provedorId': alvo.p.id, 'ia.modelo': alvo.m.id };
    if (editaEsforco) {
      const esf = alvo.m.esforcos;
      const doPerfil = alvo.recomendado && rec?.esforco && (esf as string[]).includes(rec.esforco) ? rec.esforco : null;
      campos['ia.esforco'] = esf.length === 0 ? null : doPerfil ?? ((esf as string[]).includes(config.ia?.esforco as string) ? config.ia?.esforco : (esf[1] ?? esf[0]));
    }
    alterarVarios(campos, { imediato: true });
  }

  const semModelos = provedores.erro ? 'Não foi possível carregar os modelos de IA.' : 'A Upp ainda não liberou nenhum modelo de IA para o seu agente. Fale com a Upp.';
  return (
    <Grupo titulo="Modelo de IA" descricao="Quem gera as respostas do agente. Escolha um e, depois, o quanto ele deve pensar antes de responder.">
      {cartoes.length === 0 ? (
        !provedores.carregando && <Alerta tom="info">{semModelos}</Alerta>
      ) : editaModelo ? (
        <Campo rotulo="Modelo" erro={errosCampo['ia.modelo'] ?? pendenciaDoCampo('ia.modelo') ?? errosCampo['ia.provedorId'] ?? pendenciaDoCampo('ia.provedorId')}>
          <GrupoRadio rotulo="Modelo de IA do agente" valor={provId && modeloId ? `${provId}${SEPARADOR}${modeloId}` : null} aoMudar={escolher}>
            {cartoes.map(({ p, m, recomendado, atual: emUso }) => {
              const semChave = p.tipo !== 'demonstracao' && !p.temChave && !emUso;
              return (
                <CartaoRadio
                  key={`${p.id}${SEPARADOR}${m.id}`}
                  valor={`${p.id}${SEPARADOR}${m.id}`}
                  desabilitado={semChave}
                  rotulo={
                    <>
                      {m.nome} {recomendado && <Selo status="ativo">Recomendado</Selo>}
                    </>
                  }
                  descricao={[m.bomPara?.trim() || null, m.custo ? ROTULO_CUSTO[m.custo] : null, semChave ? 'Sem chave cadastrada. Fale com a Upp.' : null].filter(Boolean).join(' · ') || undefined}
                />
              );
            })}
          </GrupoRadio>
        </Campo>
      ) : (
        <Fixo campo="ia.modelo" texto={atual?.nome ?? (modeloId || 'Não informado')} />
      )}
      {verEsforco && atual && atual.esforcos.length > 0 &&
        (editaEsforco ? (
          <Campo rotulo={ROTULO_CAMPO['ia.esforco']} erro={errosCampo['ia.esforco'] ?? pendenciaDoCampo('ia.esforco')}>
            <GrupoRadio rotulo="Nível de raciocínio" valor={config.ia?.esforco ?? null} aoMudar={(v) => alterar('ia.esforco', v, { imediato: true })}>
              {atual.esforcos.map((e) => (
                <CartaoRadio key={e} valor={e} rotulo={ROTULO_ESFORCO[e]} descricao={DESCRICAO_ESFORCO[e]} />
              ))}
            </GrupoRadio>
          </Campo>
        ) : (
          <Fixo campo="ia.esforco" texto={config.ia?.esforco ? ROTULO_ESFORCO[config.ia.esforco] : 'Não informado'} />
        ))}
    </Grupo>
  );
}

/**
 * Escolha do Modelo de IA em 3 faixas (Frente F, G5 do Ruda), para a conta cliente: Econômica, Equilibrada e Avançada. O cliente não vê o nome do
 * modelo nem o nível de raciocínio: cada faixa aponta, na tabela do provedor (feita pela Upp), para um modelo e um raciocínio. A faixa do agente sai
 * do modelo + raciocínio que ele já usa; se não bater com nenhuma (ex.: um modelo que saiu da escolha), a tela diz que a configuração é da Upp e
 * deixa escolher uma faixa. A recomendada vem do perfil. Escolher uma faixa mais barata que a recomendada pede o "Estou ciente" (texto aprovado pelo João em 21/12).
 * Todos os textos novos desta função foram aprovados pelo João em 21/12.
 */
function EscolhaPorFaixa({ provedor, tabela }: { provedor: ProvedorDisponivel; tabela: TabelaFaixas }) {
  const { agente, config, alterarVarios, nivel, podeEditar, errosCampo, pendenciaDoCampo } = useEditor();
  const [escolhida, setEscolhida] = useState<FaixaId | null>(null);
  const [pendente, setPendente] = useState<FaixaId | null>(null);
  const rec = agente.iaRecomendada ?? null;
  const recomendada = faixaRecomendada(tabela, rec && rec.provedorId === provedor.id ? rec : null);
  const noProvedor = config.ia?.provedorId === provedor.id;
  const derivada = noProvedor ? faixaDe(tabela, config.ia?.modelo, config.ia?.esforco) : null;
  const atual = escolhida ?? derivada;
  const definidaPelaUpp = !atual && noProvedor && Boolean(config.ia?.modelo);
  const edita = podeEditar && nivel('ia.modelo') === 'edicao' && nivel('ia.provedorId') === 'edicao';

  function aplicar(faixa: FaixaId) {
    const alvo = configDaFaixa(tabela, faixa);
    if (!alvo) return;
    setEscolhida(faixa);
    setPendente(null);
    // `ia.faixa` leva a escolha à API, que grava modelo e raciocínio da tabela (mesmo se o perfil esconde o raciocínio do cliente).
    alterarVarios({ 'ia.provedorId': provedor.id, 'ia.modelo': alvo.modelo, 'ia.esforco': alvo.esforco, 'ia.faixa': faixa }, { imediato: true });
  }
  function escolher(valor: string) {
    const faixa = FAIXAS.find((f) => f === valor);
    if (!faixa || faixa === atual) {
      setPendente(null);
      return;
    }
    // Mais barata que a recomendada: o botão já fica marcado na faixa clicada (QA de 21/12, achado 7: o aviso falava de uma faixa e o
    // botão mostrava outra), mas a gravação só acontece depois do "Estou ciente". Sem a confirmação, nada muda no agente.
    if (ehMaisBarata(faixa, recomendada)) setPendente(faixa);
    else aplicar(faixa);
  }

  return (
    <Grupo titulo="Modelo de IA" descricao="Quem gera as respostas do agente. Escolha a faixa que combina com o seu atendimento: a Upp cuida do resto.">
      {edita ? (
        <Campo rotulo="Faixa" erro={errosCampo['ia.faixa'] ?? errosCampo['ia.modelo'] ?? pendenciaDoCampo('ia.modelo') ?? errosCampo['ia.provedorId'] ?? pendenciaDoCampo('ia.provedorId')}>
          <GrupoRadio rotulo="Faixa do Modelo de IA do agente" valor={pendente ?? atual} aoMudar={escolher}>
            {FAIXAS.map((f) => (
              <CartaoRadio
                key={f}
                valor={f}
                rotulo={
                  <>
                    {ROTULO_FAIXA[f]} <span aria-hidden="true">{SIMBOLO_FAIXA[f]}</span> {f === recomendada && <Selo status="ativo">Recomendado</Selo>}
                  </>
                }
                descricao={DESCRICAO_FAIXA[f]}
              />
            ))}
          </GrupoRadio>
        </Campo>
      ) : (
        <Fixo campo="ia.modelo" rotulo="Faixa" texto={atual ? ROTULO_FAIXA[atual] : definidaPelaUpp ? 'Configuração definida pela Upp' : 'Não informado'} />
      )}
      {edita && definidaPelaUpp && pendente === null && (
        <Alerta tom="info">Configuração definida pela Upp. Escolha uma faixa se quiser trocar.</Alerta>
      )}
      {edita && pendente !== null && (
        <Alerta
          tom="warning"
          rotulo="Aviso"
          acao={
            <>
              <Botao variante="outline-primary" tamanho="sm" onClick={() => aplicar(pendente)}>
                Estou ciente
              </Botao>
              <span> Ou </span>
              <Botao variante="ghost" tamanho="sm" onClick={() => aplicar(recomendada)}>
                usar a faixa recomendada ({ROTULO_FAIXA[recomendada]})
              </Botao>
            </>
          }
        >
          <p>Antes de continuar, veja o que pode acontecer com o atendimento:</p>
          {/* Texto aprovado pelo João em 21/12: a faixa clicada já aparece marcada; esta linha diz que ela ainda não vale. */}
          <p>A faixa {ROTULO_FAIXA[pendente]} só passa a valer depois do &quot;Estou ciente&quot;.</p>
          <ul className="u-agente-resumo__lista">
            <li>
              <strong>Modelo de IA:</strong> a faixa {ROTULO_FAIXA[pendente]} custa menos do que a recomendada para este agente ({ROTULO_FAIXA[recomendada]}). As respostas podem
              ficar menos precisas, e o agente pode errar mais nas conversas difíceis.
            </li>
          </ul>
        </Alerta>
      )}
    </Grupo>
  );
}

/** Conta cliente: 3 faixas quando o provedor do agente (ou, sem provedor ainda, o primeiro liberado) tem tabela de faixas; senão, os cartões por modelo. */
function BlocoModeloIACliente() {
  const { config, provedores } = useEditor();
  const lista = provedores.dados ?? [];
  const doAgente = lista.find((p) => p.id === (config.ia?.provedorId ?? ''));
  const candidato = doAgente ?? lista.find((p) => p.faixas && (p.tipo === 'demonstracao' || p.temChave));
  if (candidato?.faixas) return <EscolhaPorFaixa provedor={candidato} tabela={candidato.faixas} />;
  return <EscolhaDoModelo />;
}

/** Bloco "Modelo de IA" da etapa "IA e formatacao": cartoes para a conta cliente; provedor, modelo e temperatura em listas para a Upp. */
export function BlocoModeloIA() {
  const { sessao } = useSessao();
  return ehContaUpp(sessao) ? <BlocoModeloIAUpp /> : <BlocoModeloIACliente />;
}

function BlocoModeloIAUpp() {
  const { config, alterar, alterarVarios, provedores, nivel, podeEditar, errosCampo, pendenciaDoCampo } = useEditor();
  const { sessao } = useSessao();
  const verProv = nivel('ia.provedorId') !== 'oculto';
  const verMod = nivel('ia.modelo') !== 'oculto';
  const verEsf = nivel('ia.esforco') !== 'oculto';
  const verTemp = nivel('ia.temperatura') !== 'oculto';
  if (!verProv && !verMod && !verEsf && !verTemp) return null;
  const lista = provedores.dados ?? [];
  const provId = config.ia?.provedorId ?? '';
  const prov: ProvedorDisponivel | undefined = lista.find((p) => p.id === provId);
  const modeloId = config.ia?.modelo ?? '';
  const modelo = prov?.modelos.find((m) => m.id === modeloId);
  const editaProv = podeEditar && nivel('ia.provedorId') === 'edicao';
  const editaMod = podeEditar && nivel('ia.modelo') === 'edicao';
  const editaEsf = podeEditar && nivel('ia.esforco') === 'edicao';

  function trocarProvedor(id: string) {
    const novo = lista.find((p) => p.id === id);
    if (!novo) return;
    const m = novo.modelos.find((x) => x.id === modeloId) ?? novo.modelos[0];
    const campos: Record<string, unknown> = { 'ia.provedorId': novo.id };
    if (editaMod) campos['ia.modelo'] = m?.id ?? '';
    if (editaEsf && m) campos['ia.esforco'] = m.esforcos.includes(config.ia?.esforco as 'low') ? config.ia?.esforco : (m.esforcos[1] ?? m.esforcos[0] ?? null);
    // Modelo de formatacao: so existe no provedor do agente. Limpa o que nao existe no novo e pre-preenche com o recomendado.
    if (nivel('formatacao.modelo') === 'edicao') {
      const atual = config.formatacao?.modelo ?? '';
      // A troca e acao da pessoa: ajusta o modelo de formatacao ao novo provedor (so com lista de modelos em maos).
      if (novo.modelos.length > 0 && (!atual || !novo.modelos.some((x) => x.id === atual))) campos['formatacao.modelo'] = novo.modelos.find((x) => x.formatacao)?.id ?? null;
    }
    alterarVarios(campos, { imediato: true });
  }
  function trocarModelo(id: string) {
    const m = prov?.modelos.find((x) => x.id === id);
    const campos: Record<string, unknown> = { 'ia.modelo': id };
    if (editaEsf && m) campos['ia.esforco'] = m.esforcos.length === 0 ? null : m.esforcos.includes(config.ia?.esforco as 'low') ? config.ia?.esforco : (m.esforcos[1] ?? m.esforcos[0]);
    alterarVarios(campos, { imediato: true });
  }

  const linkPrecos = prov?.urlPrecos && /^https:\/\//i.test(prov.urlPrecos) ? prov.urlPrecos : null;
  const aceitaEsforco = modelo ? modelo.esforcos.length > 0 : Boolean(config.ia?.esforco);
  const erroApoio = provedores.erro ? 'Não foi possível carregar os provedores.' : null;
  // Lista vazia: para a conta cliente, quem libera os provedores e a Upp (catalogo global). Texto aprovado pelo João em 21/12.
  const semProvedores = ehContaUpp(sessao) ? undefined : 'A Upp ainda não liberou nenhum provedor de IA para a sua empresa. Fale com a Upp.';
  return (
    <Grupo titulo="Modelo de IA" descricao="Quem gera as respostas do agente.">
      <div className="u-agente-modelo-linha">
      {verProv &&
        (editaProv ? (
          <Campo rotulo={ROTULO_CAMPO['ia.provedorId']} erro={errosCampo['ia.provedorId'] ?? pendenciaDoCampo('ia.provedorId')}>
            <Select
              valor={provId}
              placeholder="Escolha o provedor"
              carregando={provedores.carregando}
              erroCarregar={erroApoio}
              aoTentarDeNovo={provedores.recarregar}
              textoVazio={semProvedores}
              opcoes={lista.map((p) => ({ valor: p.id, rotulo: p.nome, descricao: p.tipo !== 'demonstracao' && !p.temChave && p.id !== provId ? (ehContaUpp(sessao) ? 'Sem chave cadastrada. Um administrador da Upp cadastra em Provedores.' : 'Sem chave cadastrada. Fale com a Upp.') : p.tipo === 'demonstracao' ? 'Respostas simuladas, sem custo' : undefined, desabilitada: p.tipo !== 'demonstracao' && !p.temChave && p.id !== provId }))}
              aoMudar={(v) => v && trocarProvedor(v)}
            />
          </Campo>
        ) : (
          <Fixo campo="ia.provedorId" texto={prov?.nome ?? (provId ? 'Provedor selecionado' : 'Não informado')} />
        ))}
      {verMod &&
        (editaMod ? (
          <Campo rotulo={ROTULO_CAMPO['ia.modelo']} erro={errosCampo['ia.modelo'] ?? pendenciaDoCampo('ia.modelo')}>
            <Select
              valor={modeloId}
              placeholder="Escolha o modelo"
              carregando={provedores.carregando}
              erroCarregar={erroApoio}
              aoTentarDeNovo={provedores.recarregar}
              textoVazio={prov ? 'Este provedor não tem modelos disponíveis.' : 'Escolha o provedor primeiro.'}
              opcoes={(prov?.modelos ?? []).map((m) => ({ valor: m.id, rotulo: m.nome }))}
              aoMudar={(v) => v && trocarModelo(v)}
            />
          </Campo>
        ) : (
          <Fixo campo="ia.modelo" texto={modelo?.nome ?? (modeloId || 'Não informado')} />
        ))}
      </div>
      {linkPrecos && (
        <p className="u-help">
          <a className="u-link" href={linkPrecos} target="_blank" rel="noopener noreferrer">
            Comparar custos dos modelos<span className="u-sr-only"> (abre em uma nova aba)</span>
          </a>
        </p>
      )}
      {verEsf &&
        ((modelo ? modelo.esforcos.length > 0 : Boolean(config.ia?.esforco)) &&
          (editaEsf ? (
            <Campo rotulo={ROTULO_CAMPO['ia.esforco']} erro={errosCampo['ia.esforco'] ?? pendenciaDoCampo('ia.esforco')}>
              <Select
                valor={config.ia?.esforco ?? ''}
                placeholder="Escolha o nível"
                opcoes={(modelo?.esforcos ?? []).map((e) => ({ valor: e, rotulo: ROTULO_ESFORCO[e], descricao: DESCRICAO_ESFORCO[e] }))}
                aoMudar={(v) => alterar('ia.esforco', v || null, { imediato: true })}
              />
            </Campo>
          ) : (
            <Fixo campo="ia.esforco" texto={config.ia?.esforco ? ROTULO_ESFORCO[config.ia.esforco] : 'Não informado'} />
          )))}
      {verTemp && modelo && !aceitaEsforco && (config.ia?.esforco ?? null) === null && <Temperatura />}
    </Grupo>
  );
}

function Instrucoes() {
  const { config, alterar, limite, errosCampo } = useEditor();
  const modo = useApresentacao('ia.instrucoes');
  if (modo === 'oculto') return null;
  const v = config.ia?.instrucoes ?? { ativas: false, texto: '' };
  if (modo !== 'edicao') return <Fixo campo="ia.instrucoes" texto={descreverValor('ia.instrucoes', v)} />;
  const max = limite('ia.instrucoes');
  return (
    <div className="u-stack">
      <Alternador marcado={v.ativas} aoMudar={(a) => alterar('ia.instrucoes', { ...v, ativas: a }, { imediato: true })} rotulo="Usar instruções adicionais" descricao="Orientações extras para o agente. Elas não substituem as regras fixas da Upp." />
      {v.ativas && (
        <Campo rotulo="Texto das instruções" erro={errosCampo['ia.instrucoes']} contador={max ? { atual: v.texto.length, max } : undefined}>
          <AreaTexto rows={4} value={v.texto} onChange={(e) => alterar('ia.instrucoes', { ...v, texto: e.target.value })} />
        </Campo>
      )}
    </div>
  );
}

function Teto() {
  const { config, alterar, errosCampo } = useEditor();
  const modo = useApresentacao('ia.tetoTokens');
  if (modo === 'oculto') return null;
  const v = config.ia?.tetoTokens ?? { ativo: false, valor: 0 };
  if (modo !== 'edicao') return <Fixo campo="ia.tetoTokens" texto={descreverValor('ia.tetoTokens', v)} />;
  return (
    <div className="u-stack">
      <Alternador marcado={v.ativo} aoMudar={(a) => alterar('ia.tetoTokens', { ...v, ativo: a, valor: a && !v.valor ? 1000 : v.valor }, { imediato: true })} rotulo="Limitar o consumo de cada atendimento" descricao="Se o agente usar mais tokens do que o limite em um mesmo atendimento, a execução é interrompida. O limite soma entrada e saída." />
      {v.ativo && (
        <Campo rotulo="Limite por atendimento, em tokens" erro={errosCampo['ia.tetoTokens']}>
          <Entrada type="number" min={1} inputMode="numeric" value={String(v.valor)} onChange={(e) => alterar('ia.tetoTokens', { ...v, valor: e.target.value === '' ? 0 : Math.max(0, Math.trunc(Number(e.target.value))) })} />
        </Campo>
      )}
    </div>
  );
}

/** Memória da conversa (por sessão ou por contato). Somente leitura quando o perfil não libera a edição para o cliente. */
function Memoria() {
  const { config, alterar } = useEditor();
  const modo = useApresentacao('memoria.modo');
  if (modo === 'oculto') return null;
  const atual = config.memoria?.modo ?? 'sessao';
  const ajuda = 'Vale para os atendimentos reais. No chat de teste o agente lembra só da sessão de teste.';
  if (modo !== 'edicao') return <Fixo campo="memoria.modo" texto={ROTULO_MEMORIA[atual] ?? atual} />;
  return (
    <div className="u-stack">
      <GrupoRadio rotulo={ROTULO_CAMPO['memoria.modo']} valor={atual} aoMudar={(v) => alterar('memoria.modo', v, { imediato: true })}>
        {MODOS_MEMORIA.map((m) => (
          <CartaoRadio key={m} valor={m} rotulo={ROTULO_MEMORIA[m]} descricao={DESCRICAO_MEMORIA[m]} />
        ))}
      </GrupoRadio>
      <p className="u-help">{ajuda}</p>
    </div>
  );
}

function Bloco({ visivel, children, titulo, descricao }: { visivel: boolean; children: ReactNode; titulo: string; descricao?: string }) {
  if (!visivel) return null;
  return (
    <Grupo titulo={titulo} descricao={descricao}>
      {children}
    </Grupo>
  );
}

/** Itens restantes de IA (instrucoes adicionais, limite de consumo e mensagem de problema), no fim da etapa "IA e formatacao". */
export function BlocosAjustesIA() {
  const { nivel } = useEditor();
  const vis = (...c: string[]) => c.some((x) => nivel(x) !== 'oculto');
  return (
    <>
      <Bloco visivel={vis('ia.instrucoes', 'ia.tetoTokens', 'memoria.modo')} titulo="Funcionamento" descricao="Ajustes finos de como o agente trabalha.">
        <Instrucoes />
        <Teto />
        <Memoria />
      </Bloco>
      <Bloco visivel={vis('problemas.mensagem')} titulo="Quando há um problema" descricao="O que o cliente recebe se o agente não conseguir responder, por exemplo se demorar demais.">
        {/* Texto aprovado pelo João em 21/12. QA de 21/12, achado 9: em branco, a API grava de volta o texto padrão do modelo. */}
        <CampoTexto campo="problemas.mensagem" multilinha linhas={2} ajuda="Se você deixar em branco, volta a mensagem padrão deste modelo: sem mensagem, a pessoa ficaria sem resposta." />
      </Bloco>
    </>
  );
}
