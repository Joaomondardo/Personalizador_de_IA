'use client';

import { useRef } from 'react';
import { AreaTexto, BloqueadoPelaUpp, Botao, CaixaSelecao, Campo, CartaoRadio, GrupoRadio, Icone, Radio } from '@/componentes';
import { tamanhoTexto } from '@/lib/formatar';
import type { ObjetivoCatalogo, PerguntaObjetivo, RespostasObjetivo } from '../../../../_api/agentes';
import { CampoTexto, ValorLeitura, useApresentacao } from './Campos';
import { useEditor } from './contexto';
import { dicaDoNome } from './esteira';
import { nomeTemCaracteresRemovidos } from './vocabulario';

// Textos [PROPOSTA] da parte 3, seção 2 (docs/rascunhos/textos-para-aprovacao-upp-parte-3.md), ainda sem aprovação da Upp.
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
const LIMITE_PADRAO_RESPOSTA = 300;
const TITULO_EXEMPLOS = 'Exemplos:';

/**
 * Passo 1, "Quem é o agente" (DEV-364, seção 4.1; G4, João, 21/12): o agente do catálogo (só leitura) e o nome do agente
 * (`identidade.nome`, digitado na criação). O objetivo e as perguntas dele ficam na etapa seguinte (`EtapaObjetivo`).
 * Quando a etapa do objetivo não aparece para este agente (`etapaObjetivoVisivel`), nada dele precisa de decisão e nada dele é mostrado aqui.
 */
