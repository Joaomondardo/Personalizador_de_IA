'use client';

import { useState, type ReactNode } from 'react';
import { Alerta, Botao, Cartao, EstadoErro, ModalConfirmacao, Selo, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { formatarData } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { produtosNaBaseApi, type PreviaCorte, type ProdutosNaBase, type SituacaoVinculoCorte } from '../../../../_api/produtos-na-base';
import { useSessao } from '../../../../_sessao/ProvedorSessao';

// Todos os textos desta aba foram aprovados pelo João em 21/12 (DEV-363, docs/especificacoes/dev-363-produtos-na-base.md, seção 7).

type Acao = 'copiar' | 'cortar' | 'reverter' | 'descartar';

const SITUACAO: Record<ProdutosNaBase['estado'], { status: 'inativo' | 'pendente' | 'ativo'; rotulo: string }> = {
  ORIGEM: { status: 'inativo', rotulo: 'No cadastro' },
  COPIADO: { status: 'pendente', rotulo: 'Copiado para a base' },
  CORTADO: { status: 'ativo', rotulo: 'Na base de conhecimento' },
};

const CONFIRMACAO: Record<Acao, { titulo: string; botao: string; texto: string; sucesso: string }> = {
  copiar: {
    titulo: 'Copiar para a base?',
    botao: 'Copiar para a base',
    texto: 'O texto do cadastro é copiado para uma base da empresa. Os agentes continuam recebendo o texto do cadastro. Até você concluir ou descartar a cópia, a empresa não pode editar esse texto.',
    sucesso: 'Texto copiado para a base. Nada mudou nas conversas.',
  },
  cortar: {
    titulo: 'Passar a usar a base?',
    botao: 'Passar a usar a base',
    texto: 'A partir da próxima mensagem, os agentes desta empresa deixam de receber o texto do cadastro e passam a consultar a base. A etapa Produtos e serviços sai do editor dos agentes. Você pode voltar para o cadastro depois.',
    sucesso: 'A empresa passou a usar os produtos e serviços da base.',
  },
  reverter: {
    titulo: 'Voltar para o cadastro?',
    botao: 'Voltar para o cadastro',
    texto: 'O cadastro da empresa recebe o texto que está na base agora, com o que foi editado depois. A partir da próxima mensagem, os agentes voltam a receber o texto do cadastro. A base e os agentes ligados a ela ficam como estão.',
    sucesso: 'A empresa voltou a usar o texto do cadastro.',
  },
  descartar: {
    titulo: 'Descartar a cópia?',
    botao: 'Descartar a cópia',
    texto: 'A base com a cópia é arquivada e a empresa volta a editar o texto no cadastro. Nada muda nas conversas. Você pode copiar de novo quando quiser.',
    sucesso: 'Cópia descartada. A empresa volta a editar o texto no cadastro.',
  },
};

const MOTIVO_NAO_CABE: Record<string, string> = {
  MAIS_DE_UM_ITEM: 'A base tem mais de um item.',
  PASSA_DO_LIMITE: 'O texto da base passa de 5.000 caracteres.',
  SEM_O_ITEM: 'O texto de produtos e serviços foi arquivado na base.',
};

/** A mensagem da API mais o que ela manda junto: quais agentes impedem, ou por que não cabe no cadastro. */
function explicar(e: unknown): string {
  const base = mensagemDeErro(e);
  if (!(e instanceof ErroApi)) return base;
  if (e.codigo === 'PRODUTOS_VINCULADOS' && Array.isArray(e.detalhes)) return `${base} Agentes: ${(e.detalhes as Array<{ nome: string }>).map((a) => a.nome).join(', ')}.`;
  if (e.codigo === 'PRODUTOS_NAO_CABEM_NO_CADASTRO') return `${base} ${MOTIVO_NAO_CABE[(e.detalhes as { motivo?: string } | undefined)?.motivo ?? ''] ?? ''}`.trim();
  return base;
}

/** Códigos em que o que está na tela ficou velho: fecha a confirmação e mostra a situação e a prévia de novo. */
const TELA_VELHA = ['PREVIA_DESATUALIZADA', 'CORTE_BLOQUEADO', 'PRODUTOS_JA_NA_BASE', 'PRODUTOS_NAO_COPIADOS', 'PRODUTOS_NAO_CORTADOS', 'PRODUTOS_ALTERADOS'];

/** Leva os produtos e serviços da empresa do cadastro para a base, e de volta. */
export function AbaProdutos({ empresaId }: { empresaId: string }) {
  const { tratarErro } = useSessao();
  const toast = useToast();
  // Situação e prévia chegam juntas: a tela nunca mostra a prévia de outra situação.
  const carga = useCarregar(
    async (s) => {
      const situacao = await produtosNaBaseApi.obter(empresaId, s);
      return { situacao, previa: situacao.estado === 'COPIADO' ? await produtosNaBaseApi.previaCorte(empresaId, s) : null };
    },
    [empresaId],
  );
  const [confirmando, setConfirmando] = useState<Acao | null>(null);
  const [executando, setExecutando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (carga.carregando) return <p role="status">Carregando os produtos e serviços...</p>;
  if (!carga.dados) return <EstadoErro mensagem="Não foi possível carregar a situação dos produtos e serviços." aoTentarDeNovo={carga.recarregar} />;
  const { situacao, previa } = carga.dados;

  function pedir(acao: Acao) {
    setErro(null);
    setAviso(null);
    setConfirmando(acao);
  }

  /** `false` = nada foi feito, sem erro (empresa sem texto no cadastro). */
  async function chamar(acao: Acao): Promise<boolean> {
    if (acao === 'copiar') return (await produtosNaBaseApi.copiar(empresaId)).acao !== 'sem_texto';
    if (acao === 'cortar') await produtosNaBaseApi.cortar(empresaId, previa?.assinatura ?? '');
    else if (acao === 'reverter') await produtosNaBaseApi.reverter(empresaId);
    else await produtosNaBaseApi.descartar(empresaId);
    return true;
  }

  async function executar() {
    if (!confirmando) return;
    setExecutando(true);
    setErro(null);
    try {
      if (await chamar(confirmando)) toast.sucesso(CONFIRMACAO[confirmando].sucesso);
      else setAviso('Esta empresa não tem texto de produtos e serviços no cadastro. Nada foi copiado.');
      setConfirmando(null);
      carga.recarregar();
    } catch (e) {
      if (tratarErro(e)) return;
      if (e instanceof ErroApi && TELA_VELHA.includes(e.codigo)) {
        setConfirmando(null);
        setAviso(mensagemDeErro(e));
        carga.recarregar();
      } else setErro(explicar(e));
    } finally {
      setExecutando(false);
    }
  }

  const semProdutos = previa?.avisos.length ?? 0;
  const confirmacao = confirmando && CONFIRMACAO[confirmando];
  return (
    <div className="u-stack" style={{ maxWidth: '48rem' }}>
      {aviso && <Alerta tom="warning" aoFechar={() => setAviso(null)}>{aviso}</Alerta>}
      {/* O erro da recarga não some calado: a situação na tela pode ser a de antes. */}
      {carga.erro && <Alerta tom="danger" acao={<Botao variante="outline-primary" tamanho="sm" onClick={carga.recarregar}>Tentar de novo</Botao>}>Não foi possível atualizar a situação. O que aparece abaixo pode estar desatualizado.</Alerta>}
      <Cartao titulo="Produtos e serviços na base de conhecimento" descricao="Leva o texto do cadastro da empresa para a base. São dois passos: copiar e, depois de conferir, passar a usar a base.">
        <div className="u-stack">
          <div className="u-row"><span>Situação:</span><Selo status={SITUACAO[situacao.estado].status}>{SITUACAO[situacao.estado].rotulo}</Selo></div>
          <p>{descricaoDaSituacao(situacao)}</p>
          <div className="u-row">
            {situacao.estado === 'ORIGEM' && <Botao onClick={() => pedir('copiar')}>Copiar para a base</Botao>}
            {situacao.estado === 'COPIADO' && (
              <>
                <Botao onClick={() => pedir('cortar')} disabled={!previa?.pronto || carga.recarregando} aria-describedby={previa?.pronto ? undefined : 'produtos-pendencias'}>Passar a usar a base</Botao>
                <Botao variante="secondary" onClick={() => pedir('descartar')} disabled={carga.recarregando}>Descartar a cópia</Botao>
              </>
            )}
            {situacao.estado === 'CORTADO' && <Botao variante="secondary" onClick={() => pedir('reverter')} disabled={carga.recarregando}>Voltar para o cadastro</Botao>}
          </div>
        </div>
      </Cartao>
      {previa && <Previa previa={previa} atualizando={carga.recarregando} aoAtualizar={() => { setAviso(null); carga.recarregar(); }} />}
      <ModalConfirmacao
        aberto={confirmacao !== null}
        aoFechar={() => setConfirmando(null)}
        aoConfirmar={executar}
        carregando={executando}
        erro={erro}
        destrutivo={confirmando === 'descartar'}
        titulo={confirmacao?.titulo ?? ''}
        rotuloConfirmar={confirmacao?.botao}
        descricao={
          <div className="u-stack">
            <p>{confirmacao?.texto}</p>
            {confirmando === 'cortar' && semProdutos > 0 && (
              <p><strong>{semProdutos === 1 ? '1 agente deixa de receber os produtos' : `${semProdutos} agentes deixam de receber os produtos`}</strong>, porque {semProdutos === 1 ? 'não tem' : 'não têm'} o card Produtos e serviços: {previa?.avisos.map((a) => a.agenteNome).join(', ')}.</p>
            )}
          </div>
        }
      />
    </div>
  );
}

function descricaoDaSituacao(s: ProdutosNaBase): string {
  if (s.estado === 'ORIGEM') return 'Os agentes recebem o texto do cadastro da empresa.';
  if (s.estado === 'COPIADO') return `O texto está na revisão ${s.numeroRevisaoDaCopia} da base, copiado em ${formatarData(s.copiadoEm)}. Os agentes continuam recebendo o texto do cadastro. Enquanto isso, ninguém pode editar esse texto, nem no cadastro nem na base.`;
  return 'Os agentes consultam a base. O texto do cadastro fica guardado e não é mais enviado aos agentes.';
}

function Previa({ previa, atualizando, aoAtualizar }: { previa: PreviaCorte; atualizando: boolean; aoAtualizar: () => void }) {
  return (
    <Cartao titulo="Prévia da mudança" descricao="O que acontece com cada agente quando a empresa passar a usar a base.">
      <div className="u-stack">
        {previa.pronto ? (
          <p id="produtos-pendencias">Nenhuma pendência. A empresa já pode passar a usar a base.</p>
        ) : (
          <Lista id="produtos-pendencias" titulo="O que falta resolver">
            {previa.bloqueios.map((b) => <li key={`${b.codigo}-${b.agenteId ?? ''}`}>{b.agenteNome && <strong>{b.agenteNome}: </strong>}{b.orientacao}</li>)}
          </Lista>
        )}
        {previa.avisos.length > 0 && (
          <Lista titulo="Agentes que deixam de receber os produtos">
            {previa.avisos.map((a) => <li key={a.agenteId}><strong>{a.agenteNome}: </strong>{a.orientacao}</li>)}
          </Lista>
        )}
        {previa.agentes.length > 0 && (
          <Lista titulo="Agentes com o card Produtos e serviços">
            {previa.agentes.map((a) => <li key={a.agenteId}><strong>{a.nome}: </strong>nas conversas, {vinculo(a.publicada)}; no rascunho, {vinculo(a.rascunho)}.</li>)}
          </Lista>
        )}
        <div><Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={aoAtualizar} carregando={atualizando} textoCarregando="Atualizando...">Atualizar a prévia</Botao></div>
      </div>
    </Cartao>
  );
}

function vinculo({ vinculada, numeroRevisao }: SituacaoVinculoCorte): string {
  return vinculada ? `usa a revisão ${numeroRevisao}` : 'não usa a base';
}

function Lista({ id, titulo, children }: { id?: string; titulo: string; children: ReactNode }) {
  return (
    <section id={id} aria-label={titulo}>
      <h3 style={{ marginBottom: 'var(--up-space-2)', fontWeight: 'var(--up-font-weight-medium)', color: 'var(--up-text-heading)' }}>{titulo}</h3>
      <ul className="u-stack" style={{ margin: 0, paddingLeft: 'var(--up-space-5)', listStyle: 'disc' }}>{children}</ul>
    </section>
  );
}
