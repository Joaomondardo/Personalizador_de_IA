'use client';

import { useEffect, useRef, useState } from 'react';
import { Botao, type TamanhoBotao, type VarianteBotao } from './Botao';
import { useToast } from './Toast';

interface Props {
  valor: string;
  /** Texto do botao. Padrao "Copiar". */
  rotulo?: string;
  /** Mensagem do toast ao copiar. */
  mensagem?: string;
  variante?: VarianteBotao;
  tamanho?: TamanhoBotao;
}

/** Copia para a area de transferencia; o rotulo vira "Copiado" por 2 segundos e um toast confirma. */
export function BotaoCopiar({ valor, rotulo = 'Copiar', mensagem = 'Copiado para a área de transferência.', variante = 'outline-primary', tamanho = 'sm' }: Props) {
  const toast = useToast();
  const [copiado, setCopiado] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
    } catch {
      // Sem permissao de clipboard (http, iframe): seleciona via textarea temporario.
      const t = document.createElement('textarea');
      t.value = valor;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(t);
      if (!ok) {
        toast.erro('Não foi possível copiar. Selecione o texto e copie manualmente.');
        return;
      }
    }
    setCopiado(true);
    toast.sucesso(mensagem);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <Botao variante={variante} tamanho={tamanho} icone={copiado ? 'check' : 'copiar'} onClick={copiar}>
      {copiado ? 'Copiado' : rotulo}
    </Botao>
  );
}

/** Valor em caixa de texto fixa (segredo, link) com o botao Copiar ao lado. */
export function ValorCopiavel({ valor, rotuloAcessivel, ...resto }: Props & { rotuloAcessivel?: string }) {
  return (
    <div className="u-copiavel">
      <div className="u-copiavel__valor" role="textbox" aria-readonly="true" aria-label={rotuloAcessivel}>
        {valor}
      </div>
      <BotaoCopiar valor={valor} {...resto} />
    </div>
  );
}
