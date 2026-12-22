'use client';

import { forwardRef } from 'react';
import { Alerta, Botao, LinkTexto } from '@/componentes';
import type { ItemAviso } from './esteira';

/**
 * Aviso "Estou ciente" (esteira por agente, seção 1.4; textos aprovados pelo João em 21/12): aparece no fim da etapa quando a pessoa tenta
 * continuar com um campo recomendado vazio. Lista "Campo: risco"; o botão libera o "Próxima etapa". Cada campo preenchido sai da lista.
 */
export const AvisoEstouCiente = forwardRef<HTMLDivElement, { itens: ItemAviso[]; aoCiente: () => void }>(function AvisoEstouCiente({ itens, aoCiente }, ref) {
  if (itens.length === 0) return null;
  const links = [...new Map(itens.filter((i) => i.link).map((i) => [i.link!.href, i.link!])).values()];
  // Nas habilidades o que resolve é ligar a ação; nas outras etapas, preencher o campo.
  const acoes = itens.every((i) => i.etapa === 'habilidades');
  const um = itens.length === 1;
  const comoResolver = acoes ? (um ? 'Ou ligue a ação.' : 'Ou ligue as ações. Cada uma que você liga sai do aviso.') : um ? 'Ou preencha o campo.' : 'Ou preencha os campos. Cada um que você preenche sai do aviso.';
  return (
    <div ref={ref} tabIndex={-1} className="u-esteira-aviso">
      <Alerta
        tom="warning"
        acao={
          <div className="u-esteira-aviso__acoes">
            <Botao variante="outline-primary" tamanho="sm" onClick={aoCiente}>
              Estou ciente
            </Botao>
            <span className="u-apoio">{comoResolver}</span>
            {links.map((l) => (
              <LinkTexto key={l.href} href={l.href}>
                {l.rotulo}
              </LinkTexto>
            ))}
          </div>
        }
      >
        <p>Antes de continuar, veja o que pode acontecer com o atendimento:</p>
        <ul className="u-agente-resumo__lista">
          {itens.map((i) => (
            <li key={i.chave}>
              {/* Pergunta já termina em "?": sem os dois-pontos depois. */}
              <strong>{/[?!.:]$/.test(i.rotulo) ? i.rotulo : `${i.rotulo}:`}</strong> {i.risco}
            </li>
          ))}
        </ul>
      </Alerta>
    </div>
  );
});
