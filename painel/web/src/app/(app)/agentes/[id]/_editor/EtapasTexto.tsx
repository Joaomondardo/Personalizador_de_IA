'use client';

import { useRef, useState } from 'react';
import { BloqueadoPelaUpp, Botao, CartaoRadio, GrupoRadio, ModalConfirmacao, Segmentado } from '@/componentes';
import { CampoTexto, Grupo, ValorLeitura, useApresentacao } from './Campos';
import { DESCRICAO_FORMATO, DESCRICAO_TOM, EXEMPLO_FORMATO, FORMATOS, MODELOS_COMPORTAMENTO, nomeLimpo, nomeTemCaracteresRemovidos, SUGESTOES_OBJETIVO, PERGUNTA_EXEMPLO_FORMATO, ROTULO_CAMPO, ROTULO_FORMATO, ROTULO_TOM, TONS, lerCampo, type ModeloComportamento } from './vocabulario';
import { useEditor } from './contexto';

export function EtapaIdentidade() {
  const { config, alterar } = useEditor();
  const modoAssinar = useApresentacao('identidade.assinar');
  const assinar = config.identidade?.assinar === true;
  const nomeBruto = config.identidade?.nome ?? '';
  const nome = nomeLimpo(nomeBruto);
  const textoAssinar = assinar ? 'Sim' : 'Não';
  const ajudaNome = 'O nome que o agente usa ao se apresentar e que aparece na sua lista de agentes. Com a assinatura ligada, ele também assina as mensagens.';
  return (
    <div className="u-agente-etapa">
      <div className="u-agente-nome-assinar">
        <CampoTexto
          campo="identidade.nome"
          obrigatorio
          ajuda={assinar && nomeTemCaracteresRemovidos(nomeBruto) ? `${ajudaNome} Os caracteres * _ ~ \`, as quebras de linha e os caracteres invisíveis não aparecem na assinatura.` : ajudaNome}
        />
        {modoAssinar === 'edicao' && (
          <div className="u-field">
            <span className="u-label" id="rotulo-assinar">
              {ROTULO_CAMPO['identidade.assinar']}
            </span>
            <Segmentado
              rotulo={ROTULO_CAMPO['identidade.assinar']}
              valor={assinar ? 'sim' : 'nao'}
              aoMudar={(v) => alterar('identidade.assinar', v === 'sim', { imediato: true })}
              opcoes={[
                { valor: 'sim', rotulo: 'Sim' },
                { valor: 'nao', rotulo: 'Não' },
              ]}
            />
          </div>
        )}
        {modoAssinar === 'bloqueado' && <BloqueadoPelaUpp rotulo={ROTULO_CAMPO['identidade.assinar']} valor={textoAssinar} />}
        {modoAssinar === 'leitura' && <ValorLeitura rotulo={ROTULO_CAMPO['identidade.assinar']} valor={textoAssinar} />}
      </div>
      {modoAssinar !== 'oculto' && assinar && (
        <div className="u-agente-exemplo" role="group" aria-labelledby="titulo-exemplo-assinatura">
          <p id="titulo-exemplo-assinatura" className="u-agente-exemplo__titulo">Assim a mensagem sai:</p>
          <p className="u-agente-exemplo__texto">
            <b>*{nome || 'Nome do agente'}:*</b>
            {'\n'}Olá! Como posso ajudar você hoje?
          </p>
        </div>
      )}
      <BlocoComModelos
        campo="objetivo.descricao"
        titulo="Objetivo: o que o agente precisa conseguir"
        descricao="O resultado esperado de cada conversa."
        introSugestoes="Sugestões de objetivo. Escolha uma e edite como quiser."
        modelos={SUGESTOES_OBJETIVO}
        linhas={5}
        placeholder="Ex.: Entender o que a pessoa procura e orientar sobre o setor certo."
        ajuda="O que o agente precisa conseguir em cada conversa. Ex.: entender o que a pessoa procura e orientar sobre o setor certo."
        rotuloObjeto="objetivo"
      />
    </div>
  );
}

