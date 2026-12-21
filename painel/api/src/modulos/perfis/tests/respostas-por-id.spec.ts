// Respostas pelo id da opção, opção "Outro" e tipo link (PR T1; decisões do João de 21/12).
import { describe, expect, it } from 'vitest';
import { linkHttpValido, normalizarLink } from '../../../compartilhado/domain/canais-empresa';
import {
  type PerguntaObjetivo,
  LIMITE_LINK,
  LIMITE_OUTRO,
  lerPerguntas,
  normalizarRespostas,
  respondida,
  textoDaOpcao,
  validarPerguntas,
  validarRespostas,
} from '../domain/catalogo';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';
import { perfilBase } from './fixtures';

const CANAL: PerguntaObjetivo = {
  id: 'canal',
  texto: 'Canal?',
  tipo: 'escolha',
  opcoes: [
    { id: 'op-1', texto: 'WhatsApp' },
    { id: 'op-2', texto: 'E-mail' },
  ],
};
const DESCOBRE: PerguntaObjetivo = {
  id: 'o-que-descobre',
  texto: 'O que ele descobre?',
  tipo: 'multipla',
  maximo: 2,
  permiteOutro: true,
  obrigatoria: true,
  opcoes: [
    { id: 'op-1', texto: 'Cidade ou região' },
    { id: 'op-2', texto: 'Produto de interesse' },
    { id: 'op-3', texto: 'Para quando precisa' },
  ],
};
const STATUS: PerguntaObjetivo = { id: 'pagina-status', texto: 'Página de status dos serviços (link)', tipo: 'link' };
const motivos = (p: PerguntaObjetivo, v: unknown) => validarRespostas([p], { [p.id]: v }).map((x) => x.motivo);

function parse(perguntas: unknown[]) {
  const { id: _i, todasEmpresas: _t, situacaoCatalogo: _s, objetivos: _o, obrigatorios: _b, cardsBase: _c, ...resto } = perfilBase();
  return definicaoPerfilSchema.safeParse({ ...resto, objetivos: [{ id: 'qualificar', titulo: 'Qualificar', descricao: '', exemplos: [], perguntas }] });
}

describe('opções com id estável (A1)', () => {
  it('lerPerguntas: opção gravada como texto (formato antigo) ganha o id pela posição; a gravada com id passa como está', () => {
    const lidas = lerPerguntas([
      { id: 'canal', texto: 'Canal?', tipo: 'escolha', opcoes: ['WhatsApp', 'E-mail'] },
      { id: 'meio', texto: 'Meio?', tipo: 'multipla', opcoes: [{ id: 'op-7', texto: 'Pix' }, { id: 'boleto', texto: 'Boleto' }] },
    ]);
    expect(lidas[0]!.opcoes).toEqual([{ id: 'op-1', texto: 'WhatsApp' }, { id: 'op-2', texto: 'E-mail' }]);
    expect(lidas[1]!.opcoes).toEqual([{ id: 'op-7', texto: 'Pix' }, { id: 'boleto', texto: 'Boleto' }]);
  });

  it('schema da Upp: opção sem id recebe o próximo livre; trocar o texto mantém o id; texto solto (formato antigo) ainda entra', () => {
    const r = parse([
      { id: 'canal', texto: 'Canal?', tipo: 'escolha', opcoes: [{ id: 'op-2', texto: ' Zap ' }, { texto: 'Telefone' }, 'E-mail'] },
    ]);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.objetivos![0]!.perguntas[0]!.opcoes).toEqual([
      { id: 'op-2', texto: 'Zap' },
      { id: 'op-3', texto: 'Telefone' },
      { id: 'op-4', texto: 'E-mail' },
    ]);
  });

  it('recusa id de opção repetido ou fora do formato', () => {
    const campos = (opcoes: unknown[]) => validarPerguntas([{ ...CANAL, opcoes: opcoes as PerguntaObjetivo['opcoes'] }], 'p').map((x) => x.campo);
    expect(campos([{ id: 'op-1', texto: 'A' }, { id: 'op-1', texto: 'B' }])).toEqual(['p.0.opcoes']);
    expect(campos([{ id: 'Op 1', texto: 'A' }, { id: 'op-2', texto: 'B' }])).toEqual(['p.0.opcoes']);
    expect(campos([{ id: 'op-1', texto: 'A' }, { id: 'op-2', texto: 'A' }])).toEqual(['p.0.opcoes']);
    expect(campos([{ id: 'op-1', texto: 'A' }, { id: 'op-2', texto: 'B' }])).toEqual([]);
  });
});

