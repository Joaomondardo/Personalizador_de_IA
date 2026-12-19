'use client';

import { useRef, useState } from 'react';
import { Alerta, BloqueadoPelaUpp, Botao, CartaoRadio, GrupoRadio, ModalConfirmacao, Segmentado } from '@/componentes';
import { CampoTexto, Grupo, ValorLeitura, useApresentacao } from './Campos';
import { MODELOS_COMPORTAMENTO, nomeLimpo, nomeTemCaracteresRemovidos, SUGESTOES_OBJETIVO, ROTULO_CAMPO, lerCampo, type ModeloComportamento } from './vocabulario';
import { useEditor } from './contexto';
import { AJUDA_MARCADORES, AVISO_SAUDACAO_VAZIA, PERGUNTA_EXEMPLO_TOM, PERGUNTA_TROCA_TOM, TITULO_EXEMPLO_TOM, VOLTAR_A_SUGESTAO } from './textos-tom-identidade';
import { trocarTom, type CampoTroca } from './troca-tom';
import { HABILIDADES_DE_TRANSFERIR, NOME_HABILIDADE_ACAO, instrucoesFalamDeTransferir } from './acoes';

const TOM_PADRAO = 'proximo';
/** Abre a lista de modelos quando o campo já tem texto. PROPOSTA de texto: aguarda aprovação do João. */
const TROCAR_POR_MODELO = 'Trocar por um modelo pronto';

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
      <CampoComSugestao campo="identidade.saudacao" chave="saudacao" obrigatorio />
      <CampoComSugestao campo="identidade.encerramento" chave="encerramento" />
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

/**
 * Saudação ou encerramento (SAU-5): já vem com a sugestão do tom, com os marcadores {{nome}} e {{empresa}}; ajuda dos marcadores,
 * contador de 119 caracteres contado como a API conta e "voltar à sugestão" quando o texto difere da sugestão do tom atual.
 */
function CampoComSugestao({ campo, chave, obrigatorio }: { campo: string; chave: CampoTroca; obrigatorio?: boolean }) {
  const { config, alterar, catalogoTons } = useEditor();
  const modo = useApresentacao(campo);
  if (modo === 'oculto') return null;
  const valor = String(lerCampo(config, campo) ?? '');
  const sugestao = catalogoTons.find((t) => t.chave === (config.tom?.preset ?? TOM_PADRAO))?.[chave];
  const nomeCampo = chave === 'saudacao' ? 'saudação' : 'encerramento';
  return (
    <div className="u-agente-campo-sugestao">
      <CampoTexto campo={campo} multilinha linhas={2} obrigatorio={obrigatorio} ajuda={AJUDA_MARCADORES} aviso={chave === 'saudacao' && valor.trim() === '' ? AVISO_SAUDACAO_VAZIA : undefined} />
      {modo === 'edicao' && sugestao !== undefined && valor.trim() !== sugestao && (
        <Botao variante="outline-primary" tamanho="sm" icone="recarregar" aria-label={`${VOLTAR_A_SUGESTAO} (${nomeCampo})`} onClick={() => alterar(campo, sugestao, { imediato: true })}>
          {VOLTAR_A_SUGESTAO}
        </Botao>
      )}
    </div>
  );
}

/** Exemplo de resposta só de leitura do tom escolhido (TOM-4): a pergunta de exemplo e a resposta naquele tom. */
function ExemploDoTom({ exemplo }: { exemplo: string }) {
  return (
    <section className="u-agente-exemplo" aria-label={TITULO_EXEMPLO_TOM}>
      <p className="u-agente-exemplo__titulo">{TITULO_EXEMPLO_TOM}</p>
      <p className="u-agente-exemplo__texto">
        <b>{PERGUNTA_EXEMPLO_TOM}</b>
        {'\n'}
        {exemplo}
      </p>
    </section>
  );
}

interface Pergunta {
  campos: CampoTroca[];
  trocados: CampoTroca[];
  sugestoes: Record<CampoTroca, string>;
}

