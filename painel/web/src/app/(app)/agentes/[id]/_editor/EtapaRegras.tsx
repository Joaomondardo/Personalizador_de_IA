'use client';

import { useState } from 'react';
import { Alternador, Botao, Modal } from '@/componentes';
import { CampoLista, Grupo, useApresentacao } from './Campos';
import { useEditor } from './contexto';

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

export function EtapaRegras() {
  const { agente } = useEditor();
  const [aberto, setAberto] = useState(false);
  const fixas = agente.perfil.regrasVisiveis;
  return (
    <div className="u-agente-etapa">
      <Conduta />
      <div className="u-stack">
        <CampoLista campo="regras.cliente" rotuloItem="Regra" rotuloAdicionar="Adicionar regra" placeholderItem="Ex.: nunca prometa prazo de entrega" ajuda="Regras extras da sua empresa. Elas não substituem as regras fixas da Upp." />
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
