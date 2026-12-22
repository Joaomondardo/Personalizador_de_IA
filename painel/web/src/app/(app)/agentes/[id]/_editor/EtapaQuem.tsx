'use client';

import { useRef } from 'react';
import { AreaTexto, BloqueadoPelaUpp, Botao, CaixaSelecao, Campo, CartaoRadio, Entrada, GrupoRadio, Icone, Radio } from '@/componentes';
import { tamanhoTexto } from '@/lib/formatar';
import type { ObjetivoCatalogo, PerguntaObjetivo, RespostasObjetivo } from '../../../../_api/agentes';
import { CampoTexto, ValorLeitura, useApresentacao } from './Campos';
import { useEditor } from './contexto';
import { dicaDoNome, exemploDoNome } from './esteira';
import {
  LIMITE_OUTRO,
  PREFIXO_OUTRO,
  erroDoLink,
  erroDoOutro,
  idDaOpcao,
  limiteDe,
  marcadasDe,
  maximoDe,
  perguntaRespondida,
  textoDaResposta,
  textoDoOutro,
  type Resposta,
} from './respostas';
import { nomeTemCaracteresRemovidos } from './vocabulario';

// Textos da parte 3, seção 2 (docs/rascunhos/textos-para-aprovacao-upp-parte-3.md), aprovados pelo João em 21/12.
const TITULO_SOBRE = 'Sobre este agente';
const NOTA_SOBRE = 'Este agente é um modelo da Upp. Você ajusta os detalhes nas próximas etapas.';
const TITULO_OBJETIVO = 'Objetivo do agente';
const TEXTO_OBJETIVO = 'Escolha o que este agente precisa conseguir nas conversas.';
const ROTULO_ESCOLHIDO = 'Objetivo escolhido';
const TITULO_PERGUNTAS = 'Perguntas sobre o objetivo';
// Esteira por agente (21/12): perguntas obrigatórias marcadas com *; as outras, sem resposta, seguem o padrão (e podem gerar o aviso).
const TEXTO_PERGUNTAS = 'Responda com os botões. As marcadas com * são obrigatórias; nas outras, sem resposta, o agente segue o padrão.';
const ERRO_OBRIGATORIA = 'Responda esta pergunta. Ela é obrigatória para este agente.';
const ROTULO_LIMPAR = 'Limpar resposta';
// PR T1, textos aprovados pelo João em 21/12: a opção "Outro" das perguntas de várias opções e o campo que abre ao marcá-la (esteira: "Outro (texto, até 60)").
const ROTULO_OUTRO = 'Outro';
const ROTULO_TEXTO_OUTRO = 'Qual?';
const TITULO_EXEMPLOS = 'Exemplos:';
// Aprovado pelo João em 22/12 (E4.1, o objetivo no passo 1; docs/especificacoes/textos-para-aprovar.md, seção 29).
const TEXTO_SEM_ESCOLHA = 'O objetivo é escolhido na próxima etapa.';
const ROTULO_TROCAR_OBJETIVO = 'Trocar o objetivo';
const ROTULO_ESCOLHER_OBJETIVO = 'Escolher o objetivo';
// O mesmo texto da pendência OBJETIVO_INDISPONIVEL (validacao-publicacao.ts, na API), já aprovado.
const TEXTO_OBJETIVO_RETIRADO = 'O objetivo escolhido não está mais disponível. Escolha outro objetivo.';

/**
 * Passo 1, "Quem é o agente" (DEV-364, seção 4.1; G4, João, 21/12): o agente do catálogo (só leitura) e o nome do agente
 * (`identidade.nome`, digitado na criação). O objetivo escolhido aparece só para leitura (`ObjetivoDoAgente`), mesmo quando a etapa dele não
 * aparece (`etapaObjetivoVisivel`); a escolha e as perguntas ficam na etapa seguinte (`EtapaObjetivo`).
 */