describe('a resposta guarda o id (A2, A3, A5)', () => {
  it('escolha: vale o id; o texto da opção (formato antigo) ainda é lido e vira id ao gravar', () => {
    expect(respondida(CANAL, 'op-2')).toBe(true);
    expect(respondida(CANAL, 'E-mail')).toBe(true);
    expect(respondida(CANAL, 'op-9')).toBe(false);
    expect(motivos(CANAL, 'op-2')).toEqual([]);
    expect(motivos(CANAL, 'E-mail')).toEqual([]);
    expect(motivos(CANAL, 'op-9')).toEqual(['OPCAO_INVALIDA']);
    expect(normalizarRespostas({ canal: ' E-mail ' }, [CANAL])).toEqual({ canal: 'op-2' });
    expect(normalizarRespostas({ canal: 'op-1' }, [CANAL])).toEqual({ canal: 'op-1' });
  });

  it('a Upp troca o texto da opção: a resposta pelo id continua valendo e mostra o texto novo', () => {
    const trocada: PerguntaObjetivo = { ...CANAL, opcoes: [{ id: 'op-1', texto: 'WhatsApp' }, { id: 'op-2', texto: 'Correio eletrônico' }] };
    expect(respondida(trocada, 'op-2')).toBe(true);
    expect(textoDaOpcao(trocada, 'op-2')).toBe('Correio eletrônico');
    expect(normalizarRespostas({ canal: 'op-2' }, [trocada])).toEqual({ canal: 'op-2' });
  });

  it('opção removida do catálogo deixa de contar', () => {
    const semEmail: PerguntaObjetivo = { ...CANAL, opcoes: [{ id: 'op-1', texto: 'WhatsApp' }, { id: 'op-3', texto: 'Telefone' }] };
    expect(respondida(semEmail, 'op-2')).toBe(false);
    expect(respondida({ ...DESCOBRE, opcoes: DESCOBRE.opcoes!.slice(0, 2) }, ['op-3'])).toBe(false);
    expect(respondida({ ...DESCOBRE, opcoes: DESCOBRE.opcoes!.slice(0, 2) }, ['op-3', 'op-1'])).toBe(true);
  });

  it('várias opções: lista de ids; textos antigos viram ids; o que não bate com nenhuma opção fica como está', () => {
    expect(motivos(DESCOBRE, ['op-1', 'op-3'])).toEqual([]);
    expect(motivos(DESCOBRE, ['Cidade ou região'])).toEqual([]);
    expect(motivos(DESCOBRE, ['op-9'])).toEqual(['OPCAO_INVALIDA']);
    expect(motivos(DESCOBRE, ['op-1', 'op-1'])).toEqual(['OPCAO_INVALIDA']);
    expect(motivos(DESCOBRE, ['op-1', 'Cidade ou região'])).toEqual(['OPCAO_INVALIDA']);
    expect(motivos(DESCOBRE, ['op-1', 'op-2', 'op-3'])).toEqual(['OPCOES_DEMAIS']);
    expect(normalizarRespostas({ 'o-que-descobre': ['Para quando precisa', 'op-1'] }, [DESCOBRE])).toEqual({ 'o-que-descobre': ['op-3', 'op-1'] });
    // Sem as perguntas (leitura solta), nada é convertido.
    expect(normalizarRespostas({ 'o-que-descobre': ['Para quando precisa'] })).toEqual({ 'o-que-descobre': ['Para quando precisa'] });
    // Texto que não é de nenhuma opção de hoje: fica como está (não conta como resposta).
    expect(normalizarRespostas({ 'o-que-descobre': ['Saiu da lista', 'op-1'] }, [DESCOBRE])).toEqual({ 'o-que-descobre': ['Saiu da lista', 'op-1'] });
    expect(respondida(DESCOBRE, ['Saiu da lista'])).toBe(false);
  });
});

