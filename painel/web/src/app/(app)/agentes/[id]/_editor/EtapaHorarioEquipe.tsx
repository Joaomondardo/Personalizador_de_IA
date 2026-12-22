'use client';

import { useState } from 'react';
import { Alerta, AreaTexto, Botao, CaixaSelecao, Campo, Modal, ModalConfirmacao } from '@/componentes';
import type { FaixaEquipe } from '../../../../_api/agentes';
import { SeletorHora } from '../../../../_componentes/dados-empresa/SeletorHora';
import { TEXTOS_HORARIO as T } from '../../../../_componentes/dados-empresa/textos';
import { Grupo } from './Campos';
import { useEditor } from './contexto';
import { copiarFaixas, DIAS_DA_EQUIPE, FAIXA_PADRAO, proximaFaixa } from './horario-equipe';
import { LIMITE_MENSAGEM_FORA, NOME_DIA_EQUIPE } from './vocabulario';

// Textos da etapa nova (PASSO 2; vêm do rascunho da Upp), aprovados pelo João em 21/12.
const TEXTO_SUGESTAO_FORA = 'Nossa equipe está fora do horário agora e volta a atender no próximo expediente. Enquanto isso, sigo por aqui para ajudar no que der.';

// "Usar o texto sugerido" veio no pedido do João de 22/12. O resto: Aprovado pelo João em 22/12, 08h58 (textos-para-aprovar.md, seção 34).
const TEXTOS_SUGESTAO = {
  usar: 'Usar o texto sugerido',
  titulo: 'Trocar o seu texto pelo sugerido?',
  aviso: 'O texto que você escreveu será trocado por este:',
  confirmar: 'Trocar o texto',
} as const;
const COPIAR_TEXTO = 'Escolha os dias que vão ficar com o mesmo horário. O horário que eles têm hoje será trocado.';

/**
 * Etapa "Horário da equipe". Dois horários independentes: o da empresa (Sobre a empresa) só informa quando ela funciona; este, por agente,
 * guia a transferência. O agente responde 24 horas por dia; fora deste horário ele avisa o cliente antes de passar a conversa.
 * Fuso de Brasília, sem feriados. Faixas que se sobrepõem ou se encostam são juntadas ao salvar (a API devolve o resultado e o aviso).
 */