export function EtapaQuem() {
  const { agente, config } = useEditor();
  const perfil = agente.perfil;
  const assinar = config.identidade?.assinar === true;
  const nomeBruto = config.identidade?.nome ?? '';
  // Texto aprovado pelo João em 21/12 (G4, passo 1, esteira seção 2). Antes, na Identidade: "O nome que o agente usa ao se apresentar e que aparece na sua
  // lista de agentes. Com a assinatura ligada, ele também assina as mensagens."
  const ajudaNome = dicaDoNome(perfil);
  return (
    <div className="u-agente-etapa">
      <section className="u-agente-grupo u-agente-sobre" aria-labelledby="titulo-sobre-agente">
        <h3 id="titulo-sobre-agente" className="u-agente-grupo__titulo">
          {TITULO_SOBRE}
        </h3>
        <p className="u-agente-sobre__nome">{perfil.nome}</p>
        {perfil.descricao && <p className="u-agente-grupo__desc">{perfil.descricao}</p>}
        <p className="u-help">{NOTA_SOBRE}</p>
        <ObjetivoDoAgente />
      </section>
      <CampoTexto
        campo="identidade.nome"
        obrigatorio
        placeholder={exemploDoNome(perfil)} // Texto aprovado pelo João em 21/12: um nome de exemplo por modelo
        ajuda={assinar && nomeTemCaracteresRemovidos(nomeBruto) ? `${ajudaNome} Os caracteres * _ ~ \`, as quebras de linha e os caracteres invisíveis não aparecem na assinatura.` : ajudaNome}
      />
    </div>
  );
}

/**
 * O objetivo do agente no passo 1, só para leitura (E4.1). Quem pode editar e tem o que escolher ganha o atalho para o passo 2, que segue a
 * trava da criação como o menu de etapas: travado, continua no foco do teclado e diz o motivo, mas não abre.
 */
function ObjetivoDoAgente() {
  const { agente, config, irParaEtapa, etapaLiberada } = useEditor();
  const modo = useApresentacao('objetivo.id');
  const objetivos = agente.perfil.objetivos ?? [];
  if (modo === 'oculto' || objetivos.length === 0) return null;
  const idAtual = config.objetivo?.id ?? null;
  const escolhido = objetivos.find((o) => o.id === idAtual);
  if (modo === 'bloqueado') return <BloqueadoPelaUpp rotulo={TITULO_OBJETIVO} valor={escolhido?.titulo ?? 'Não informado'} ajuda={escolhido?.descricao} />;
  if (modo === 'leitura') return <ValorLeitura rotulo={TITULO_OBJETIVO} valor={escolhido?.titulo ?? ''} ajuda={escolhido?.descricao} />;
  const liberada = etapaLiberada('objetivo');
  return (
    <div>
      <ValorLeitura rotulo={TITULO_OBJETIVO} valor={escolhido?.titulo ?? (idAtual ? TEXTO_OBJETIVO_RETIRADO : TEXTO_SEM_ESCOLHA)} ajuda={escolhido?.descricao} />
      {(!escolhido || objetivos.length > 1) && (
        <Botao
          variante="ghost"
          tamanho="sm"
          iconeFinal={liberada ? 'chevron-direita' : 'cadeado'}
          aria-disabled={liberada ? undefined : true}
          aria-describedby={liberada ? undefined : 'editor-etapa-trava'}
          onClick={() => liberada && irParaEtapa('objetivo')}
        >
          {escolhido ? ROTULO_TROCAR_OBJETIVO : ROTULO_ESCOLHER_OBJETIVO}
        </Botao>
      )}
    </div>
  );
}

/**
 * Passo 2, a etapa do objetivo (G4, João, 20/12): a escolha do objetivo na lista que a Upp definiu e, depois de escolher, os exemplos e
 * as perguntas desse objetivo (Frente P, decisão de 20/12): cada pergunta é um campo (texto curto, sim ou não, escolha de uma opção ou
 * várias opções). A Upp marca no catálogo as obrigatórias (esteira por agente, 21/12): sem resposta, a criação não passa desta etapa e o
 * agente não publica. O antigo campo "Detalhes do objetivo" saiu.
 */
export function EtapaObjetivo() {
  const { agente, config } = useEditor();
  const perfil = agente.perfil;
  const modo = useApresentacao('objetivo.id');
  const objetivos = perfil.objetivos ?? [];
  const idAtual = config.objetivo?.id ?? null;
  const escolhido = objetivos.find((o) => o.id === idAtual) ?? null;
  const comLista = modo !== 'oculto' && objetivos.length > 0;
  // Um objetivo só e já marcado (a criação marca): não há o que escolher, a etapa mostra direto os exemplos e as perguntas. Agente antigo
  // sem objetivo continua vendo a lista com a opção única para marcar (como diz a migração 0009).
  const semEscolha = objetivos.length === 1 && escolhido !== null;
  return (
    <div className="u-agente-etapa">
      {comLista && !semEscolha && <EscolhaDoObjetivo objetivos={objetivos} escolhido={escolhido} />}
      {comLista && escolhido && <ExemplosDoObjetivo objetivo={escolhido} />}
      {comLista && escolhido && escolhido.perguntas.length > 0 && <PerguntasDoObjetivo key={escolhido.id} objetivo={escolhido} />}
    </div>
  );
}

