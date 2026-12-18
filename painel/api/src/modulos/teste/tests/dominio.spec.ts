import { describe, expect, it } from 'vitest';
import { execucaoValida, mensagemDeFalha } from '../domain/services/falhas-teste';
import { formatacaoDoChatDeTeste } from '../domain/services/formatacao-teste';
import { montarFontes } from '../domain/services/fontes-teste';
import { etapaDoCampo, mapearPendencias } from '../domain/services/pendencias-teste';
import { decidirSessao } from '../domain/services/sessao-teste';

const base = { sessaoExiste: true, hashDaSessao: 'h1', hashAtual: 'h1', conversaInformada: true };

describe('recomeço da sessão de teste quando o hash muda', () => {
  it('mesmo hash reutiliza', () => expect(decidirSessao(base)).toEqual({ acao: 'reutilizar' }));
  it('hash diferente abre sessão nova e avisa', () => expect(decidirSessao({ ...base, hashAtual: 'h2' })).toEqual({ acao: 'nova', aviso: 'rascunho_mudou' }));
  it('sem sessão: nova, sem aviso se nada foi informado', () => {
    expect(decidirSessao({ ...base, sessaoExiste: false, conversaInformada: false })).toEqual({ acao: 'nova', aviso: null });
    expect(decidirSessao({ ...base, sessaoExiste: false })).toEqual({ acao: 'nova', aviso: 'conversa_indisponivel' });
  });
  it('a sessão persistida é reutilizada mesmo após reinício da API (a decisão só olha existência e hash)', () => expect(decidirSessao(base).acao).toBe('reutilizar'));
});

describe('validade do teste', () => {
  const s = (p: object) => ({ status: 'ok' as const, resposta: 'oi', encerramento: null, ...p });
  it('ok com resposta valida; vazio não; encerramento simulado valida', () => {
    expect(execucaoValida(s({}))).toBe(true);
    expect(execucaoValida(s({ resposta: ' ' }))).toBe(false);
    expect(execucaoValida(s({ resposta: '', encerramento: 'transferido' }))).toBe(true);
    expect(execucaoValida(s({ resposta: '', encerramento: 'nao_confirmado' }))).toBe(false);
  });
  it('falha nunca valida', () => expect(execucaoValida(s({ status: 'falha', resposta: 'x' }))).toBe(false));
  it('mensagens de falha em linguagem simples, sem travessão', () => {
    for (const c of ['tempo_esgotado', 'limite_iteracoes', 'teto_tokens', 'erro_provedor', 'erro_interno', 'outro', null]) {
      const m = mensagemDeFalha(c);
      expect(m.length).toBeGreaterThan(10);
      expect(m).not.toContain('—');
    }
  });
});

describe('pendências e fontes', () => {
  it('mapeia etapa e mensagem, sempre bloqueante', () => {
    const [p] = mapearPendencias([{ campo: 'ia.provedorId', motivo: 'PROVEDOR_SEM_CHAVE' }]);
    expect(p).toMatchObject({ etapa: 'ajustes', campo: 'ia.provedorId', bloqueante: true });
    expect(p?.mensagem).toContain('chave');
    expect(etapaDoCampo('conhecimento.bases')).toBe('conhecimento');
    expect(etapaDoCampo('desconhecido.x')).toBe('revisao');
  });
  it('trecho só aparece quando recebido (Upp)', () => {
    const f = [{ tipo: 'faq', nome: 'Qual o horário?', revisao: 1 }];
    expect(montarFontes(f, null)).toEqual([{ baseNome: 'FAQ', titulo: 'Qual o horário?', trecho: '' }]);
    expect(montarFontes(f, [{ fonte: 'Qual o horário?', texto: 'Das 8h às 18h' }])[0]?.trecho).toBe('Das 8h às 18h');
  });
});

describe('despedida do encerramento no chat de teste', () => {
  const acao = (acao: string, sucesso: boolean, despedida?: string | null) => ({ acao, sucesso, despedida });
  it('vem da ação de encerramento com sucesso, limpa e no limite de 300', async () => {
    const { despedidaDoEncerramento } = await import('../domain/services/falhas-teste');
    expect(despedidaDoEncerramento([acao('transferir_atendimento', true, '  Até   já!\n ')])).toBe('Até já!');
    expect(despedidaDoEncerramento([acao('concluir_atendimento', true, 'x'.repeat(400))])).toHaveLength(300);
    expect(despedidaDoEncerramento([acao('concluir_atendimento', false, 'Tchau')])).toBeNull();
    expect(despedidaDoEncerramento([acao('atualizar_contato', true, 'Tchau')])).toBeNull();
    expect(despedidaDoEncerramento([acao('concluir_atendimento', true, '   ')])).toBeNull();
    expect(despedidaDoEncerramento([acao('concluir_atendimento', true)])).toBeNull();
  });
  it('o teste vale quando o agente encerra sem texto final (resposta vazia)', () => {
    expect(execucaoValida({ status: 'ok', resposta: '', encerramento: 'concluido' })).toBe(true);
    expect(execucaoValida({ status: 'ok', resposta: '', encerramento: null })).toBe(false);
  });
});

describe('formatação mostrada no chat de teste', () => {
  const ignorada = { status: 'ignorada', motivo: 'atendimento_encerrado' } as const;

  it('atendimento encerrado pelo agente (despedida): desligada, sem a nota "formatação não aplicada"', () => {
    expect(formatacaoDoChatDeTeste(ignorada, { encerrou: true, temFormatador: true, execucaoFalhou: false })).toEqual({ status: 'desligada', motivo: null });
    // Motor antigo (sem o campo): também não avisa quando houve encerramento.
    expect(formatacaoDoChatDeTeste(undefined, { encerrou: true, temFormatador: true, execucaoFalhou: false })).toEqual({ status: 'desligada', motivo: null });
  });

  it('sem encerramento nada muda: vale o do motor, ou o fallback do manifesto', () => {
    expect(formatacaoDoChatDeTeste({ status: 'ignorada', motivo: 'resposta_longa' }, { encerrou: false, temFormatador: true, execucaoFalhou: false })).toEqual({ status: 'ignorada', motivo: 'resposta_longa' });
    expect(formatacaoDoChatDeTeste({ status: 'aplicada', motivo: null }, { encerrou: false, temFormatador: true, execucaoFalhou: false }).status).toBe('aplicada');
    expect(formatacaoDoChatDeTeste(undefined, { encerrou: false, temFormatador: true, execucaoFalhou: false })).toEqual({ status: 'ignorada', motivo: 'motor_sem_formatador' });
    expect(formatacaoDoChatDeTeste(undefined, { encerrou: false, temFormatador: false, execucaoFalhou: false })).toEqual({ status: 'desligada', motivo: null });
  });
});