export function EtapaTom() {
  const { config, alterarVarios, errosCampo, catalogoTons, nivel, podeEditar } = useEditor();
  const modo = useApresentacao('tom.preset');
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const atual = config.tom?.preset ?? TOM_PADRAO;
  const tomAtual = catalogoTons.find((t) => t.chave === atual);
  const rotulo = tomAtual?.rotulo ?? atual;
  // Troca de tom (TOM-3): o texto não editado troca junto, no mesmo salvamento; o editado espera a resposta do cliente.
  // Só entram os textos que o cliente pode editar (um texto oculto ou travado pela Upp fica como está).
  const trocar = (novo: string) => {
    const editavel = (c: CampoTroca) => podeEditar && nivel(`identidade.${c}`) === 'edicao';
    const r = trocarTom(catalogoTons, atual, novo, { saudacao: config.identidade?.saudacao ?? '', encerramento: config.identidade?.encerramento ?? '' });
    const trocados = r.trocados.filter(editavel);
    const campos: Record<string, unknown> = { 'tom.preset': novo };
    for (const c of trocados) campos[`identidade.${c}`] = r[c];
    alterarVarios(campos, { imediato: true });
    const perguntar = r.perguntar.filter(editavel);
    const sugestao = catalogoTons.find((t) => t.chave === novo);
    if (perguntar.length && sugestao) setPergunta({ campos: perguntar, trocados, sugestoes: { saudacao: sugestao.saudacao, encerramento: sugestao.encerramento } });
  };
  const textos = pergunta ? PERGUNTA_TROCA_TOM[pergunta.campos.length === 2 ? 'ambos' : pergunta.campos[0]!] : null;
  const outro: CampoTroca | null = pergunta && pergunta.campos.length === 1 ? (pergunta.campos[0] === 'saudacao' ? 'encerramento' : 'saudacao') : null;
  return (
    <div className="u-agente-etapa">
      {modo === 'bloqueado' && <BloqueadoPelaUpp rotulo={ROTULO_CAMPO['tom.preset']} valor={rotulo} />}
      {modo === 'leitura' && <ValorLeitura rotulo={ROTULO_CAMPO['tom.preset']} valor={rotulo} />}
      {modo === 'edicao' && (
        <>
          <GrupoRadio rotulo={ROTULO_CAMPO['tom.preset']} valor={atual} aoMudar={trocar}>
            {catalogoTons.map((t) => (
              <CartaoRadio key={t.chave} valor={t.chave} rotulo={t.rotulo} descricao={t.descricao} />
            ))}
          </GrupoRadio>
          {errosCampo['tom.preset'] && (
            <p className="u-error" role="alert">
              {errosCampo['tom.preset']}
            </p>
          )}
        </>
      )}
      {modo !== 'oculto' && tomAtual && <ExemploDoTom exemplo={tomAtual.exemplo} />}
      <ModalConfirmacao
        aberto={pergunta !== null}
        aoFechar={() => setPergunta(null)}
        titulo={textos?.titulo ?? ''}
        descricao={[textos?.descricao, outro && pergunta?.trocados.includes(outro) ? textos?.outroTrocado : ''].filter(Boolean).join(' ')}
        rotuloConfirmar={textos?.usar}
        rotuloCancelar={textos?.manter}
        destrutivo={false}
        aoConfirmar={() => {
          if (pergunta) alterarVarios(Object.fromEntries(pergunta.campos.map((c) => [`identidade.${c}`, pergunta.sugestoes[c]])), { imediato: true });
          setPergunta(null);
        }}
      />
    </div>
  );
}

interface PropsBloco {
  campo: string;
  titulo: string;
  /** Sem a descricao, o bloco nao mostra titulo nem descricao (a etapa ja os traz no cartao); o titulo so nomeia a secao para leitor de tela. */
  descricao?: string;
  introSugestoes: string;
  modelos: ModeloComportamento[];
  comOutro?: boolean;
  linhas: number;
  placeholder: string;
  ajuda: string;
  rotuloObjeto: string;
}

/**
 * Bloco de texto livre com pontos de partida: titulo, botoes de modelo, campo e confirmacao antes de trocar texto existente.
 * Com o campo vazio, a lista de modelos fica à vista. Se o campo já chega com texto (ao carregar ou ao trocar de etapa), ou logo depois
 * de aplicar um modelo, ela fica recolhida atrás de um botão: o cliente já tem o ponto de partida e não precisa ver a escolha de novo.
 * Digitar no campo vazio não recolhe nada, para a tela não se mexer enquanto a pessoa escreve.
 */