function EscolhaDoObjetivo({ objetivos, escolhido }: { objetivos: ObjetivoCatalogo[]; escolhido: ObjetivoCatalogo | null }) {
  const { alterar, alterarRespostas, config, errosCampo, pendenciaDoCampo } = useEditor();
  const modo = useApresentacao('objetivo.id');
  // Objetivo que saiu do catálogo: a API marca a pendência OBJETIVO_INDISPONIVEL no campo; a lista atual fica para escolher outro.
  const problema = errosCampo['objetivo.id'] ?? pendenciaDoCampo('objetivo.id');
  // O título do bloco já diz "Objetivo do agente": a pergunta do grupo é a instrução, para o rótulo não se repetir logo abaixo.
  return (
    <section className="u-agente-grupo" aria-labelledby="titulo-objetivo-agente">
      <h3 id="titulo-objetivo-agente" className="u-agente-grupo__titulo">
        {TITULO_OBJETIVO}
      </h3>
      {modo === 'bloqueado' && <BloqueadoPelaUpp rotulo={ROTULO_ESCOLHIDO} valor={escolhido?.titulo ?? 'Não informado'} ajuda={escolhido?.descricao} />}
      {modo === 'leitura' && <ValorLeitura rotulo={ROTULO_ESCOLHIDO} valor={escolhido?.titulo ?? ''} ajuda={escolhido?.descricao} />}
      {modo === 'edicao' && (
        <GrupoRadio rotulo={TEXTO_OBJETIVO} valor={escolhido?.id ?? ''} aoMudar={(id) => {
          alterar('objetivo.id', id, { imediato: true });
          // O servidor guarda só as respostas das perguntas do objetivo escolhido. A tela faz o mesmo: sem isto, uma resposta de um
          // objetivo anterior reaparecia marcada ao voltar a uma pergunta repetida, mas não estava guardada (a pendência ficava sem campo de erro).
          const perguntas = objetivos.find((o) => o.id === id)?.perguntas ?? [];
          const novas = new Set(perguntas.map((p) => p.id));
          const atuais = config.objetivo?.respostas ?? {};
          const mantidas = Object.fromEntries(Object.entries(atuais).filter(([k]) => novas.has(k)));
          if (Object.keys(atuais).length > 0) alterarRespostas(perguntas, mantidas, true);
        }}>
          {objetivos.map((o) => (
            <CartaoRadio key={o.id} valor={o.id} rotulo={o.titulo} descricao={o.descricao} />
          ))}
        </GrupoRadio>
      )}
      {problema && (
        <p className="u-error" role="alert">
          {problema}
        </p>
      )}
    </section>
  );
}