describe('opção "Outro" (A6)', () => {
  it('só a pergunta de várias opções pode permitir "Outro"', () => {
    expect(validarPerguntas([{ ...CANAL, permiteOutro: true }], 'p').map((x) => x.campo)).toEqual(['p.0.permiteOutro']);
    expect(validarPerguntas([DESCOBRE], 'p')).toEqual([]);
    const lida = lerPerguntas([{ ...DESCOBRE }, { ...CANAL, permiteOutro: false }]);
    expect(lida[0]!.permiteOutro).toBe(true);
    expect('permiteOutro' in lida[1]!).toBe(false);
  });

  it('o texto do "Outro" vai na lista como "outro:<texto>", até 60 caracteres, e conta para o máximo', () => {
    expect(LIMITE_OUTRO).toBe(60);
    expect(motivos(DESCOBRE, ['op-1', 'outro:Faixa de preço'])).toEqual([]);
    expect(motivos(DESCOBRE, ['outro:Faixa de preço'])).toEqual([]);
    expect(motivos(DESCOBRE, ['op-1', 'op-2', 'outro:Faixa de preço'])).toEqual(['OPCOES_DEMAIS']);
    expect(validarRespostas([DESCOBRE], { 'o-que-descobre': ['op-1', `outro:${'a'.repeat(61)}`] })).toEqual([{ pergunta: 'o-que-descobre', motivo: 'LIMITE_EXCEDIDO', limite: 60 }]);
    expect(motivos(DESCOBRE, [`outro:${'a'.repeat(60)}`])).toEqual([]);
    expect(motivos(DESCOBRE, ['outro:um', 'outro:dois'])).toEqual(['OPCAO_INVALIDA']);
    expect(motivos({ ...DESCOBRE, permiteOutro: false }, ['outro:um'])).toEqual(['OPCAO_INVALIDA']);
  });

  it('"Outro" marcado e vazio não conta como resposta e não é gravado', () => {
    expect(motivos(DESCOBRE, ['outro:   '])).toEqual(['OPCAO_INVALIDA']);
    expect(respondida(DESCOBRE, ['outro:'])).toBe(false);
    expect(respondida(DESCOBRE, ['outro:Faixa de preço'])).toBe(true);
    expect(respondida({ ...DESCOBRE, permiteOutro: false }, ['outro:Faixa de preço'])).toBe(false);
    expect(normalizarRespostas({ 'o-que-descobre': ['op-1', 'outro:  Faixa   de preço  '] }, [DESCOBRE])).toEqual({ 'o-que-descobre': ['op-1', 'outro:Faixa de preço'] });
  });
});

describe('tipo link (A7)', () => {
  it('a função do link é uma só: começa com http:// ou https:// e tem domínio válido', () => {
    for (const ok of ['https://status.exemplo.com.br', 'http://exemplo.com/caminho?a=1#b', 'HTTPS://Exemplo.com']) expect(linkHttpValido(ok), ok).toBe(true);
    for (const ruim of ['', 'exemplo.com', 'www.exemplo.com', 'ftp://exemplo.com', 'https://exemplo', 'https://', 'https://exem plo.com', 'javascript:alert(1)', 'mailto:a@b.com', 'https://.com', 'ver o site'])
      expect(linkHttpValido(ruim), ruim).toBe(false);
    // O Site da empresa usa a mesma conferência (e continua completando o https:// de quem digita só o domínio).
    expect(normalizarLink('exemplo.com')).toBe('https://exemplo.com');
    expect(normalizarLink('https://exemplo')).toBeNull();
  });

  it('pergunta do tipo link: só link, até 300 caracteres', () => {
    expect(LIMITE_LINK).toBe(300);
    expect(validarPerguntas([STATUS], 'p')).toEqual([]);
    expect(motivos(STATUS, 'https://status.exemplo.com.br')).toEqual([]);
    expect(motivos(STATUS, 'status.exemplo.com.br')).toEqual(['LINK_INVALIDO']);
    expect(motivos(STATUS, 'ver com o suporte')).toEqual(['LINK_INVALIDO']);
    expect(validarRespostas([STATUS], { 'pagina-status': `https://exemplo.com/${'a'.repeat(300)}` })).toEqual([{ pergunta: 'pagina-status', motivo: 'LIMITE_EXCEDIDO', limite: 300 }]);
    expect(motivos(STATUS, '')).toEqual([]);
    expect(respondida(STATUS, 'https://status.exemplo.com.br')).toBe(true);
    expect(respondida(STATUS, 'ver com o suporte')).toBe(false);
    expect(normalizarRespostas({ 'pagina-status': '  https://status.exemplo.com.br ' }, [STATUS])).toEqual({ 'pagina-status': 'https://status.exemplo.com.br' });
  });

  it('resposta antiga que não é link e não mudou não é recusada nem apagada (segue sem contar)', () => {
    const atuais = { 'pagina-status': 'ver com o suporte' };
    expect(validarRespostas([STATUS, CANAL], { 'pagina-status': 'ver com o suporte', canal: 'op-1' }, atuais)).toEqual([]);
    expect(validarRespostas([STATUS], { 'pagina-status': 'outro texto' }, atuais).map((x) => x.motivo)).toEqual(['LINK_INVALIDO']);
    expect(normalizarRespostas({ 'pagina-status': 'ver com o suporte' }, [STATUS])).toEqual({ 'pagina-status': 'ver com o suporte' });
  });

  it('schema da Upp aceita o tipo link e "permite Outro"', () => {
    const r = parse([STATUS, { ...DESCOBRE }]);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.objetivos![0]!.perguntas).toEqual([STATUS, DESCOBRE]);
  });
});