function BlocoComModelos({ campo, titulo, descricao, introSugestoes, modelos, comOutro, linhas, placeholder, ajuda, rotuloObjeto }: PropsBloco) {
  const { config, alterar, limite } = useEditor();
  const modo = useApresentacao(campo);
  const [aviso, setAviso] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState<ModeloComportamento | 'outro' | null>(null);
  const atual = String(lerCampo(config, campo) ?? '');
  const temTexto = atual.trim() !== '';
  // `livre`: a lista à vista, sem o botão. `recolhida` e `aberta`: atrás do botão.
  const [lista, setLista] = useState<'livre' | 'recolhida' | 'aberta'>(temTexto ? 'recolhida' : 'livre');
  const area = useRef<HTMLDivElement>(null);
  const controle = useRef<HTMLButtonElement>(null);
  if (modo === 'oculto') return null;
  // Campo esvaziado: a lista volta a ficar à vista.
  if (!temTexto && lista !== 'livre') setLista('livre');
  const listaVisivel = lista !== 'recolhida';
  const max = limite(campo);
  const idIntro = `sugestoes-${campo.replace('.', '-')}`;
  const idLista = `${idIntro}-lista`;
  const aplicar = (m: ModeloComportamento) => {
    if (max && m.texto.trim().length > max) {
      setAviso(`O modelo "${m.rotulo}" tem ${m.texto.trim().length} caracteres e o limite deste campo é ${max}. Nada foi alterado: escreva o seu texto ou peça à Upp para aumentar o limite.`);
      return;
    }
    setAviso(null);
    alterar(campo, m.texto, { imediato: true });
    // A lista se recolhe e leva junto o botão clicado: o foco vai para o controle que ficou no lugar dela.
    setLista('recolhida');
    setTimeout(() => controle.current?.focus(), 150);
  };
  const limparEFocar = () => {
    setAviso(null);
    alterar(campo, '', { imediato: true });
    setTimeout(() => area.current?.querySelector('textarea')?.focus(), 150);
  };
  return (
    <section className="u-agente-grupo u-agente-bloco" aria-label={titulo}>
      {descricao && (
        <>
          <h3 className="u-agente-grupo__titulo">{titulo}</h3>
          <p className="u-agente-grupo__desc">{descricao}</p>
        </>
      )}
      {modo === 'edicao' && (
        <div>
          {lista !== 'livre' && (
            <Botao ref={controle} variante="ghost" tamanho="sm" icone={listaVisivel ? 'chevron-baixo' : 'chevron-direita'} aria-expanded={listaVisivel} aria-controls={idLista} onClick={() => setLista(listaVisivel ? 'recolhida' : 'aberta')}>
              {TROCAR_POR_MODELO}
            </Botao>
          )}
          <div id={idLista} hidden={!listaVisivel}>
            {listaVisivel && (
              <div className="u-agente-sugestoes" role="group" aria-labelledby={idIntro}>
                <p id={idIntro} className="u-help">
                  {introSugestoes}
                </p>
                <div className="u-agente-sugestoes__lista">
                  {modelos.map((m) => (
                    <Botao key={m.id} variante="outline-primary" tamanho="sm" icone="mais" onClick={() => (temTexto ? setEscolhido(m) : aplicar(m))}>
                      {m.rotulo}
                    </Botao>
                  ))}
                  {comOutro && (
                    <Botao variante="outline-primary" tamanho="sm" icone="editar" onClick={() => (temTexto ? setEscolhido('outro') : limparEFocar())}>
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
          </div>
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

/** Transferir ligada sem instrução: o aviso também aparece onde a instrução se escreve (PROPOSTA de texto, aguarda aprovação do João). */
function AvisoTransferirSemInstrucao() {
  const { config } = useEditor();
  const modo = useApresentacao('comportamento.descricao');
  const ativas = config.habilidades?.ativas ?? [];
  const ligadas = HABILIDADES_DE_TRANSFERIR.filter((h) => ativas.includes(h));
  if (modo !== 'edicao' || ligadas.length === 0 || instrucoesFalamDeTransferir(config)) return null;
  const nomes = ligadas.map((h) => `"${NOME_HABILIDADE_ACAO[h]}"`).join(' e ');
  return (
    <Alerta tom="warning" titulo="Diga aqui quando transferir">
      {ligadas.length === 1 ? `A habilidade ${nomes} está ligada` : `As habilidades ${nomes} estão ligadas`}, mas as instruções ainda não dizem quando usá-{ligadas.length === 1 ? "la" : "las"}. Sem isso, o agente não transfere. Ex.: &quot;Se o contato pedir orçamento, transfira para a equipe Comercial.&quot;
    </Alerta>
  );
}

export function EtapaComportamento() {
  return (
    <div className="u-agente-etapa">
      <AvisoTransferirSemInstrucao />
      <BlocoComModelos
        campo="comportamento.descricao"
        titulo="Comportamento"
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