function FormatoRespostas() {
  const { config, alterar } = useEditor();
  const modo = useApresentacao('tom.formato');
  if (modo === 'oculto') return null;
  const atual = config.tom?.formato ?? 'automatico';
  return (
    <section className="u-agente-grupo">
      {modo === 'bloqueado' && <BloqueadoPelaUpp rotulo={ROTULO_CAMPO['tom.formato']} valor={ROTULO_FORMATO[atual] ?? atual} />}
      {modo === 'leitura' && <ValorLeitura rotulo={ROTULO_CAMPO['tom.formato']} valor={ROTULO_FORMATO[atual] ?? atual} />}
      {modo === 'edicao' && (
        <GrupoRadio rotulo={ROTULO_CAMPO['tom.formato']} valor={atual} aoMudar={(v) => alterar('tom.formato', v, { imediato: true })}>
          {FORMATOS.map((f) => (
            <CartaoRadio key={f} valor={f} rotulo={ROTULO_FORMATO[f]} descricao={DESCRICAO_FORMATO[f]} />
          ))}
        </GrupoRadio>
      )}
      <div>
        <div className="u-agente-exemplo">
          <p className="u-agente-exemplo__titulo">Exemplo de resposta com essa configuração:</p>
          <p className="u-agente-exemplo__pergunta">Pergunta: {PERGUNTA_EXEMPLO_FORMATO}</p>
          <p className="u-agente-exemplo__texto">Resposta: {EXEMPLO_FORMATO[atual] ?? EXEMPLO_FORMATO.automatico}</p>
        </div>
        <p className="u-help">Exemplo ilustrativo: as respostas reais usam as informações da sua empresa.</p>
      </div>
    </section>
  );
}

export function EtapaTom() {
  const { config, alterar, errosCampo } = useEditor();
  const modo = useApresentacao('tom.preset');
  const atual = config.tom?.preset ?? 'proximo';
  return (
    <div className="u-agente-etapa">
      {modo === 'bloqueado' && <BloqueadoPelaUpp rotulo={ROTULO_CAMPO['tom.preset']} valor={ROTULO_TOM[atual] ?? atual} />}
      {modo === 'leitura' && <ValorLeitura rotulo={ROTULO_CAMPO['tom.preset']} valor={ROTULO_TOM[atual] ?? atual} />}
      {modo === 'edicao' && (
        <>
          <GrupoRadio rotulo={ROTULO_CAMPO['tom.preset']} valor={atual} aoMudar={(v) => alterar('tom.preset', v, { imediato: true })}>
            {TONS.map((p) => (
              <CartaoRadio key={p} valor={p} rotulo={ROTULO_TOM[p]} descricao={DESCRICAO_TOM[p]} />
            ))}
          </GrupoRadio>
          {errosCampo['tom.preset'] && (
            <p className="u-error" role="alert">
              {errosCampo['tom.preset']}
            </p>
          )}
        </>
      )}
      <FormatoRespostas />
      <CampoTexto campo="tom.exemplo" multilinha linhas={3} ajuda="Escreva uma resposta do jeito que você gostaria que o agente respondesse." />
      <CampoTexto campo="tom.notas" multilinha linhas={3} ajuda="Observações curtas, como “evite gírias” ou “trate o cliente por você”." />
    </div>
  );
}

interface PropsBloco {
  campo: string;
  titulo: string;
  descricao: string;
  introSugestoes: string;
  modelos: ModeloComportamento[];
  comOutro?: boolean;
  linhas: number;
  placeholder: string;
  ajuda: string;
  rotuloObjeto: string;
}

