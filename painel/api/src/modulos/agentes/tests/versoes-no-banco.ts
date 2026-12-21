import type { INestApplicationContext } from '@nestjs/common';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../compartilhado/domain/transacao';
import { ServicoAgente } from '../application/services/servico-agente';
import { congelarConfig } from '../domain/services/config-versao';

/**
 * Versões publicadas (a partir de `primeira`), uma por nota, gravadas pelos mesmos serviços da publicação. Para testes que precisam de histórico: publicar
 * de verdade exige um teste válido do agente, e o teste precisa do motor. O autor é a pessoa do contexto.
 */
export async function gravarVersoes(app: INestApplicationContext, ctx: ContextoAcesso, agenteId: string, perfil: { id: string; nome: string }, notas: string[], primeira = 1): Promise<void> {
  const servico = app.get(ServicoAgente);
  await app.get(Transacao).executar(ctx, async (t) => {
    const agente = await servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
    for (const [i, nota] of notas.entries()) {
      const versao = await servico.repositorio.criarVersao(
        ctx,
        agenteId,
        {
          numero: primeira + i,
          config: congelarConfig(agente.rascunho, [], { perfilId: perfil.id, perfilNome: perfil.nome, rascunhoHash: agente.rascunhoHash }),
          promptCompilado: `prompt de teste: ${nota}`,
          execucao: {
            versao_contrato: 1, provedor_id: null, provedor_tipo: 'demonstracao', modelo: 'demo', esforco: null, temperatura: null, formatacao: null,
            limite_tokens_resposta: null, teto_tokens: null, tempo_limite_s: 60, habilidades: [], revisoes_base: [], fuso: 'America/Sao_Paulo',
          },
          hash: `hash-${primeira + i}`,
          nota,
          origem: 'PUBLICACAO',
          ...servico.autor(ctx),
        },
        t,
      );
      await servico.repositorio.definirVersaoPublicada(ctx, agenteId, versao.id, t);
    }
  });
}
