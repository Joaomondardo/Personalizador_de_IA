'use client';

import { Alerta, Botao, Selo, type StatusSelo } from '@/componentes';
import { milhar } from '@/lib/formatar';
import type { DetalhamentoConsumo, EstimativaConsumo, SituacaoConsumo } from '../../../../_api/agentes';
import { useEditor } from '../_editor/contexto';

/** O estado nunca depende só da cor: a situação vai escrita no selo. */
const SITUACAO: Record<SituacaoConsumo, { rotulo: string; status: StatusSelo }> = {
  dentro: { rotulo: 'Dentro do limite', status: 'concluido' },
  perto: { rotulo: 'Perto do limite', status: 'pendente' },
  acima: { rotulo: 'Acima do limite', status: 'pendente' },
  acima_do_maximo: { rotulo: 'Acima do máximo da Upp', status: 'erro' },
};

const LINHAS: ReadonlyArray<{ chave: keyof Omit<DetalhamentoConsumo, 'voltas' | 'formatacao'>; rotulo: string }> = [
  { chave: 'instrucoesDoAgente', rotulo: 'Instruções do agente' },
  { chave: 'regrasEInstrucoesDoSistema', rotulo: 'Regras e instruções do sistema' },
  { chave: 'ferramentas', rotulo: 'Habilidades' },
  { chave: 'baseDeConhecimento', rotulo: 'Base de conhecimento' },
  { chave: 'historico', rotulo: 'Histórico da conversa' },
  { chave: 'mensagemDoContato', rotulo: 'Mensagem do contato' },
  { chave: 'resposta', rotulo: 'Resposta do agente' },
  { chave: 'raciocinio', rotulo: 'Raciocínio do modelo' },
];

/** Avisos de /validation que repetem o que o bloco de consumo já diz. */
export const CODIGOS_AVISO_CONSUMO: readonly string[] = ['CONSUMO_ACIMA_DO_LIMITE', 'CONSUMO_ACIMA_DO_MAXIMO'];

/**
 * Teto em modo sombra (`modo: 'sombra'`, fase 1): o limite ainda não vale para o cliente, então nada de selo de alerta nem de caixa
 * vermelha, só a linha da estimativa. A exceção é o máximo que BLOQUEIA a publicação (`bloqueiaMaximo`): esse o cliente precisa ver.
 */
export function consumoSemAlerta(e: EstimativaConsumo): boolean {
  return e.modo === 'sombra' && !(e.situacao === 'acima_do_maximo' && e.bloqueiaMaximo);
}

export function textoDoIndicador(e: EstimativaConsumo): string {
  // Acima do máximo, o número de comparação é o máximo (é dele que o alerta fala), não o limite por mensagem.
  const referencia = e.situacao === 'acima_do_maximo' ? e.maximoAbsoluto : e.limitePorMensagem;
  const base = `Estimativa por mensagem: ${milhar(e.comAcoes.estimativa)} de ${milhar(referencia)} tokens.`;
  return `${base} ${e.formaDeContagem === 'aproximacao' ? 'É uma estimativa aproximada: o modelo escolhido não tem contador exato.' : 'É uma estimativa.'}`;
}

/** Só quando há o que fazer, e sem números: o autosalvamento recarrega a estimativa. A situação já vai escrita no selo do resumo; aqui fica só o que fazer. */
function OrientacaoSituacao({ e }: { e: EstimativaConsumo }) {
  if (consumoSemAlerta(e)) return null;
  if (e.situacao === 'acima_do_maximo') {
    return (
      <Alerta tom="danger" titulo="Acima do máximo de consumo">
        Reduza as instruções, a base ou as ações{e.bloqueiaMaximo ? ' para publicar' : ''}.
      </Alerta>
    );
  }
  if (e.situacao === 'perto' || e.situacao === 'acima') return <p className="u-help">Para gastar menos, encurte as instruções, a base ou as ações.</p>;
  return null;
}

/** Selo da situação do consumo, para a linha de resumo do bloco "Consumo e webhook". Fica em `aria-live` e só muda com a situação. */
export function SeloConsumo() {
  const { consumo } = useEditor();
  if (!consumo.dados || consumoSemAlerta(consumo.dados)) return null;
  const s = SITUACAO[consumo.dados.situacao];
  return (
    <span aria-live="polite">
      <Selo status={s.status}>{s.rotulo}</Selo>
    </span>
  );
}

/**
 * Estimativa de consumo por mensagem, visível a todos os papéis (só leitura). Os números vêm da API, que conta com o tokenizador real:
 * o navegador nunca recebe o prompt compilado. O limite e o máximo são definidos pela Upp no perfil.
 * Fica dentro do bloco recolhido "Consumo e webhook" do editor; a situação aparece no selo do resumo (`SeloConsumo`).
 * O bloco não tem papel de alerta: é recarregado a cada salvamento.
 */
export function IndicadorConsumo() {
  const { consumo } = useEditor();
  if (consumo.carregando && !consumo.dados) return null;
  if (!consumo.dados) {
    return (
      <Alerta
        tom="info"
        acao={
          <Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={consumo.recarregar} carregando={consumo.recarregando}>
            Tentar de novo
          </Botao>
        }
      >
        Não foi possível estimar o consumo agora. Você pode continuar editando.
      </Alerta>
    );
  }
  const e = consumo.dados;
  const d = e.detalhamento;
  const chamadas = d.voltas === 1 ? '1 chamada' : `${d.voltas} chamadas`;
  return (
    <div className="u-stack">
      <p className="u-help">{textoDoIndicador(e)}</p>
      <OrientacaoSituacao e={e} />
      <p className="u-help">
        Sem ações, uma resposta gasta cerca de {milhar(e.simples.estimativa)} tokens. O custo vai para a chave de IA da sua empresa.
        {e.formatacao > 0 && ` A formatação da mensagem soma cerca de ${milhar(e.formatacao)} tokens fora desse total.`}
      </p>
      <details className="u-agente-padrao">
        <summary>Ver de onde vem esse total</summary>
        <ul className="u-agente-resumo__lista">
          {LINHAS.map((l) => (
            <li key={l.chave}>
              {l.rotulo}: {milhar(d[l.chave])} tokens
            </li>
          ))}
        </ul>
        <p className="u-help">Soma de {chamadas} ao modelo, contando cada consulta ou ação que o agente pode fazer.</p>
      </details>
    </div>
  );
}
