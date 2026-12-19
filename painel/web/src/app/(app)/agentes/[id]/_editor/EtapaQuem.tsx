'use client';

import { BloqueadoPelaUpp, CartaoRadio, GrupoRadio } from '@/componentes';
import type { ObjetivoCatalogo } from '../../../../_api/agentes';
import { CampoTexto, ValorLeitura, useApresentacao } from './Campos';
import { useEditor } from './contexto';

// Textos [PROPOSTA] da parte 3, seção 2 (docs/rascunhos/textos-para-aprovacao-upp-parte-3.md), ainda sem aprovação da Upp.
const TITULO_SOBRE = 'Sobre este agente';
const NOTA_SOBRE = 'Este agente é um modelo da Upp. Você ajusta os detalhes nas próximas etapas.';
const TITULO_OBJETIVO = 'Objetivo do agente';
const TEXTO_OBJETIVO = 'Escolha o que este agente precisa conseguir nas conversas.';
const ROTULO_ESCOLHIDO = 'Objetivo escolhido';
const TITULO_GUIAS = 'Para completar, pense em:';
const TITULO_EXEMPLOS = 'Exemplos:';
const AJUDA_DETALHES = 'Se quiser, conte em poucas palavras o que é importante para a sua empresa neste objetivo.';
const EXEMPLO_DETALHES = 'Ex.: priorizar quem pede orçamento para entrega na região';

/**
 * Etapa "Quem é o agente" (DEV-364, seção 4.1): o agente do catálogo (só leitura), a escolha do objetivo na lista que a Upp
 * definiu e, depois de escolher, as perguntas-guia, os exemplos e o texto curto opcional. Sem objetivos no catálogo (ou com a
 * escolha oculta pelo perfil), sobra só o texto curto, se o perfil o mostrar (decisão de 18/12).
 */
export function EtapaQuem() {
  const { agente, config } = useEditor();
  const perfil = agente.perfil;
  const modo = useApresentacao('objetivo.id');
  const objetivos = perfil.objetivos ?? [];
  const idAtual = config.objetivo?.id ?? null;
  const escolhido = objetivos.find((o) => o.id === idAtual) ?? null;
  const comLista = modo !== 'oculto' && objetivos.length > 0;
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
      {comLista && <EscolhaDoObjetivo objetivos={objetivos} escolhido={escolhido} />}
      {comLista && escolhido && <GuiasDoObjetivo objetivo={escolhido} />}
      {(!comLista || escolhido) && <CampoTexto campo="objetivo.descricao" multilinha linhas={3} placeholder={EXEMPLO_DETALHES} ajuda={AJUDA_DETALHES} />}
    </div>
  );
}

function EscolhaDoObjetivo({ objetivos, escolhido }: { objetivos: ObjetivoCatalogo[]; escolhido: ObjetivoCatalogo | null }) {
  const { alterar, errosCampo, pendenciaDoCampo } = useEditor();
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
        <GrupoRadio rotulo={TEXTO_OBJETIVO} valor={escolhido?.id ?? ''} aoMudar={(id) => alterar('objetivo.id', id, { imediato: true })}>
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

function GuiasDoObjetivo({ objetivo }: { objetivo: ObjetivoCatalogo }) {
  if (objetivo.perguntasGuia.length === 0 && objetivo.exemplos.length === 0) return null;
  return (
    <div className="u-agente-exemplo">
      {objetivo.perguntasGuia.length > 0 && (
        <>
          <p className="u-agente-exemplo__titulo" id="titulo-guias-objetivo">
            {TITULO_GUIAS}
          </p>
          <ul className="u-agente-guias" aria-labelledby="titulo-guias-objetivo">
            {objetivo.perguntasGuia.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </>
      )}
      {objetivo.exemplos.length > 0 && (
        <>
          <p className="u-agente-exemplo__titulo" id="titulo-exemplos-objetivo">
            {TITULO_EXEMPLOS}
          </p>
          <ul className="u-agente-guias" aria-labelledby="titulo-exemplos-objetivo">
            {objetivo.exemplos.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