/** Bloco de texto livre com pontos de partida: titulo, botoes de modelo, campo e confirmacao antes de trocar texto existente. */
function BlocoComModelos({ campo, titulo, descricao, introSugestoes, modelos, comOutro, linhas, placeholder, ajuda, rotuloObjeto }: PropsBloco) {
  const { config, alterar, limite } = useEditor();
  const modo = useApresentacao(campo);
  const [aviso, setAviso] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState<ModeloComportamento | 'outro' | null>(null);
  const area = useRef<HTMLDivElement>(null);
  if (modo === 'oculto') return null;
  const atual = String(lerCampo(config, campo) ?? '');
  const max = limite(campo);
  const idIntro = `sugestoes-${campo.replace('.', '-')}`;
  const aplicar = (m: ModeloComportamento) => {
    if (max && m.texto.trim().length > max) {
      setAviso(`O modelo "${m.rotulo}" tem ${m.texto.trim().length} caracteres e o limite deste campo é ${max}. Nada foi alterado: escreva o seu texto ou peça à Upp para aumentar o limite.`);
      return;
    }
    setAviso(null);
    alterar(campo, m.texto, { imediato: true });
  };
  const limparEFocar = () => {
    setAviso(null);
    alterar(campo, '', { imediato: true });
    setTimeout(() => area.current?.querySelector('textarea')?.focus(), 150);
  };
  return (
    <section className="u-agente-grupo u-agente-bloco" aria-label={titulo}>
      <h3 className="u-agente-grupo__titulo">{titulo}</h3>
      <p className="u-agente-grupo__desc">{descricao}</p>
      {modo === 'edicao' && (
        <div className="u-agente-sugestoes" role="group" aria-labelledby={idIntro}>
          <p id={idIntro} className="u-help">
            {introSugestoes}
          </p>
          <div className="u-agente-sugestoes__lista">
            {modelos.map((m) => (
              <Botao key={m.id} variante="outline-primary" tamanho="sm" icone="mais" onClick={() => (atual.trim() ? setEscolhido(m) : aplicar(m))}>
                {m.rotulo}
              </Botao>
            ))}
            {comOutro && (
              <Botao variante="outline-primary" tamanho="sm" icone="editar" onClick={() => (atual.trim() ? setEscolhido('outro') : limparEFocar())}>
                Outro
              </Botao>
            )}
          </div>
          {aviso && (
            <p className="u-error" role="alert">
              {aviso}
            </p>
          )}
        </div>
      )}
      <div ref={area}>
        <CampoTexto campo={campo} multilinha linhas={linhas} placeholder={placeholder} ajuda={ajuda} />
      </div>
      <ModalConfirmacao
        aberto={escolhido !== null}
        aoFechar={() => setEscolhido(null)}
        titulo={escolhido === 'outro' ? 'Apagar o texto atual?' : 'Substituir o texto atual?'}
        descricao={
          escolhido === 'outro'
            ? 'O texto que você escreveu será apagado e o campo ficará em branco para você escrever do zero.'
            : `O texto que você escreveu será trocado por "${escolhido?.rotulo ?? ''}" (${rotuloObjeto}). Você ainda pode editar depois.`
        }
        rotuloConfirmar={escolhido === 'outro' ? 'Apagar texto' : 'Substituir texto'}
        aoConfirmar={() => {
          if (escolhido === 'outro') limparEFocar();
          else if (escolhido) aplicar(escolhido);
          setEscolhido(null);
        }}
      />
    </section>
  );
}

export function EtapaComportamento() {
  return (
    <div className="u-agente-etapa">
      <BlocoComModelos
        campo="comportamento.descricao"
        titulo="Comportamento: como o agente conduz a conversa"
        descricao="Os passos da conversa, do começo ao fim."
        introSugestoes="Quer um ponto de partida? Escolha um modelo e depois edite o texto como quiser."
        modelos={MODELOS_COMPORTAMENTO}
        comOutro
        linhas={12}
        placeholder="Ex.: Primeiro cumprimente o cliente. Depois descubra o que ele precisa e, se não puder resolver, oriente a procurar a equipe pelos canais da empresa."
        ajuda="Conte como o agente deve conduzir a conversa, do começo ao fim. Pode escrever em texto corrido ou uma etapa por linha, por exemplo: cumprimentar, entender o que o cliente precisa, responder e se despedir."
        rotuloObjeto="comportamento"
      />
    </div>
  );
}
