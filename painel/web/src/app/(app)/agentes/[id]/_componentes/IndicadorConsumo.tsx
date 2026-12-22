'use client';

import { Alerta, Botao } from '@/componentes';
import { milhar } from '@/lib/formatar';
import type { DetalhamentoConsumo, EstimativaConsumo } from '../../../../_api/agentes';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { useEditor } from '../_editor/contexto';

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

/** Texto aprovado pelo João em 21/12: o mesmo de antes, sem o "de 5.000". */
export function textoDoIndicador(e: EstimativaConsumo): string {
  const base = `Estimativa por mensagem: ${milhar(e.comAcoes.estimativa)} tokens.`;
  return `${base} ${e.formaDeContagem === 'aproximacao' ? 'É uma estimativa aproximada: o modelo escolhido não tem contador exato.' : 'É uma estimativa.'}`;
}

/**
 * Estimativa de consumo por mensagem. Só a Upp vê (E7.3); o editor do cliente nem pede o número. Os números vêm da API, que conta com o tokenizador real:
 * o navegador nunca recebe o prompt compilado. É só informação: não há limite nem aviso.
 * Fica dentro do bloco recolhido "Consumo e webhook" do editor.
 * O bloco não tem papel de alerta: é recarregado a cada salvamento.
 */
/**
 * De quem é a chave de IA que paga o consumo (QA de 21/12, achado 8: o texto dizia "da sua empresa" mesmo quando a empresa usa a chave da
 * Upp). Sem provedor escolhido, sem a lista carregada ou no provedor de demonstração (que não tem chave), a frase não aparece.
 * Texto aprovado pelo João em 21/12: a frase da chave da Upp é nova; a da empresa é a que já existia.
 */
export function textoDaChave(provedor: { tipo: string; origem?: 'EMPRESA' | 'UPP' } | undefined): string {
  if (!provedor || provedor.tipo === 'demonstracao') return '';
  if (provedor.origem === 'UPP') return ' O custo vai para a chave de IA da Upp, que a sua empresa usa.';
  if (provedor.origem === 'EMPRESA') return ' O custo vai para a chave de IA da sua empresa.';
  return '';
}

export function IndicadorConsumo() {
  const { consumo, config, provedores } = useEditor();
  const { falar } = useAmbienteAgentes();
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
      <p className="u-help">
        Sem ações, uma resposta gasta cerca de {milhar(e.simples.estimativa)} tokens.{falar(textoDaChave(provedores.dados?.find((p) => p.id === config.ia?.provedorId)))}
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
