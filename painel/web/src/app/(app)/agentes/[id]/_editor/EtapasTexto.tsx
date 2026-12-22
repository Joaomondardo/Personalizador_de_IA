'use client';

import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { BloqueadoPelaUpp, Botao, CartaoRadio, GrupoRadio, ModalConfirmacao, Segmentado } from '@/componentes';
import { CampoTexto, ValorLeitura, useApresentacao } from './Campos';
import { nomeLimpo, ROTULO_CAMPO, lerCampo } from './vocabulario';
import { useEditor } from './contexto';
import { comOsNomes, inserirMarcador } from './marcadores';
import {
  AJUDA_MARCADORES, AVISO_SAUDACAO_VAZIA, INSERIR_NOME_DA_EMPRESA, INSERIR_NOME_DO_AGENTE, NAO_CABE, NOME_VAZIO, NOTA_PREVIA, PERGUNTA_EXEMPLO_TOM,
  PERGUNTA_TROCA_TOM, TITULO_EXEMPLO_TOM, TITULO_PREVIA, VOLTAR_A_SUGESTAO,
} from './textos-tom-identidade';
import { LIMITE_FIXO_TEXTO, trocarTom, type CampoTroca } from './troca-tom';
import { HABILIDADES_DE_TRANSFERIR, NOME_HABILIDADE_ACAO, instrucoesFalamDeTransferir } from './acoes';

const TOM_PADRAO = 'proximo';

/**
 * Tom e identidade numa etapa só (E4.2; João, 22/12), nesta ordem: tom, saudação, encerramento e assinar, com a prévia no fim. O nome do agente é do
 * passo 1, "Quem é o agente" (G4, 21/12).
 */
export function EtapaIdentidade() {
  return (
    <div className="u-agente-etapa">
      <EscolhaDoTom />
      <CampoComSugestao campo="identidade.saudacao" chave="saudacao" obrigatorio />
      <CampoComSugestao campo="identidade.encerramento" chave="encerramento" />
      <Assinar />
      <PreviaDasMensagens />
    </div>
  );
}

/**
 * "Assinar a conversa". Os Gestores conversam com a própria empresa e não têm este campo; o que já estava ligado aparece para a pessoa desligar, e só
 * some quando ela sai da etapa.
 */
function Assinar() {
  const { agente, config, alterar } = useEditor();
  const modo = useApresentacao('identidade.assinar');
  const ligado = config.identidade?.assinar === true;
  const [estavaLigado, setEstavaLigado] = useState(ligado);
  if (ligado && !estavaLigado) setEstavaLigado(true);
  if (modo === 'oculto' || (agente.conversaComGestor && !estavaLigado)) return null;
  const rotulo = ROTULO_CAMPO['identidade.assinar'];
  const texto = ligado ? 'Sim' : 'Não';
  if (modo === 'bloqueado') return <BloqueadoPelaUpp rotulo={rotulo} valor={texto} />;
  if (modo === 'leitura') return <ValorLeitura rotulo={rotulo} valor={texto} />;
  return (
    <div className="u-field">
      <span className="u-label">{rotulo}</span>
      <Segmentado
        rotulo={rotulo}
        valor={ligado ? 'sim' : 'nao'}
        aoMudar={(v) => alterar('identidade.assinar', v === 'sim', { imediato: true })}
        opcoes={[
          { valor: 'sim', rotulo: 'Sim' },
          { valor: 'nao', rotulo: 'Não' },
        ]}
      />
    </div>
  );
}

/**
 * Como a saudação e o encerramento ficam com os nomes no lugar dos marcadores e, com "Assinar" ligado, a assinatura como o sistema a escreve. Montada na
 * tela, sem chamar a IA. Sem `aria-live`: muda a cada tecla. O campo que a pessoa não vê também não aparece aqui.
 */
function PreviaDasMensagens() {
  const { config, nomeDaEmpresa } = useEditor();
  const mostraSaudacao = useApresentacao('identidade.saudacao') !== 'oculto';
  const mostraEncerramento = useApresentacao('identidade.encerramento') !== 'oculto';
  const mostraAssinatura = useApresentacao('identidade.assinar') !== 'oculto';
  if (!mostraSaudacao && !mostraEncerramento) return null;
  const { nome = '', assinar, saudacao = '', encerramento = '' } = config.identidade ?? {};
  const nomeDoAgente = nomeLimpo(nome) || NOME_VAZIO;
  const mensagens = [mostraSaudacao ? saudacao : '', mostraEncerramento ? encerramento : ''].filter((t) => t.trim() !== '');
  if (mensagens.length === 0) return null;
  return (
    <section className="u-agente-exemplo" aria-label={TITULO_PREVIA}>
      <p className="u-agente-exemplo__titulo">{TITULO_PREVIA}</p>
      {mensagens.map((texto, i) => (
        <p key={i} className="u-agente-previa__balao">
          {mostraAssinatura && assinar === true && (
            <>
              <b>*{nomeDoAgente}:*</b>
              {'\n'}
            </>
          )}
          {comOsNomes(texto.trim(), nomeDoAgente, nomeDaEmpresa)}
        </p>
      ))}
      <p className="u-help">{NOTA_PREVIA}</p>
    </section>
  );
}