export function EtapaHorarioEquipe() {
  const { agente, config, alterar, podeEditar, errosCampo, pendenciaDoCampo, diasComFaixasJuntadas } = useEditor();
  const faixas: FaixaEquipe[] = config.horarios?.faixas ?? [];
  const mensagem = config.horarios?.mensagemFora ?? '';
  const erroFaixas = errosCampo['horarios.faixas'] ?? pendenciaDoCampo('horarios.faixas');
  const erroMensagem = errosCampo['horarios.mensagemFora'];

  const gravar = (novas: FaixaEquipe[]) => alterar('horarios.faixas', novas, { imediato: true });
  const mudar = (alvo: FaixaEquipe, campo: 'inicio' | 'fim', hora: string) => gravar(faixas.map((f) => (f === alvo ? { ...f, [campo]: hora } : f)));
  const [copiando, setCopiando] = useState<{ dia: number; nome: string } | null>(null);
  const [destinos, setDestinos] = useState<number[]>([]);
  const [erroCopiar, setErroCopiar] = useState<string | null>(null);
  const [trocandoTexto, setTrocandoTexto] = useState(false);

  function abrirCopia(dia: { dia: number; nome: string }) {
    setCopiando(dia);
    setDestinos([]);
    setErroCopiar(null);
  }
  function confirmarCopia() {
    if (!copiando) return;
    if (destinos.length === 0) return setErroCopiar(T.copiarNenhum);
    gravar(copiarFaixas(faixas, copiando.dia, destinos));
    setCopiando(null);
  }
  const usarSugestao = () => {
    alterar('horarios.mensagemFora', TEXTO_SUGESTAO_FORA);
    setTrocandoTexto(false);
  };
  const ordenadas = (dia: number) => faixas.filter((f) => f.dia === dia).sort((a, b) => a.inicio.localeCompare(b.inicio));

  return (
    <div className="u-agente-etapa">
      <Grupo
        titulo="Dias e horários de atendimento da equipe"
        descricao="O agente responde a qualquer hora. Este horário só diz quando a sua equipe está disponível para assumir a conversa. Horário de Brasília, sem feriados. Para atender além da meia-noite, cadastre o fim do dia até 24:00 e o começo do dia seguinte."
      >
        <Alerta tom="info" titulo="Este horário não é o da empresa">
          O horário de funcionamento da empresa, em &quot;Sobre a empresa&quot;, só serve para o agente informar quando vocês abrem. Para decidir se pode transferir, vale só o horário da equipe daqui.
        </Alerta>
        {erroFaixas && (
          <p className="u-error" role="alert">
            {erroFaixas}
          </p>
        )}
        {diasComFaixasJuntadas.length > 0 && (
          <Alerta tom="warning" titulo="Juntamos faixas que se encontravam">
            {diasComFaixasJuntadas.map((d) => NOME_DIA_EQUIPE[d]).join(', ')}: faixas que se sobrepunham ou se encostavam viraram uma só.
          </Alerta>
        )}
        {podeEditar && faixas.length === 0 && (
          <div className="u-horario__vazio">
            {/* Texto do caso em que o objetivo dispensa o horário, aprovado pelo João em 21/12. */}
            <p>{agente.horarioEquipeObrigatorio !== false ? 'Nenhum horário cadastrado. Sem ele, o agente não pode ser publicado.' : 'Nenhum horário cadastrado. Com este objetivo, ele não é obrigatório.'}</p>
            <Botao
              variante="secondary"
              tamanho="sm"
              icone="relogio"
              onClick={() => gravar([1, 2, 3, 4, 5].map((dia) => ({ dia, ...FAIXA_PADRAO })))}
            >
              Usar segunda a sexta, das 08:00 às 18:00
            </Botao>
          </div>
        )}
        <ul className="u-horario__dias">
          {DIAS_DA_EQUIPE.map(({ dia, nome }) => {
            const doDia = ordenadas(dia);
            return (
              <li key={dia} className="u-horario__dia" data-dia={dia}>
                <span className="u-horario__dia-nome">{nome}</span>
                <div className="u-horario__dia-corpo">
                  {doDia.length === 0 && <span className="u-horario__dia-texto">Sem atendimento</span>}
                  <div className="u-horario__periodos">
                    {doDia.map((f, k) => (
                      <div key={faixas.indexOf(f)} className="u-horario__periodo">
                        {podeEditar ? (
                          <div className="u-horario__periodo-linha">
                            <SeletorHora tipo="inicio" valor={f.inicio} rotulo={`${nome}, faixa ${k + 1}, início`} aoMudar={(h) => mudar(f, 'inicio', h)} />
                            <span>às</span>
                            <SeletorHora tipo="fim" valor={f.fim} rotulo={`${nome}, faixa ${k + 1}, fim`} aoMudar={(h) => mudar(f, 'fim', h)} />
                            <Botao soIcone variante="ghost" tamanho="sm" icone="x" aria-label={`Remover a faixa ${k + 1} de ${nome}`} onClick={() => gravar(faixas.filter((x) => x !== f))} />
                          </div>
                        ) : (
                          <span className="u-horario__dia-texto">
                            {f.inicio} às {f.fim}
                          </span>
                        )}
                      </div>
                    ))}
                    {podeEditar && (
                      <div className="u-row">
                        <Botao variante="ghost" tamanho="sm" icone="mais" aria-label={`Adicionar faixa: ${nome}`} onClick={() => gravar([...faixas, { dia, ...proximaFaixa(doDia) }])}>
                          Adicionar faixa
                        </Botao>
                        {doDia.length > 0 && (
                          <Botao variante="ghost" tamanho="sm" icone="copiar" aria-label={`${T.copiar}: ${nome}`} onClick={() => abrirCopia({ dia, nome })}>
                            {T.copiar}
                          </Botao>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </Grupo>

      <Grupo titulo="Fora do horário da equipe" descricao="Orientação opcional sobre o que o agente diz quando alguém pede para falar com a equipe e ela não está atendendo. É uma orientação para o agente, não um texto enviado palavra por palavra.">
        <Campo rotulo="Orientação para fora do horário" erro={erroMensagem} contador={{ atual: mensagem.trim().length, max: LIMITE_MENSAGEM_FORA }} ajuda={`Sugestão: ${TEXTO_SUGESTAO_FORA}`}>
          <AreaTexto
            value={mensagem}
            rows={3}
            readOnly={!podeEditar}
            placeholder={TEXTO_SUGESTAO_FORA}
            onChange={(e) => alterar('horarios.mensagemFora', e.target.value)}
          />
        </Campo>
        {podeEditar && mensagem.trim() !== TEXTO_SUGESTAO_FORA && (
          <div>
            <Botao variante="secondary" tamanho="sm" onClick={() => (mensagem.trim() ? setTrocandoTexto(true) : usarSugestao())}>
              {TEXTOS_SUGESTAO.usar}
            </Botao>
          </div>
        )}
      </Grupo>

      <Modal
        aberto={copiando !== null}
        aoFechar={() => setCopiando(null)}
        titulo={T.copiarTitulo(copiando?.nome ?? '')}
        descricao={COPIAR_TEXTO}
        tamanho="sm"
        rodape={
          <>
            <Botao variante="secondary" onClick={() => setCopiando(null)}>
              Cancelar
            </Botao>
            <Botao onClick={confirmarCopia}>{T.copiarConfirmar}</Botao>
          </>
        }
      >
        <div className="u-stack">
          {DIAS_DA_EQUIPE.filter((d) => d.dia !== copiando?.dia).map(({ dia, nome }) => (
            <CaixaSelecao
              key={dia}
              rotulo={nome}
              checked={destinos.includes(dia)}
              onChange={(e) => {
                setErroCopiar(null);
                setDestinos((d) => (e.target.checked ? [...d, dia] : d.filter((x) => x !== dia)));
              }}
            />
          ))}
          {erroCopiar && (
            <p className="u-error" role="alert">
              {erroCopiar}
            </p>
          )}
        </div>
      </Modal>
      <ModalConfirmacao
        aberto={trocandoTexto}
        aoFechar={() => setTrocandoTexto(false)}
        aoConfirmar={usarSugestao}
        titulo={TEXTOS_SUGESTAO.titulo}
        descricao={`${TEXTOS_SUGESTAO.aviso} “${TEXTO_SUGESTAO_FORA}”`}
        rotuloConfirmar={TEXTOS_SUGESTAO.confirmar}
      />
    </div>
  );
}
