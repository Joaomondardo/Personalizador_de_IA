import type { ComponentProps } from 'react';
import { Alerta, AreaTexto, useCampo } from '@/componentes';

/**
 * Aviso fixo acima do campo "motivo": o registro e permanente (livro imutavel e auditoria), entao nao pode guardar dado sensivel.
 * Fica visivel e e ligado ao campo por aria-describedby (ver AreaMotivo), sem role=alert: nao interrompe a leitura ao abrir o modal.
 */
export function AvisoMotivo({ id }: { id: string }) {
  return (
    <Alerta id={id} semAnuncio tom="warning" titulo="O motivo fica registrado para sempre">
      Ele aparece no histórico e na auditoria e não pode ser apagado nem corrigido depois. Escreva só o necessário (por exemplo, &quot;entrada na equipe de suporte&quot; ou &quot;saída da equipe&quot;). Não escreva dado sensível: saúde, motivo disciplinar, documento, telefone, e-mail ou qualquer dado pessoal.
    </Alerta>
  );
}

/** Area de texto do motivo: herda a descricao do <Campo> (erro, contador) e acrescenta o aviso. */
export function AreaMotivo({ avisoId, ...resto }: { avisoId: string } & ComponentProps<typeof AreaTexto>) {
  const campo = useCampo();
  return <AreaTexto {...resto} aria-describedby={[avisoId, campo?.descricaoIds].filter(Boolean).join(' ')} />;
}
