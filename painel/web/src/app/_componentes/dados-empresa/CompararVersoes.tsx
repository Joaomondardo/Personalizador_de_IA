'use client';

// As classes da comparacao (.u-agente-diferencas, .u-agente-mudanca) sao as do historico do agente; esta tela fica fora de /agentes.
import '@/componentes/agentes.css';
import { Botao, EstadoErro, Modal } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { ListaDeMudancas } from '../../(app)/agentes/[id]/_componentes/ResumoPorEtapa';
import type { Mudanca } from '../../_api/agentes';
import { dadosEmpresaApi, type ComparacaoVersoesEmpresa } from '../../_api/empresas';
import { formatarCnpj } from './cnpj';
import { ROTULOS_DO_REGISTRO, TEXTOS_DADOS_EMPRESA as T } from './textos';

/** `empresa.setor` (id da API) vira "Setor de atuação". */
export const nomeDoCampo = (campo: string) => ROTULOS_DO_REGISTRO[campo.replace(/^empresa\./, '')] ?? campo;

/** A API manda antes e depois em texto; texto vazio = nao informado naquela versao. */
export function paraMudancas(c: ComparacaoVersoesEmpresa): Mudanca[] {
  return c.etapas.flatMap((e) =>
    e.mudancas.map(({ campo, de, para }) => {
      const valor = (texto: string) => (texto ? { texto: campo === 'empresa.cnpj' ? formatarCnpj(texto) : texto } : undefined);
      return { campo, rotulo: nomeDoCampo(campo), tipo: !de ? 'adicionado' : !para ? 'removido' : 'editado', antes: valor(de), depois: valor(para) };
    }),
  );
}

/** Compara duas versoes publicadas dos dados da empresa, no mesmo formato do historico do agente. */
export function CompararVersoes({ tenantId, par, aoFechar }: { tenantId?: string; par: [number, number] | null; aoFechar: () => void }) {
  const carga = useCarregar((s) => (par ? dadosEmpresaApi(tenantId).comparar(par[0], par[1], s) : Promise.resolve(null as ComparacaoVersoesEmpresa | null)), [tenantId, par?.[0], par?.[1]]);
  // Ao trocar de par, a resposta anterior ainda esta guardada: so vale a do par aberto.
  const pronta = carga.dados && par && carga.dados.a === par[0] && carga.dados.b === par[1] ? carga.dados : null;
  const mudancas = pronta ? paraMudancas(pronta) : [];
  return (
    <Modal aberto={par !== null} aoFechar={aoFechar} tamanho="lg" titulo={par ? T.compararTitulo(par[0], par[1]) : T.comparar} descricao={T.compararDescricao} rodape={<Botao onClick={aoFechar}>{T.fechar}</Botao>}>
      {carga.erro ? (
        <EstadoErro mensagem={T.erroComparar} aoTentarDeNovo={carga.recarregar} />
      ) : !pronta ? (
        <p role="status">{T.comparando}</p>
      ) : mudancas.length === 0 ? (
        <p>{T.compararIguais}</p>
      ) : (
        <ListaDeMudancas mudancas={mudancas} antes={T.naVersao(pronta.a)} depois={T.naVersao(pronta.b)} />
      )}
    </Modal>
  );
}