/**
 * Saudação ou encerramento (SAU-5): já vem com a sugestão do tom, com os marcadores {{nome}} e {{empresa}}; botões que põem o marcador no cursor, ajuda dos
 * marcadores, contador de 150 caracteres contado como a API conta e "voltar à sugestão" quando o texto difere da sugestão do tom atual (se houver uma).
 */
function CampoComSugestao({ campo, chave, obrigatorio }: { campo: string; chave: CampoTroca; obrigatorio?: boolean }) {
  const { config, alterar, catalogoTons } = useEditor();
  const modo = useApresentacao(campo);
  const area = useRef<HTMLTextAreaElement>(null);
  /** A pessoa já escolheu um lugar no campo (clicou ou usou uma tecla)? Só passar com Tab não conta: o navegador põe o cursor no começo. Sem escolha, o marcador entra no fim. */
  const escolheuLugar = useRef(false);
  const cursor = useRef<number | null>(null);
  const [naoCoube, setNaoCoube] = useState(false);
  const valor = String(lerCampo(config, campo) ?? '');
  // O texto novo só chega à área depois do render: aí o cursor vai para depois do marcador.
  const levarOCursor = () => {
    if (cursor.current === null) return;
    area.current?.focus();
    area.current?.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  };
  useLayoutEffect(levarOCursor, [valor]);
  useEffect(() => setNaoCoube(false), [valor]);
  if (modo === 'oculto') return null;
  const sugestao = catalogoTons.find((t) => t.chave === (config.tom?.preset ?? TOM_PADRAO))?.[chave];
  const nomeCampo = chave === 'saudacao' ? 'saudação' : 'encerramento';
  const limite = LIMITE_FIXO_TEXTO[campo]!;
  const aoMexer = (e: SyntheticEvent) => { if (e.target === (area.current as EventTarget | null)) escolheuLugar.current = true; };
  const inserir = (marcador: string) => {
    const r = inserirMarcador(valor, marcador, escolheuLugar.current && area.current ? { inicio: area.current.selectionStart, fim: area.current.selectionEnd } : null, limite);
    setNaoCoube(r === null);
    if (!r) return;
    cursor.current = r.cursor;
    if (r.texto === valor) levarOCursor();
    else alterar(campo, r.texto);
  };
  return (
    <div className="u-agente-campo-sugestao" onPointerDown={aoMexer} onKeyDown={(e) => { if (e.key !== 'Tab' && e.key !== 'Shift') aoMexer(e); }} onInput={aoMexer}>
      <CampoTexto campo={campo} multilinha linhas={2} refArea={area} obrigatorio={obrigatorio} ajuda={AJUDA_MARCADORES} aviso={chave === 'saudacao' && valor.trim() === '' ? AVISO_SAUDACAO_VAZIA : undefined} />
      {modo === 'edicao' && (
        <div className="u-agente-campo-sugestao__botoes">
          {[
            [INSERIR_NOME_DO_AGENTE, '{{nome}}'],
            [INSERIR_NOME_DA_EMPRESA, '{{empresa}}'],
          ].map(([rotulo, marcador]) => (
            <Botao key={marcador} variante="outline-primary" tamanho="sm" aria-label={`${rotulo} (${nomeCampo})`} onClick={() => inserir(marcador!)}>
              {rotulo}
            </Botao>
          ))}
          {sugestao && valor.trim() !== sugestao && (
            <Botao variante="outline-primary" tamanho="sm" icone="recarregar" aria-label={`${VOLTAR_A_SUGESTAO} (${nomeCampo})`} onClick={() => alterar(campo, sugestao, { imediato: true })}>
              {VOLTAR_A_SUGESTAO}
            </Botao>
          )}
          <p className="u-agente-campo-sugestao__aviso" role="status">{naoCoube ? NAO_CABE(limite) : ''}</p>
        </div>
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

function EscolhaDoTom() {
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
    <>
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
    </>
  );
}
