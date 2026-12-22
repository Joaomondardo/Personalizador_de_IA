'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Campo, Entrada, Icone } from '@/componentes';
import type { FaixaEquipe } from '../../../../_api/agentes';
import { equipeDentroDoHorario } from '../_editor/horario-equipe';
import { validarContato } from './simulacao';

export interface ValoresSimulacao {
  nome: string;
  telefone: string;
  /** Horário simulado, "AAAA-MM-DDTHH:MM" em Brasília. Vazio = relógio real. */
  agora: string;
}

interface Props {
  valores: ValoresSimulacao;
  aoMudar: (v: ValoresSimulacao) => void;
  /** Os valores atuais diferem dos usados na ultima mensagem. */
  alterado: boolean;
  desabilitado?: boolean;
  /** Muda a cada mensagem enviada: a area recolhe para devolver espaco a conversa. */
  recolherQuando?: number;
  /** Faixas do horário da equipe do rascunho: mostra se a equipe está dentro ou fora no horário do teste. */
  faixasEquipe?: FaixaEquipe[];
}

/** Erros do contato de teste; `PainelTeste` usa o mesmo calculo para travar o envio. */
export function errosDaSimulacao(v: ValoresSimulacao): { nome?: string; telefone?: string } {
  return validarContato(v.nome, v.telefone);
}

/** Area recolhivel "Simular situacao": contato de teste. Valem so para esta sessao de teste. */
export function SimularSituacao({ valores, aoMudar, alterado, desabilitado, recolherQuando, faixasEquipe = [] }: Props) {
  const [aberto, setAberto] = useState(false);
  const primeiraVez = useRef(true);
  useEffect(() => {
    if (primeiraVez.current) {
      primeiraVez.current = false;
      return;
    }
    setAberto(false);
  }, [recolherQuando]);
  const id = useId();
  const erros = errosDaSimulacao(valores);
  const temErro = Object.keys(erros).length > 0;
  const resumo = valores.nome.trim() ? `Contato: ${valores.nome.trim()}` : 'Contato de teste';
  // O horário simulado manda; sem ele vale o relógio real. A pessoa vê aqui o que o agente vai considerar (horário da equipe, não o da empresa).
  const momento = valores.agora ? new Date(`${valores.agora}:00-03:00`) : new Date();
  const equipeDentro = faixasEquipe.length > 0 && !Number.isNaN(momento.getTime()) ? equipeDentroDoHorario(faixasEquipe, momento) : null;
  const mudar = (parcial: Partial<ValoresSimulacao>) => aoMudar({ ...valores, ...parcial });

  return (
    <div className="u-simula">
      <button type="button" className="u-simula__gatilho" aria-expanded={aberto} aria-controls={`${id}-corpo`} onClick={() => setAberto((a) => !a)}>
        <Icone nome="faisca" />
        <span className="u-simula__titulo">Simular situação</span>
        <span className="u-simula__resumo">
          {resumo}
          {temErro && ' (há campos para corrigir)'}
        </span>
        <Icone nome={aberto ? 'chevron-cima' : 'chevron-baixo'} />
      </button>
      {aberto && (
        <div id={`${id}-corpo`} className="u-simula__corpo">
          <p className="u-teste__legenda">Estes valores valem só para esta sessão de teste e para as próximas mensagens que você enviar. Reiniciar a conversa volta ao padrão.</p>

          <fieldset className="u-simula__contato">
            <legend className="u-label">Contato de teste</legend>
            <div className="u-simula__linha">
              <Campo rotulo="Nome" erro={erros.nome} contador={{ atual: valores.nome.length, max: 80 }} semMargem>
                <Entrada value={valores.nome} disabled={desabilitado} autoComplete="off" onChange={(e) => mudar({ nome: e.target.value })} />
              </Campo>
              <Campo rotulo="Telefone" erro={erros.telefone} semMargem>
                <Entrada type="tel" inputMode="tel" value={valores.telefone} disabled={desabilitado} autoComplete="off" onChange={(e) => mudar({ telefone: e.target.value })} />
              </Campo>
            </div>
          </fieldset>

          {/* Textos do horário simulado e da situação da equipe (PASSO 2), aprovados pelo João em 21/12. */}
          <fieldset className="u-simula__contato">
            <legend className="u-label">Horário do teste</legend>
            <Campo rotulo="Testar como se fosse (horário de Brasília)" ajuda="Deixe vazio para usar o horário de agora." semMargem>
              <Entrada type="datetime-local" value={valores.agora} disabled={desabilitado} onChange={(e) => mudar({ agora: e.target.value })} />
            </Campo>
            <p className="u-teste__legenda" role="status" data-testid="situacao-equipe">
              {equipeDentro === null ? 'Horário da equipe: não cadastrado.' : equipeDentro ? 'Horário da equipe: dentro do horário. O agente pode transferir normalmente.' : 'Horário da equipe: fora do horário. O agente avisa antes de transferir.'}
            </p>
          </fieldset>

          {alterado && !temErro && (
            <p className="u-simula__aviso" role="status">
              <Icone nome="info" />
              Alterado. Vale a partir da próxima mensagem que você enviar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
