import { Selo } from '@/componentes';
import type { Disponibilidade, StatusItem } from '../../../_api/bases';

const DISP: Record<Disponibilidade, { status: 'ativo' | 'pendente' | 'inativo'; rotulo: string }> = {
  disponivel: { status: 'ativo', rotulo: 'Disponível' },
  processando: { status: 'pendente', rotulo: 'Processando' },
  vazia: { status: 'inativo', rotulo: 'Vazia' },
  arquivada: { status: 'inativo', rotulo: 'Arquivada' },
};

export function SeloDisponibilidade({ valor }: { valor: Disponibilidade }) {
  const d = DISP[valor];
  return <Selo status={d.status}>{d.rotulo}</Selo>;
}

const ITEM: Record<StatusItem, { status: 'concluido' | 'pendente' | 'erro'; rotulo: string }> = {
  PRONTO: { status: 'concluido', rotulo: 'Pronto' },
  PROCESSANDO: { status: 'pendente', rotulo: 'Processando' },
  ERRO: { status: 'erro', rotulo: 'Com erro' },
};

export function SeloStatusItem({ valor }: { valor: StatusItem }) {
  const d = ITEM[valor];
  return (
    <Selo status={d.status}>
      {valor === 'PROCESSANDO' && <span className="u-spinner" aria-hidden="true" />}
      {d.rotulo}
    </Selo>
  );
}
