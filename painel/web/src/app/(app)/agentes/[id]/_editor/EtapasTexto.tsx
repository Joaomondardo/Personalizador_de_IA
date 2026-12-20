'use client';

import { useState } from 'react';
import { BloqueadoPelaUpp, Botao, CartaoRadio, GrupoRadio, ModalConfirmacao, Segmentado } from '@/componentes';
import { CampoTexto, ValorLeitura, useApresentacao } from './Campos';
import { nomeLimpo, nomeTemCaracteresRemovidos, ROTULO_CAMPO, lerCampo } from './vocabulario';
import { useEditor } from './contexto';
import { AJUDA_MARCADORES, AVISO_SAUDACAO_VAZIA, PERGUNTA_EXEMPLO_TOM, PERGUNTA_TROCA_TOM, TITULO_EXEMPLO_TOM, VOLTAR_A_SUGESTAO } from './textos-tom-identidade';
import { trocarTom, type CampoTroca } from './troca-tom';
import { HABILIDADES_DE_TRANSFERIR, NOME_HABILIDADE_ACAO, instrucoesFalamDeTransferir } from './acoes';

const TOM_PADRAO = 'proximo';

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
          placeholder="Ex.: Bia" // PROPOSTA (texto para a Upp)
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