export function EtapaQuem() {
  const { agente, config } = useEditor();
  const perfil = agente.perfil;
  const assinar = config.identidade?.assinar === true;
  const nomeBruto = config.identidade?.nome ?? '';
  // PROPOSTA de texto (G4, passo 1, esteira seção 2). Antes, na Identidade: "O nome que o agente usa ao se apresentar e que aparece na sua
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
      </section>
      <CampoTexto
        campo="identidade.nome"
        obrigatorio
        placeholder="Ex.: Bia" // PROPOSTA (texto para a Upp)
        ajuda={assinar && nomeTemCaracteresRemovidos(nomeBruto) ? `${ajudaNome} Os caracteres * _ ~ \`, as quebras de linha e os caracteres invisíveis não aparecem na assinatura.` : ajudaNome}
      />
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
  const { alterar, config, errosCampo, pendenciaDoCampo } = useEditor();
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
          const novas = new Set((objetivos.find((o) => o.id === id)?.perguntas ?? []).map((p) => p.id));
          const atuais = config.objetivo?.respostas ?? {};
          const mantidas = Object.fromEntries(Object.entries(atuais).filter(([k]) => novas.has(k)));
          if (Object.keys(mantidas).length !== Object.keys(atuais).length) alterar('objetivo.respostas', mantidas, { imediato: true });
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

const limiteDe = (p: PerguntaObjetivo) => p.limite ?? LIMITE_PADRAO_RESPOSTA;
const maximoDe = (p: PerguntaObjetivo) => p.maximo ?? (p.opcoes ?? []).length;
type Resposta = string | boolean | string[];
/**
 * Resposta que o servidor aceita: texto cheio ou sem as pontas, até o limite; sim/não; opção da lista; de 1 até o máximo de opções da
 * lista, sem repetir. Fora disso, não vale.
 */
function respostaValida(p: PerguntaObjetivo, v: unknown): v is Resposta {
  if (p.tipo === 'sim_nao') return typeof v === 'boolean';
  if (p.tipo === 'multipla') {
    if (!Array.isArray(v) || v.length === 0 || v.length > maximoDe(p) || new Set(v).size !== v.length) return false;
    return v.every((x) => typeof x === 'string' && (p.opcoes ?? []).includes(x));
  }
  if (typeof v !== 'string' || v.trim() === '') return false;
  if (p.tipo === 'escolha') return (p.opcoes ?? []).includes(v.trim());
  return tamanhoTexto(v.trim()) <= limiteDe(p);
}
const textoDaResposta = (p: PerguntaObjetivo, v: unknown): string =>
  p.tipo === 'sim_nao' ? (v === true ? 'Sim' : v === false ? 'Não' : '') : Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '';
const limpa = (v: Resposta): Resposta => (typeof v === 'string' ? v.trim() : v);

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
  const { config, alterar, errosCampo, pendenciaDoCampo, validacao, mostrarObrigatorias } = useEditor();
  const modo = useApresentacao('objetivo.respostas');
  const respostas: RespostasObjetivo = config.objetivo?.respostas ?? {};
  // O que o servidor tem de cada pergunta: o que vale hoje, para um texto grande demais não apagar a resposta anterior.
  const enviadas = useRef<RespostasObjetivo>(Object.fromEntries(objetivo.perguntas.filter((p) => respostaValida(p, respostas[p.id])).map((p) => [p.id, limpa(respostas[p.id]!)])));
  if (modo === 'oculto') return null;
  const obrigatorias = (validacao?.etapas ?? []).flatMap((e) => e.pendencias).filter((p) => p.codigo === 'PERGUNTA_OBRIGATORIA');
  const faltando = new Set(obrigatorias.map((p) => p.referencia).filter((r): r is string => Boolean(r)));
  // A pendência geral do campo, sem repetir no fim o que já aparece em cada pergunta obrigatória.
  const pendencia = pendenciaDoCampo('objetivo.respostas');
  const problema = errosCampo['objetivo.respostas'] ?? (pendencia && !obrigatorias.some((p) => p.mensagem === pendencia) ? pendencia : undefined);
  // QA de 21/12, achado 6: na criação, o erro só aparece depois da tentativa de avançar; antes disso o * já diz que é obrigatória.
  const erroDe = (p: PerguntaObjetivo) => (mostrarObrigatorias && p.obrigatoria && faltando.has(p.id) && !respostaValida(p, respostas[p.id]) ? ERRO_OBRIGATORIA : undefined);

  const mudar = (p: PerguntaObjetivo, valor: Resposta | undefined) => {
    const local: RespostasObjetivo = { ...respostas };
    if (valor === undefined) delete local[p.id];
    else local[p.id] = valor;
    const enviar: RespostasObjetivo = {};
    for (const q of objetivo.perguntas) {
      const v = local[q.id];
      if (respostaValida(q, v)) enviar[q.id] = limpa(v);
      else if (v !== undefined && q.id in enviadas.current) enviar[q.id] = enviadas.current[q.id]!;
    }
    enviadas.current = enviar;
    alterar('objetivo.respostas', local, { enviar, imediato: p.tipo !== 'texto' });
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
        if (p.tipo === 'multipla') {
          const opcoes = p.opcoes ?? [];
          const marcadas = Array.isArray(valor) ? opcoes.filter((o) => valor.includes(o)) : [];
          const max = maximoDe(p);
          const marcar = (o: string, sim: boolean) => {
            const nova = sim ? opcoes.filter((x) => x === o || marcadas.includes(x)) : marcadas.filter((x) => x !== o);
            mudar(p, nova.length > 0 ? nova : undefined);
          };
          return (
            <fieldset key={p.id} className="u-radiogroup u-agente-pergunta" aria-describedby={`ajuda-${p.id}`}>
              <legend className="u-label">
                <RotuloPergunta p={p} />
              </legend>
              <p id={`ajuda-${p.id}`} className="u-help">
                {max < opcoes.length ? `Marque até ${max} (${marcadas.length} de ${max}).` : 'Marque quantas quiser.'}
              </p>
              <div className="u-agente-opcoes">
                {opcoes.map((o) => {
                  const marcada = marcadas.includes(o);
                  return <CaixaSelecao key={o} rotulo={o} checked={marcada} disabled={!marcada && marcadas.length >= max} onChange={(e) => marcar(o, e.target.checked)} />;
                })}
              </div>
              {erro && <ErroPergunta texto={erro} />}
            </fieldset>
          );
        }
        const opcoes = p.tipo === 'sim_nao' ? [{ v: 'sim', r: 'Sim' }, { v: 'nao', r: 'Não' }] : (p.opcoes ?? []).map((o) => ({ v: o, r: o }));
        const atual = p.tipo === 'sim_nao' ? (valor === true ? 'sim' : valor === false ? 'nao' : null) : typeof valor === 'string' && opcoes.some((o) => o.v === valor) ? valor : null;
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
