'use client';

import { useState } from 'react';
import { Alerta, Alternador, Botao, Modal } from '@/componentes';
import { CampoLista, Grupo, useApresentacao } from './Campos';
import { useEditor } from './contexto';
import { HABILIDADES_DE_TRANSFERIR, NOME_HABILIDADE_ACAO, transferirSemInstrucao } from './acoes';
import { ehGestor } from './esteira';

function Conduta() {
  const { config, alterar, catalogoConduta } = useEditor();
  const modo = useApresentacao('regras.conduta');
  if (modo === 'oculto' || catalogoConduta.length === 0) return null;
  // Sem valor salvo, todas as regras do catalogo comecam ligadas.
  const ligadas = config.regras?.conduta ?? catalogoConduta.map((r) => r.id);
  const editavel = modo === 'edicao';
  return (
    <Grupo titulo="Regras de conduta" descricao={editavel ? 'Ligue ou desligue as regras que o agente deve seguir em toda conversa.' : 'As regras que o agente segue em toda conversa. Você não pode alterá-las.'}>
      <ul className="u-agente-habilidades">
        {catalogoConduta.map((r) => {
          const ligada = ligadas.includes(r.id);
          return (
            <li key={r.id} className="u-agente-habilidade">
              <Alternador
                marcado={ligada}
                desabilitado={!editavel}
                aoMudar={(v) => alterar('regras.conduta', catalogoConduta.map((x) => x.id).filter((id) => (id === r.id ? v : ligadas.includes(id))), { imediato: true })}
                rotulo={r.texto}
              />
            </li>
          );
        })}
      </ul>
    </Grupo>
  );
}

/**
 * Transferir ligada sem instrução: o aviso também aparece onde a instrução se escreve (texto aprovado pelo João em 19/12).
 * Só quando nem o "quando usar" do catálogo nem o cliente dizem quando transferir; um tema a evitar também conta (João, 22/12).
 */
function AvisoTransferirSemInstrucao() {
  const { config, agente } = useEditor();
  const modo = useApresentacao('regras.cliente');
  const ligadas = transferirSemInstrucao(config, agente.perfil.quandoUsar);
  if (modo !== 'edicao' || ligadas.length === 0) return null;
  const nomes = ligadas.map((h) => `"${NOME_HABILIDADE_ACAO[h]}"`).join(' e ');
  return (
    <Alerta tom="warning" titulo="Diga aqui quando transferir">
      {ligadas.length === 1 ? `A habilidade ${nomes} está ligada` : `As habilidades ${nomes} estão ligadas`}, mas as instruções ainda não dizem quando usá-{ligadas.length === 1 ? 'la' : 'las'}. Sem isso, o agente não transfere. Ex.: &quot;Se o contato pedir orçamento, transfira para a equipe Comercial.&quot;
    </Alerta>
  );
}

/**
 * "Temas a evitar" (Respostas padrão, Passo 2, 21/12/2026). Só dá para cadastrar com a transferência liberada: permitida pelo catálogo
 * (a habilidade aparece no perfil) e ligada no agente. Os itens já salvos continuam editáveis com a transferência desligada; quem avisa que
 * falta ligar é a pendência TEMAS_SEM_TRANSFERENCIA. Textos aprovados pelo João em 21/12 (docs/rascunhos/textos-para-aprovacao-upp-parte-3.md, 1.3 e 1.4).
 */
function TemasEvitar() {
  const { config, agente } = useEditor();
  const modo = useApresentacao('regras.temasEvitar');
  // Os Gestores conversam com a própria empresa e não transferem: o campo não se aplica (João, 22/12).
  if (modo === 'oculto' || ehGestor(agente.perfil)) return null;
  const ativas = config.habilidades?.ativas ?? [];
  const permitidas = HABILIDADES_DE_TRANSFERIR.filter((h) => agente.perfil.habilidades[h] !== undefined);
  const ligadas = permitidas.filter((h) => ativas.includes(h));
  const liberada = ligadas.length > 0;
  const destinos = ligadas.flatMap((h) => ((config.habilidades?.acoes?.[h]?.destinos as Array<{ nome?: string }> | undefined) ?? []).map((d) => d.nome ?? '').filter(Boolean));
  const ajuda = (
    <>
      Assuntos que o agente não responde. Quando o contato falar deles, o agente passa o atendimento para uma pessoa da sua equipe.
      {liberada && destinos.length > 0 && <> Esses assuntos vão para: {destinos.join(', ')}.</>}
    </>
  );
  const semTransferencia =
    permitidas.length === 0
      ? 'Este agente não passa atendimentos para a sua equipe, então não dá para cadastrar temas a evitar. Para isso, fale com a Upp.'
      : 'Ligue a transferência de atendimento em Habilidades para cadastrar temas a evitar.';
  return <CampoLista campo="regras.temasEvitar" rotuloItem="Tema" rotuloAdicionar="Adicionar tema" placeholderItem="Ex.: negociação de dívida" ajuda={ajuda} semAdicionar={!liberada} aviso={semTransferencia} />;
}

export function EtapaRegras() {
  const { agente } = useEditor();
  const [aberto, setAberto] = useState(false);
  const fixas = agente.perfil.regrasVisiveis;
  return (
    <div className="u-agente-etapa">
      <Conduta />
      <div className="u-stack">
        <AvisoTransferirSemInstrucao />
        <CampoLista campo="regras.cliente" rotuloItem="Regra" rotuloAdicionar="Adicionar regra" placeholderItem="Ex.: nunca prometa prazo de entrega" ajuda="Regras extras da sua empresa. Elas não substituem as regras fixas da Upp." />
        <TemasEvitar />
        {/* Texto aprovado pelo João em 21/12 (parte 3, 1.5): "sempre mencionar" vale quando o assunto da conversa for relacionado (a P8 não fechou isso). */}
        <CampoLista campo="regras.informacoesMencionar" rotuloItem="Informação" rotuloAdicionar="Adicionar informação" placeholderItem="Ex.: frete grátis para compras acima de R$ 200" ajuda="Informações que o agente cita quando o assunto da conversa tiver relação com elas. Ele não repete isso em toda resposta." />
        {fixas.length > 0 && (
          <div>
            <Botao variante="ghost" tamanho="sm" icone="info" onClick={() => setAberto(true)}>
              Regras já implementadas no agente
            </Botao>
          </div>
        )}
      </div>
      <Modal
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Regras já implementadas no agente"
        descricao="A Upp definiu estas regras para todos os agentes deste perfil. Elas valem sempre e você não precisa repeti-las."
        tamanho="md"
        rodape={<Botao variante="secondary" onClick={() => setAberto(false)} data-foco-inicial>Fechar</Botao>}
      >
        <ul className="u-agente-lista-leitura">
          {fixas.map((r) => (
            <li key={r.id}>{r.texto}</li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
