import { describe, expect, it, vi } from 'vitest';
import type { EntradaConsultaBase } from '../domain/consulta-base';
import { ErroMotor } from '../application/ports/motor.port';
import { MotorHttpAdapter } from '../infrastructure/adapters/motor-http.adapter';
import { lerRespostaConsultaBase } from '../infrastructure/adapters/motor-http.schema';

const entrada: EntradaConsultaBase = {
  tenantId: '11111111-1111-4111-8111-111111111111', baseId: '22222222-2222-4222-8222-222222222222', revisaoId: '33333333-3333-4333-8333-333333333333',
  pergunta: 'Qual o prazo?', provedorId: '44444444-4444-4444-8444-444444444444', provedorTipo: 'openai', modelo: 'gpt-5-mini', esforco: 'low', temperatura: null,
  limiteTokensResposta: 400, tempoLimiteS: 30,
};
const ok = {
  status: 'ok', encontrou: true, resposta: 'O prazo é de 5 dias.',
  trechos: [{ item_id: '55555555-5555-4555-8555-555555555555', tipo: 'faq', nome: 'Prazos', texto: 'Entregamos em 5 dias.', similaridade: 0.8, faixa: 'alta', usado: true }, { item_id: null, tipo: 'link', nome: 'Site', texto: 'x', similaridade: 0.1, faixa: 'baixa', usado: false }],
  modelo_embedding: 'text-embedding-3-small', consumo: { modelo: 'gpt-5-mini', tokens_entrada: 10, tokens_saida: 5, chamadas_modelo: 1, duracao_ms: 99 }, codigo_falha: null, demonstracao: false,
  campo_novo_do_motor: { qualquer: 'coisa' },
};
const resposta = (corpo: unknown, status = 200) => async () => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status });

describe('MotorHttpAdapter.consultarBase (contrato 1.1)', () => {
  it('envia o corpo em snake_case, sem chave, com Bearer e X-Request-Id; lê a saída em camelCase e ignora campo novo', async () => {
    const fetchFn = vi.fn(resposta(ok));
    const motor = new MotorHttpAdapter({ url: 'http://motor:8000/', token: 'seg' }, fetchFn as never);
    const s = await motor.consultarBase(entrada, 'req-abc.12345678');
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://motor:8000/v1/consultar-base');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer seg', 'X-Request-Id': 'req-abc.12345678' });
    expect(JSON.parse(init.body as string)).toEqual({
      tenant_id: entrada.tenantId, revisao_id: entrada.revisaoId, pergunta: 'Qual o prazo?', provedor_id: entrada.provedorId, provedor_tipo: 'openai', modelo: 'gpt-5-mini',
      esforco: 'low', temperatura: null, limite_tokens_resposta: 400, tempo_limite_s: 30,
    });
    expect(init.body as string).not.toMatch(/chave|api_key|credencial/i);
    expect(s).toEqual({
      status: 'ok', encontrou: true, resposta: 'O prazo é de 5 dias.',
      trechos: [
        { itemId: '55555555-5555-4555-8555-555555555555', tipo: 'faq', nome: 'Prazos', texto: 'Entregamos em 5 dias.', similaridade: 0.8, faixa: 'alta', usado: true },
        { itemId: null, tipo: 'link', nome: 'Site', texto: 'x', similaridade: 0.1, faixa: 'baixa', usado: false },
      ],
      modeloEmbedding: 'text-embedding-3-small', consumo: { modelo: 'gpt-5-mini', tokensEntrada: 10, tokensSaida: 5, chamadasModelo: 1, duracaoMs: 99 }, codigoFalha: null, demonstracao: false,
    });
  });

  it('HTTP diferente de 200, rede fora, prazo e resposta fora do contrato viram ErroMotor (sem eco do corpo)', async () => {
    const chamar = (f: () => Promise<Response>) => new MotorHttpAdapter({ url: 'http://m', token: 't' }, f as never).consultarBase(entrada, 'r');
    await expect(chamar(resposta({ erro: 'x' }, 422))).rejects.toMatchObject({ motivo: 'HTTP' });
    await expect(chamar(resposta('nao e json'))).rejects.toMatchObject({ motivo: 'FORA_DO_CONTRATO' });
    await expect(chamar(resposta({ ...ok, trechos: 'x' }))).rejects.toMatchObject({ motivo: 'FORA_DO_CONTRATO' });
    await expect(chamar(resposta({ ...ok, status: 'falha' }))).rejects.toMatchObject({ motivo: 'FORA_DO_CONTRATO' }); // falha sem código
    await expect(chamar(async () => { throw new TypeError('fetch failed'); })).rejects.toMatchObject({ motivo: 'INDISPONIVEL' });
    await expect(chamar(async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); })).rejects.toBeInstanceOf(ErroMotor);
  });

  it('404 do motor (rota ausente, motor antigo) vira ErroMotor ROTA_AUSENTE, distinto de HTTP', async () => {
    const motor = new MotorHttpAdapter({ url: 'http://m', token: 't' }, resposta({ detail: 'Not Found' }, 404) as never);
    await expect(motor.consultarBase(entrada, 'r')).rejects.toMatchObject({ motivo: 'ROTA_AUSENTE' });
  });

  it('falha do motor mantém o código; código desconhecido vira erro_interno', () => {
    const falha = { ...ok, status: 'falha', encontrou: false, resposta: '', trechos: [], modelo_embedding: null, codigo_falha: 'embedding_indisponivel' };
    expect(lerRespostaConsultaBase(falha)).toMatchObject({ status: 'falha', codigoFalha: 'embedding_indisponivel', trechos: [], modeloEmbedding: null });
    expect(lerRespostaConsultaBase({ ...falha, codigo_falha: 'codigo_novo' }).codigoFalha).toBe('erro_interno');
  });
});