function ExemplosDoObjetivo({ objetivo }: { objetivo: ObjetivoCatalogo }) {
  if (objetivo.exemplos.length === 0) return null;
  return (
    <div className="u-agente-exemplo">
      <p className="u-agente-exemplo__titulo" id="titulo-exemplos-objetivo">
        {TITULO_EXEMPLOS}
      </p>
      <ul className="u-agente-guias" aria-labelledby="titulo-exemplos-objetivo">
        {objetivo.exemplos.map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
    </div>
  );
}

/** Erro da pergunta de botões, igual ao do `Campo` (ícone e texto). */
function ErroPergunta({ texto }: { texto: string }) {
  return (
    <p className="u-error" role="alert">
      <Icone nome="erro" tamanho={16} />
      <span>{texto}</span>
    </p>
  );
}

/** Rótulo da pergunta com a marca de obrigatória (o * do `Campo`), para os grupos de botões. */
function RotuloPergunta({ p }: { p: PerguntaObjetivo }) {
  return (
    <>
      {p.texto}
      {p.obrigatoria && (
        <span className="u-label__req" aria-hidden="true">
          *
        </span>
      )}
    </>
  );
}

/**
 * As perguntas do objetivo escolhido, uma por campo. Todas as respostas vão juntas em `objetivo.respostas` (o servidor guarda o conjunto
 * e descarta o que não pertence ao objetivo). Texto acima do limite fica na tela com o aviso e NÃO é enviado: o servidor segue com a última
 * resposta que valia, e os outros campos continuam sendo salvos. A pergunta obrigatória sem resposta mostra o erro com a pendência da
 * validação (PERGUNTA_OBRIGATORIA), na criação só depois de a pessoa tentar avançar, e o erro some assim que há resposta, antes de a
 * validação voltar.
 */
function PerguntasDoObjetivo({ objetivo }: { objetivo: ObjetivoCatalogo }) {
  const { config, alterarRespostas, confirmarLinks, errosCampo, pendenciaDoCampo, validacao, mostrarObrigatorias } = useEditor();
  const colado = useRef('');
  const modo = useApresentacao('objetivo.respostas');
  const respostas: RespostasObjetivo = config.objetivo?.respostas ?? {};
  if (modo === 'oculto') return null;
  const obrigatorias = (validacao?.etapas ?? []).flatMap((e) => e.pendencias).filter((p) => p.codigo === 'PERGUNTA_OBRIGATORIA');
  const faltando = new Set(obrigatorias.map((p) => p.referencia).filter((r): r is string => Boolean(r)));
  // A pendência geral do campo, sem repetir no fim o que já aparece em cada pergunta obrigatória.
  const pendencia = pendenciaDoCampo('objetivo.respostas');
  const problema = errosCampo['objetivo.respostas'] ?? (pendencia && !obrigatorias.some((p) => p.mensagem === pendencia) ? pendencia : undefined);
  // QA de 21/12, achado 6: na criação, o erro só aparece depois da tentativa de avançar; antes disso o * já diz que é obrigatória.
  const erroDe = (p: PerguntaObjetivo) => (mostrarObrigatorias && p.obrigatoria && faltando.has(p.id) && !perguntaRespondida(p, respostas[p.id]) ? ERRO_OBRIGATORIA : undefined);

  const mudar = (p: PerguntaObjetivo, valor: Resposta | undefined, imediato = p.tipo !== 'texto') => {
    const local: RespostasObjetivo = { ...respostas };
    if (valor === undefined) delete local[p.id];
    else local[p.id] = valor;
    // O link que está sendo digitado fica só na tela até a pessoa sair do campo: um pedaço dele também vale como link.
    alterarRespostas(objetivo.perguntas, local, imediato, p.tipo === 'link' ? p.id : undefined);
  };

  return (
    <section className="u-agente-grupo" aria-labelledby="titulo-perguntas-objetivo">
      <h3 id="titulo-perguntas-objetivo" className="u-agente-grupo__titulo">
        {TITULO_PERGUNTAS}
      </h3>
      <p className="u-agente-grupo__desc">{TEXTO_PERGUNTAS}</p>
      {objetivo.perguntas.map((p) => {
        const valor = respostas[p.id];
        if (modo === 'bloqueado') return <BloqueadoPelaUpp key={p.id} rotulo={p.texto} valor={textoDaResposta(p, valor) || 'Não informado'} />;
        if (modo === 'leitura') return <ValorLeitura key={p.id} rotulo={p.texto} valor={textoDaResposta(p, valor)} />;
        const erro = erroDe(p);
        if (p.tipo === 'texto') {
          const texto = typeof valor === 'string' ? valor : '';
          const tamanho = tamanhoTexto(texto.trim());
          const max = limiteDe(p);
          return (
            <Campo
              key={p.id}
              rotulo={p.texto}
              obrigatorio={p.obrigatoria}
              opcional={!p.obrigatoria}
              contador={{ atual: tamanho, max }}
              erro={tamanho > max ? `Use no máximo ${max} caracteres. Enquanto passar disso, este texto não é salvo.` : erro}
            >
              <AreaTexto value={texto} rows={2} onChange={(e) => mudar(p, e.target.value === '' ? undefined : e.target.value)} />
            </Campo>
          );
        }
        if (p.tipo === 'link') {
          // Resposta antiga que não é link aparece com o erro e não vai para o prompt; só sai quando a pessoa troca (PR T1; texto aprovado pelo João em 21/12).
          const texto = typeof valor === 'string' ? valor : '';
          const erroLink = erroDoLink(texto);
          return (
            <Campo key={p.id} rotulo={p.texto} obrigatorio={p.obrigatoria} opcional={!p.obrigatoria} erro={erroLink ? `${erroLink} Enquanto isso, este link não é salvo.` : erro}>
              <Entrada
                type="url"
                inputMode="url"
                value={texto}
                placeholder="https://" // Texto aprovado pelo João em 21/12
                onPaste={(e) => {
                  colado.current = e.clipboardData.getData('text').trim();
                }}
                onChange={(e) => {
                  const novo = e.target.value;
                  mudar(p, novo === '' ? undefined : novo);
                  // Colou o link inteiro, ou o navegador preencheu sem a pessoa entrar no campo: não há o que esperar.
                  if ((colado.current !== '' && novo.trim() === colado.current) || document.activeElement !== e.target) confirmarLinks();
                  colado.current = '';
                }}
                onBlur={(e) => {
                  // Trocar de aba ou de janela (copiar o resto do link) não é sair do campo: ele continua com o foco.
                  if (document.activeElement !== e.target) confirmarLinks();
                }}
              />
            </Campo>
          );
        }
        if (p.tipo === 'multipla') {
          const opcoes = p.opcoes ?? [];
          const { ids: marcadas, outro } = marcadasDe(p, valor);
          const max = maximoDe(p);
          const total = marcadas.length + (outro !== null ? 1 : 0);
          const totalOpcoes = opcoes.length + (p.permiteOutro ? 1 : 0);
          // O que fica gravado: os ids na ordem do catálogo e o "Outro" por último, com o texto como foi digitado.
          const lista = (ids: string[], textoOutro: string | null): Resposta | undefined => {
            const nova = [...ids, ...(textoOutro !== null ? [`${PREFIXO_OUTRO}${textoOutro}`] : [])];
            return nova.length > 0 ? nova : undefined;
          };
          const marcar = (id: string, sim: boolean) =>
            mudar(p, lista(sim ? opcoes.map((o) => o.id).filter((x) => x === id || marcadas.includes(x)) : marcadas.filter((x) => x !== id), outro));
          const erroOutro = erroDoOutro(outro);
          return (
            <fieldset key={p.id} className="u-radiogroup u-agente-pergunta" aria-describedby={`ajuda-${p.id}`}>
              <legend className="u-label">
                <RotuloPergunta p={p} />
              </legend>
              <p id={`ajuda-${p.id}`} className="u-help">
                {max < totalOpcoes ? `Marque até ${max} (${total} de ${max}).` : 'Marque quantas quiser.'}
              </p>
              <div className="u-agente-opcoes">
                {opcoes.map((o) => {
                  const marcada = marcadas.includes(o.id);
                  return <CaixaSelecao key={o.id} rotulo={o.texto} checked={marcada} disabled={!marcada && total >= max} onChange={(e) => marcar(o.id, e.target.checked)} />;
                })}
                {p.permiteOutro && (
                  <CaixaSelecao
                    rotulo={ROTULO_OUTRO}
                    checked={outro !== null}
                    disabled={outro === null && total >= max}
                    // Desmarcar apaga o texto digitado.
                    onChange={(e) => mudar(p, lista(marcadas, e.target.checked ? '' : null))}
                  />
                )}
              </div>
              {outro !== null && (
                <Campo rotulo={ROTULO_TEXTO_OUTRO} contador={{ atual: tamanhoTexto(textoDoOutro(`${PREFIXO_OUTRO}${outro}`)), max: LIMITE_OUTRO }} erro={erroOutro}>
                  <Entrada value={outro} onChange={(e) => mudar(p, lista(marcadas, e.target.value), false)} />
                </Campo>
              )}
              {erro && <ErroPergunta texto={erro} />}
            </fieldset>
          );
        }
        const opcoes = p.tipo === 'sim_nao' ? [{ v: 'sim', r: 'Sim' }, { v: 'nao', r: 'Não' }] : (p.opcoes ?? []).map((o) => ({ v: o.id, r: o.texto }));
        const atual = p.tipo === 'sim_nao' ? (valor === true ? 'sim' : valor === false ? 'nao' : null) : typeof valor === 'string' ? idDaOpcao(p, valor) : null;
        return (
          <div key={p.id} className="u-agente-pergunta">
            <GrupoRadio rotulo={<RotuloPergunta p={p} />} valor={atual} aoMudar={(v) => mudar(p, p.tipo === 'sim_nao' ? v === 'sim' : v)}>
              {opcoes.map((o) => (
                <Radio key={o.v} valor={o.v} rotulo={o.r} />
              ))}
            </GrupoRadio>
            {erro && <ErroPergunta texto={erro} />}
            {atual !== null && !p.obrigatoria && (
              <Botao variante="ghost" tamanho="sm" onClick={() => mudar(p, undefined)}>
                {ROTULO_LIMPAR}
              </Botao>
            )}
          </div>
        );
      })}
      {problema && (
        <p className="u-error" role="alert">
          {problema}
        </p>
      )}
    </section>
  );
}
