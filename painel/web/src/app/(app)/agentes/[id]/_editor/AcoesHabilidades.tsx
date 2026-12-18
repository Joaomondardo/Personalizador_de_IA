'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Abas, Alerta, AreaTexto, Botao, Busca, CaixaSelecao, Campo, Chip, Entrada, GrupoRadio, Icone, LinkTexto, Modal, ModalConfirmacao, Radio, Select, Selo } from '@/componentes';
import { catalogoCanalApi, catalogoCrmApi, type ItemCatalogo, type PainelCrm, type RecursoCanal } from '../../../../_api/catalogo-canal';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import {
  HAB_ANOTAR_CARD,
  HAB_CONCLUIR,
  HAB_CONTATO,
  HAB_CRM,
  HAB_MOVER_CARD,
  HAB_RESULTADO_CARD,
  HAB_TRANSFERIR_ATENDENTE,
  HAB_TRANSFERIR_EQUIPE,
  HABILIDADES_DE_CARD_EXISTENTE,
  LIMITES,
  gerarChave,
  lerConcluir,
  resumoLimite,
  CSAT_PADRAO,
  lerContato,
  lerCrm,
  lerEtapas,
  lerMotivos,
  lerResultados,
  lerTransferir,
  montarEnvio,
  problemaDoCampo,
  type AcoesConfig,
  type CampoPersonalizado,
  type Destino,
  type RegraCsat,
  type TipoCampo,
} from './acoes';
import { ValorLeitura } from './Campos';
import { useEditor } from './contexto';

// ---------------------------------------------------------------------------------------------------------------------------------
// Apoio comum
// ---------------------------------------------------------------------------------------------------------------------------------

/** Rola ate o bloco de configuracao da habilidade e leva o foco para ele (usado pelas pendencias). */
export function irParaBloco(chave: string): void {
  const el = document.getElementById(`habilidade-${chave}`);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.focus({ preventScroll: true });
}

/** O usuario pode alterar a configuracao desta habilidade? (a API aplica a mesma regra: perfil libera a habilidade e `habilidades.ativas`.) */
export function useEditavelAcao(chave: string): boolean {
  const { agente, podeEditar, nivel } = useEditor();
  return podeEditar && nivel('habilidades.acoes') === 'edicao' && agente.perfil.habilidades[chave] === 'edicao';
}

/** Leitura e gravacao da entrada de uma habilidade em `habilidades.acoes`. Sempre envia o objeto inteiro, so com entradas completas. */
function useAcao(chave: string) {
  const { config, alterar, agente, nivel, podeEditar, validacao, errosCampo } = useEditor();
  const editavel = useEditavelAcao(chave);
  const acoes: AcoesConfig = config.habilidades?.acoes ?? {};
  const entrada = acoes[chave] ?? {};
  const podeEditarChave = (k: string) => podeEditar && nivel('habilidades.acoes') === 'edicao' && agente.perfil.habilidades[k] === 'edicao';
  const gravar = (nova: Record<string, unknown>, opcoes?: { imediato?: boolean }) => {
    const local: AcoesConfig = { ...acoes, [chave]: nova };
    alterar('habilidades.acoes', local, { enviar: montarEnvio(local, podeEditarChave), imediato: opcoes?.imediato });
  };
  const pendencia = (validacao?.etapas ?? []).flatMap((e) => e.pendencias).find((p) => p.campo === 'habilidades.acoes' && p.referencia === chave);
  return { acoes, entrada, editavel, gravar, pendencia: pendencia?.mensagem, erro: errosCampo['habilidades.acoes'] };
}

const TEXTO_FALHA: Record<RecursoCanal, string> = {
  teams: 'Não foi possível carregar as equipes do Uppchannel. Confira o token em Integração e tente de novo.',
  agents: 'Não foi possível carregar os atendentes do Uppchannel. Confira o token em Integração e tente de novo.',
  tags: 'Não foi possível carregar as etiquetas do Uppchannel. Confira o token em Integração e tente de novo.',
};

/** Catalogo do canal: so busca quando `carregar` e chamado (ao abrir o seletor) e guarda o resultado enquanto a tela estiver aberta. */
function useCatalogo(recurso: RecursoCanal) {
  const { tratarErro } = useSessao();
  const [itens, setItens] = useState<ItemCatalogo[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  const itensRef = useRef(itens);
  itensRef.current = itens;
  const carregar = useCallback(
    (forcar = false) => {
      if (!forcar && itensRef.current) return;
      ctl.current?.abort();
      const c = new AbortController();
      ctl.current = c;
      setCarregando(true);
      setErro(false);
      catalogoCanalApi
        .listar(recurso, c.signal)
        .then((r) => setItens(Array.isArray(r.itens) ? r.itens : []))
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          if (tratarErro(e)) return;
          setErro(true);
        })
        .finally(() => {
          if (!c.signal.aborted) setCarregando(false);
        });
    },
    [recurso, tratarErro],
  );
  useEffect(() => () => ctl.current?.abort(), []);
  return { itens, carregando, erro, carregar, recurso };
}
type Catalogo = ReturnType<typeof useCatalogo>;

function normalizar(t: string) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const MAX_LINHAS = 100;

/** Lista do catalogo com carregando, falha (com "Tentar de novo"), vazio e busca por nome quando a lista e longa. */
function ListaCatalogo({ catalogo, plural, rotuloBusca, linha }: { catalogo: Catalogo; plural: string; rotuloBusca: string; linha: (item: ItemCatalogo) => ReactNode }) {
  const [busca, setBusca] = useState('');
  const { itens, carregando, erro, carregar, recurso } = catalogo;
  if (erro && !itens) {
    return (
      <Alerta
        tom="warning"
        acao={
          <>
            <Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={() => carregar(true)} carregando={carregando}>
              Tentar de novo
            </Botao>{' '}
            <LinkTexto href="/integracao">Abrir Integração</LinkTexto>
          </>
        }
      >
        {TEXTO_FALHA[recurso]}
      </Alerta>
    );
  }
  if (!itens) {
    return (
      <p className="u-help" role="status">
        Carregando {plural} do Uppchannel...
      </p>
    );
  }
  if (itens.length === 0) return <p className="u-help">O Uppchannel ainda não tem {plural} cadastrados.</p>;
  const filtro = normalizar(busca.trim());
  const achados = filtro ? itens.filter((i) => normalizar(i.nome).includes(filtro)) : itens;
  return (
    <div className="u-stack">
      {itens.length > 8 && <Busca valor={busca} aoMudar={setBusca} rotulo={rotuloBusca} placeholder="Buscar por nome" />}
      {achados.length === 0 ? (
        <p className="u-help" role="status">
          Nada encontrado para essa busca.
        </p>
      ) : (
        <ul className="u-agente-escolha">
          {achados.slice(0, MAX_LINHAS).map((i) => (
            <li key={i.id} className="u-agente-escolha__item">
              {linha(i)}
            </li>
          ))}
        </ul>
      )}
      {achados.length > MAX_LINHAS && <p className="u-help">Mostrando os {MAX_LINHAS} primeiros. Use a busca para achar os demais.</p>}
    </div>
  );
}

/** Pendencia devolvida pela API (`ACAO_CONFIGURACAO_INVALIDA`): fica fora do bloco recolhido para nao passar despercebida. */
function Pendencia({ texto }: { texto?: string }) {
  if (!texto) return null;
  return (
    <Alerta tom="warning" titulo="O limite precisa de ajuste">
      {texto}
    </Alerta>
  );
}

const ORIENTACAO: Record<string, string> = {
  [HAB_TRANSFERIR_EQUIPE]: "O agente faz isso quando as instruções mandarem. Ex.: 'Quando terminar a triagem, transfira para a equipe Comercial.' O agente procura a equipe pelo nome no Uppchannel.",
  [HAB_TRANSFERIR_ATENDENTE]: "O agente faz isso quando as instruções mandarem. Ex.: 'Se o contato pedir para falar com a Ana, transfira para a atendente Ana Souza.' O agente procura o atendente pelo nome no Uppchannel.",
  [HAB_CONCLUIR]: "O agente conclui o atendimento quando as instruções mandarem, ou quando o assunto estiver resolvido e o contato não precisar de mais nada. Ex.: 'Se o contato disser que não tem interesse, agradeça e conclua o atendimento.'",
  [HAB_CONTATO]: "O agente grava no cadastro do contato o que as instruções mandarem. Ex.: 'Quando o contato informar o e-mail, grave no cadastro e aplique a etiqueta Interessado.'",
  [HAB_CRM]: "O agente faz isso quando as instruções mandarem. Ex.: 'Depois da triagem, crie um card no painel Vendas, na etapa Novo.'",
  [HAB_MOVER_CARD]: "O agente faz isso quando as instruções mandarem. Ex.: 'Quando o contato pedir proposta, mova o card para a etapa Proposta enviada.'",
  [HAB_ANOTAR_CARD]: "O agente faz isso quando as instruções mandarem. Ex.: 'Ao final da conversa, anote no card um resumo do que o contato pediu.'",
  [HAB_RESULTADO_CARD]: "O agente faz isso quando as instruções mandarem. Ex.: 'Se o contato disser que não tem interesse, marque o card como perdido com o motivo Sem interesse.'",
};

/** Texto fixo logo abaixo da habilidade ligada: o acionamento se escreve no prompt, nao nesta tela. */
function Orientacao({ chave }: { chave: string }) {
  const { irParaEtapa, config } = useEditor();
  const dependeDeCard = HABILIDADES_DE_CARD_EXISTENTE.includes(chave);
  const criarLigada = (config.habilidades?.ativas ?? []).includes(HAB_CRM);
  return (
    <div className="u-stack">
      <p className="u-help">{ORIENTACAO[chave]}</p>
      {dependeDeCard && <p className="u-help">Só funciona no card que o próprio agente criou nesta conversa.</p>}
      {dependeDeCard && !criarLigada && (
        <p className="u-help u-agente-aviso">
          <Icone nome="info" />
          <span>Ligue também 'Criar card no CRM', senão o agente não terá card para usar.</span>
        </p>
      )}
      <div>
        <Botao variante="ghost" tamanho="sm" iconeFinal="chevron-direita" onClick={() => irParaEtapa('comportamento')}>
          Ir para Comportamento
        </Botao>
      </div>
    </div>
  );
}

/** Configuracao opcional recolhida: nasce aberta so quando ja existe limite gravado (ou a API apontou problema). */
function LimiteOpcional({
  chave,
  titulo,
  editavel,
  pendencia,
  rotuloRemover,
  textoRemover,
  textoSemLimite = 'Sem limite: o agente pode usar qualquer item da empresa.',
  entrada,
  aoRemover,
  children,
}: {
  chave: string;
  titulo: string;
  editavel: boolean;
  pendencia?: string;
  rotuloRemover: string;
  textoRemover: string;
  textoSemLimite?: string;
  entrada: Record<string, unknown>;
  aoRemover: () => void;
  children: ReactNode;
}) {
  const resumo = resumoLimite(chave, entrada);
  const tem = resumo !== null;
  const [aberto, setAberto] = useState(() => tem || !!pendencia);
  const [confirmando, setConfirmando] = useState(false);
  const idPainel = `limite-${chave}`;
  // Quem so le: sem limite nao ha o que mostrar alem do aviso; com limite, a lista aparece sempre.
  if (!editavel) {
    return tem ? (
      <div className="u-stack">
        <p className="u-help">{resumo}</p>
        {children}
      </div>
    ) : (
      <p className="u-help">{textoSemLimite}</p>
    );
  }
  return (
    <div className="u-stack">
      <div>
        <Botao variante="ghost" tamanho="sm" icone={aberto ? 'chevron-baixo' : 'chevron-direita'} aria-expanded={aberto} aria-controls={idPainel} onClick={() => setAberto((v) => !v)}>
          {titulo}
        </Botao>
        {tem && <span className="u-help"> {resumo}</span>}
      </div>
      <div id={idPainel} hidden={!aberto} className="u-stack">
        {aberto && (
          <>
            {children}
            {tem && (
              <div>
                <Botao variante="outline-primary" tamanho="sm" onClick={() => setConfirmando(true)}>
                  {rotuloRemover}
                </Botao>
              </div>
            )}
          </>
        )}
      </div>
      <ModalConfirmacao
        aberto={confirmando}
        aoFechar={() => setConfirmando(false)}
        aoConfirmar={() => {
          setConfirmando(false);
          aoRemover();
        }}
        titulo={`${rotuloRemover}?`}
        descricao={textoRemover}
        rotuloConfirmar={rotuloRemover}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Transferir (para equipe e para atendente)
// ---------------------------------------------------------------------------------------------------------------------------------

/** Tipos de destino que cada habilidade de transferencia aceita. */
function tiposDaHabilidade(chave: string): Array<'equipe' | 'atendente'> {
  return chave === HAB_TRANSFERIR_ATENDENTE ? ['atendente'] : ['equipe'];
}

function SeletorDestino({ aberto, aoFechar, destinos, tipos, aoEscolher }: { aberto: boolean; aoFechar: () => void; destinos: Destino[]; tipos: Array<'equipe' | 'atendente'>; aoEscolher: (tipo: 'equipe' | 'atendente', item: ItemCatalogo) => void }) {
  const [aba, setAba] = useState<'equipe' | 'atendente'>(tipos[0]!);
  const equipes = useCatalogo('teams');
  const atendentes = useCatalogo('agents');
  const atual = aba === 'equipe' ? equipes : atendentes;
  const carregarAtual = atual.carregar;
  // Busca so ao abrir (e ao trocar de aba): nada e pedido ao canal enquanto o seletor esta fechado.
  useEffect(() => {
    if (aberto) carregarAtual();
  }, [aberto, carregarAtual]);
  const cheio = destinos.length >= LIMITES.destinos;
  const umTipo = tipos.length === 1;
  const lista = (
    <>
      {cheio && <p className="u-help">Você chegou ao limite de {LIMITES.destinos} destinos. Remova um para adicionar outro.</p>}
      <ListaCatalogo
        key={aba}
        catalogo={atual}
        plural={aba === 'equipe' ? 'equipes' : 'atendentes'}
        rotuloBusca={aba === 'equipe' ? 'Buscar equipe' : 'Buscar atendente'}
        linha={(item) => {
          const jaTem = destinos.some((d) => d.id === item.id);
          return (
            <>
              <span className="u-agente-escolha__nome">{item.nome}</span>
              {jaTem ? (
                <Selo>Já adicionado</Selo>
              ) : (
                <Botao variante="outline-primary" tamanho="sm" icone="mais" disabled={cheio} onClick={() => aoEscolher(aba, item)} aria-label={`Adicionar ${item.nome}`}>
                  Adicionar
                </Botao>
              )}
            </>
          );
        }}
      />
    </>
  );
  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={umTipo ? (aba === 'equipe' ? 'Adicionar equipe' : 'Adicionar atendente') : 'Adicionar destino'}
      descricao={umTipo ? (aba === 'equipe' ? 'Escolha uma equipe do Uppchannel para a qual o agente poderá transferir.' : 'Escolha um atendente do Uppchannel para o qual o agente poderá transferir.') : 'Escolha uma equipe ou um atendente do Uppchannel para o qual o agente poderá transferir.'}
      tamanho="md"
      rodape={
        <Botao variante="secondary" onClick={aoFechar}>
          Fechar
        </Botao>
      }
    >
      <div className="u-stack">
        {umTipo ? (
          lista
        ) : (
          <>
            <Abas
              rotulo="Tipo de destino"
              prefixoId="destino"
              ativa={aba}
              aoMudar={setAba}
              itens={[
                { id: 'equipe', rotulo: 'Equipe' },
                { id: 'atendente', rotulo: 'Atendente' },
              ]}
            />
            <div role="tabpanel" id={`destino-painel-${aba}`} aria-labelledby={`destino-aba-${aba}`} className="u-stack">
              {lista}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function BlocoTransferir({ chave }: { chave: string }) {
  const { entrada, editavel, gravar, pendencia, erro } = useAcao(chave);
  const destinos = lerTransferir({ [chave]: entrada }, chave);
  const tipos = tiposDaHabilidade(chave);
  const unico = tipos.length === 1 ? tipos[0] : undefined;
  const nomeUnico = unico === 'equipe' ? { sing: 'equipe', plural: 'equipes', art: 'uma' } : { sing: 'atendente', plural: 'atendentes', art: 'um' };
  const alvo = unico ? nomeUnico.plural : 'equipes ou atendentes';
  const [seletor, setSeletor] = useState(false);

  const salvar = (novos: Destino[], imediato = true) => gravar({ ...entrada, destinos: novos }, { imediato });
  function adicionar(tipo: 'equipe' | 'atendente', item: ItemCatalogo) {
    const gerada = gerarChave(item.nome, destinos.map((d) => d.chave), tipo);
    const base = { chave: gerada, id: item.id, nome: item.nome.trim().slice(0, LIMITES.nome) };
    salvar([...destinos, base]);
    setSeletor(false);
  }

  return (
    <>
      <Pendencia texto={pendencia} />
      <LimiteOpcional
        chave={chave}
        titulo="Limitar o que o agente pode usar (opcional)"
        editavel={editavel}
        entrada={entrada}
        rotuloRemover="Remover limite"
        textoRemover={`O agente poderá transferir para qualquer ${unico ? nomeUnico.sing : 'equipe ou atendente'} da empresa. A lista será apagada.`}
        textoSemLimite={`Sem limite: o agente pode transferir para qualquer ${unico ? nomeUnico.sing : 'equipe ou atendente'} da empresa.`}
        aoRemover={() => gravar({ ...entrada, destinos: [] }, { imediato: true })}
      >
        <div className="u-stack">
          <div>
            <h4 className="u-agente-acao__titulo">{unico ? `Para quais ${alvo} o agente pode transferir` : 'Para onde o agente pode transferir'}</h4>
            <p className="u-help">
              Sem nada aqui, o agente pode transferir para qualquer {unico ? nomeUnico.sing : 'equipe ou atendente'} da empresa. Adicione {unico ? alvo : 'destinos'} para restringir.
            </p>
          </div>
          {destinos.length === 0 && <p className="u-agente-lista__vazio">{unico ? `Nenhum${unico === 'equipe' ? 'a' : ''} ${nomeUnico.sing} na lista: sem limite.` : 'Nenhum destino na lista: sem limite.'}</p>}
          {destinos.length > 0 && (
            <ul className="u-agente-destinos">
              {destinos.map((d, i) => (
                <li key={d.chave} className="u-agente-destino">
                  <div className="u-agente-destino__topo">
                    <span className="u-agente-destino__nome">{d.nome}</span>
                    {editavel && <Botao soIcone icone="lixeira" variante="ghost" tamanho="sm" aria-label={`Remover ${unico ? nomeUnico.sing : 'destino'} ${d.nome}`} onClick={() => salvar(destinos.filter((_, j) => j !== i))} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {erro && (
            <p className="u-error" role="alert">
              {erro}
            </p>
          )}
          {editavel && (
            <div>
              <Botao variante="outline-primary" tamanho="sm" icone="mais" disabled={destinos.length >= LIMITES.destinos} onClick={() => setSeletor(true)}>
                {unico ? `Adicionar ${nomeUnico.sing}` : 'Adicionar destino'}
              </Botao>
            </div>
          )}
        </div>
      </LimiteOpcional>
      {editavel && <SeletorDestino aberto={seletor} aoFechar={() => setSeletor(false)} destinos={destinos} tipos={tipos} aoEscolher={adicionar} />}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Concluir atendimento
// ---------------------------------------------------------------------------------------------------------------------------------

const OPCOES_CSAT: Array<{ valor: RegraCsat; rotulo: string }> = [
  { valor: 'INTERACTION_ONLY', rotulo: 'Padrão: só quando um atendente participou' },
  { valor: 'ALWAYS', rotulo: 'Sempre' },
  { valor: 'NEVER', rotulo: 'Nunca' },
];

function BlocoConcluir() {
  const { acoes, entrada, editavel, gravar, pendencia, erro } = useAcao(HAB_CONCLUIR);
  const csat = lerConcluir(acoes);
  return (
    <>
      <Pendencia texto={pendencia} />
      <LimiteOpcional
        chave={HAB_CONCLUIR}
        titulo="Ajustar a pesquisa de satisfação (opcional)"
        editavel={editavel}
        entrada={entrada}
        textoSemLimite="Pesquisa de satisfação no padrão: só quando um atendente participou."
        rotuloRemover="Voltar ao padrão"
        textoRemover="A pesquisa de satisfação volta ao padrão do Uppchannel: só quando um atendente participou."
        aoRemover={() => gravar({}, { imediato: true })}
      >
        {editavel ? (
          <GrupoRadio rotulo="Pesquisa de satisfação ao concluir" valor={csat ?? CSAT_PADRAO} aoMudar={(v) => gravar({ ...entrada, csat: v }, { imediato: true })}>
            {OPCOES_CSAT.map((o) => (
              <Radio key={o.valor} valor={o.valor} rotulo={o.rotulo} />
            ))}
          </GrupoRadio>
        ) : (
          <ValorLeitura rotulo="Pesquisa de satisfação ao concluir" valor={OPCOES_CSAT.find((o) => o.valor === (csat ?? CSAT_PADRAO))?.rotulo} />
        )}
        {erro && (
          <p className="u-error" role="alert">
            {erro}
          </p>
        )}
      </LimiteOpcional>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Atualizar contato
// ---------------------------------------------------------------------------------------------------------------------------------

const TIPOS_CAMPO = [
  { valor: 'texto', rotulo: 'Texto' },
  { valor: 'numero', rotulo: 'Número' },
  { valor: 'opcao', rotulo: 'Opção' },
] as const;
const ROTULO_TIPO_CAMPO: Record<TipoCampo, string> = { texto: 'Texto', numero: 'Número', opcao: 'Opção' };

function SeletorEtiquetas({ aberto, aoFechar, selecionadas, aoAlternar }: { aberto: boolean; aoFechar: () => void; selecionadas: Array<{ id: string }>; aoAlternar: (item: ItemCatalogo, marcar: boolean) => void }) {
  const catalogo = useCatalogo('tags');
  const carregar = catalogo.carregar;
  useEffect(() => {
    if (aberto) carregar();
  }, [aberto, carregar]);
  const cheio = selecionadas.length >= LIMITES.etiquetas;
  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Etiquetas que o agente pode aplicar"
      descricao="Marque as etiquetas do Uppchannel que o agente pode colocar no contato. Ele só acrescenta, nunca remove."
      tamanho="md"
      rodape={
        <Botao variante="primary" onClick={aoFechar}>
          Concluir
        </Botao>
      }
    >
      <div className="u-stack">
        {cheio && <p className="u-help">Você chegou ao limite de {LIMITES.etiquetas} etiquetas.</p>}
        <ListaCatalogo
          catalogo={catalogo}
          plural="etiquetas"
          rotuloBusca="Buscar etiqueta"
          linha={(item) => {
            const marcada = selecionadas.some((s) => s.id === item.id);
            return <CaixaSelecao rotulo={item.nome} checked={marcada} disabled={!marcada && cheio} onChange={(e) => aoAlternar(item, e.target.checked)} />;
          }}
        />
      </div>
    </Modal>
  );
}

function BlocoContato() {
  const { entrada, editavel, gravar, pendencia, erro } = useAcao(HAB_CONTATO);
  const c = lerContato({ [HAB_CONTATO]: entrada });
  const etiquetas = c.etiquetas ?? [];
  const campos = c.campos ?? [];
  const [seletor, setSeletor] = useState(false);

  const salvar = (mudanca: Record<string, unknown>, imediato = true) => gravar({ ...entrada, ...mudanca }, { imediato });
  const alternarEtiqueta = (item: ItemCatalogo, marcar: boolean) => {
    if (!marcar) return salvar({ etiquetas: etiquetas.filter((e) => e.id !== item.id) });
    const chave = gerarChave(item.nome, etiquetas.map((e) => e.chave), 'etiqueta');
    salvar({ etiquetas: [...etiquetas, { chave, id: item.id, nome: item.nome.trim().slice(0, LIMITES.nome) }] });
  };
  const mudarCampo = (i: number, mudanca: Partial<CampoPersonalizado>, imediato = false) => salvar({ campos: campos.map((x, j) => (j === i ? { ...x, ...mudanca } : x)) }, imediato);

  const liberados: Array<{ chave: 'permitirNome' | 'permitirEmail' | 'permitirAnotacao'; rotulo: string }> = [
    { chave: 'permitirNome', rotulo: 'Nome' },
    { chave: 'permitirEmail', rotulo: 'E-mail' },
    { chave: 'permitirAnotacao', rotulo: 'Anotação interna' },
  ];

  return (
    <>
      <Pendencia texto={pendencia} />
      <LimiteOpcional
        chave={HAB_CONTATO}
        titulo="Limitar o que o agente pode usar (opcional)"
        editavel={editavel}
        entrada={entrada}
        rotuloRemover="Remover limite"
        textoRemover="O agente poderá gravar qualquer dado do cadastro e usar qualquer etiqueta ou campo da empresa. As escolhas desta lista serão apagadas."
        aoRemover={() => gravar({}, { imediato: true })}
      >
      <div className="u-stack">
        <p className="u-help">Sem nada aqui, o agente pode gravar qualquer dado do contato e usar qualquer etiqueta ou campo da empresa. Com o limite ligado, só vale o que estiver marcado ou na lista.</p>
        <fieldset className="u-agente-lista">
          <legend className="u-label">O que o agente pode gravar no cadastro do contato</legend>
          {editavel ? (
            liberados.map((l) => <CaixaSelecao key={l.chave} rotulo={l.rotulo} checked={c[l.chave] === true} onChange={(e) => salvar({ [l.chave]: e.target.checked })} />)
          ) : (
            <p className="u-agente-leitura">{liberados.filter((l) => c[l.chave] === true).map((l) => l.rotulo).join(', ') || 'Nada liberado'}</p>
          )}
        </fieldset>
        <Alerta tom="info">O agente grava o que o contato informar na conversa, mesmo que já exista um valor.</Alerta>

        <div className="u-stack">
          <div>
            <h4 className="u-agente-acao__titulo">Etiquetas que o agente pode aplicar</h4>
            <p className="u-help">O agente só acrescenta etiquetas ao contato. Ele nunca remove as que já existem.</p>
          </div>
          {etiquetas.length === 0 ? (
            <p className="u-agente-lista__vazio">Nenhuma etiqueta liberada.</p>
          ) : (
            <ul className="u-agente-chips">
              {etiquetas.map((e) => (
                <li key={e.chave}>
                  <Chip aoRemover={editavel ? () => salvar({ etiquetas: etiquetas.filter((x) => x.chave !== e.chave) }) : undefined} rotuloRemover={`Remover etiqueta ${e.nome}`}>
                    {e.nome}
                  </Chip>
                </li>
              ))}
            </ul>
          )}
          {editavel && (
            <div>
              <Botao variante="outline-primary" tamanho="sm" icone="mais" onClick={() => setSeletor(true)}>
                Escolher etiquetas
              </Botao>
            </div>
          )}
        </div>

        <div className="u-stack">
          <div>
            <h4 className="u-agente-acao__titulo">Campos personalizados</h4>
            <p className="u-help">Informe a chave do campo personalizado, a mesma que aparece no Uppchannel. O nome é só para o agente entender o que gravar.</p>
          </div>
          {campos.length === 0 && <p className="u-agente-lista__vazio">Nenhum campo liberado.</p>}
          {campos.length > 0 && (
            <ul className="u-agente-destinos">
              {campos.map((f, i) => {
                const problema = editavel ? problemaDoCampo(f, campos) : null;
                return (
                  <li key={i} className="u-agente-destino">
                    {editavel ? (
                      <>
                        <div className="u-agente-destino__topo">
                          <span className="u-agente-destino__nome">{f.nome?.trim() || `Campo ${i + 1}`}</span>
                          <Botao soIcone icone="lixeira" variante="ghost" tamanho="sm" aria-label={`Remover campo ${f.nome?.trim() || i + 1}`} onClick={() => salvar({ campos: campos.filter((_, j) => j !== i) })} />
                        </div>
                        <div className="u-agente-campo-grade">
                          <Campo rotulo="Chave no Uppchannel" obrigatorio>
                            <Entrada value={f.chave ?? ''} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => mudarCampo(i, { chave: e.target.value })} />
                          </Campo>
                          <Campo rotulo="Nome exibido" obrigatorio>
                            <Entrada value={f.nome ?? ''} maxLength={LIMITES.nome} autoComplete="off" onChange={(e) => mudarCampo(i, { nome: e.target.value })} />
                          </Campo>
                          <Campo rotulo="Tipo">
                            <Select opcoes={TIPOS_CAMPO} valor={f.tipo ?? 'texto'} aoMudar={(v) => v && mudarCampo(i, { tipo: v }, true)} />
                          </Campo>
                        </div>
                        {f.tipo === 'opcao' && (
                          <Campo rotulo="Opções" obrigatorio ajuda="Uma opção por linha. O agente só pode gravar uma delas.">
                            <AreaTexto rows={3} value={(f.opcoes ?? []).join('\n')} onChange={(e) => mudarCampo(i, { opcoes: e.target.value.split('\n') })} />
                          </Campo>
                        )}
                        {problema && (
                          <p className="u-help u-agente-aviso">
                            <Icone nome="info" />
                            <span>Este campo ainda não é salvo: {problema.charAt(0).toLowerCase()}{problema.slice(1)}</span>
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="u-agente-destino__topo">
                          <Selo>{ROTULO_TIPO_CAMPO[f.tipo] ?? f.tipo}</Selo>
                          <span className="u-agente-destino__nome">{f.nome}</span>
                        </div>
                        <p className="u-help">Chave: {f.chave}{f.tipo === 'opcao' && f.opcoes?.length ? `. Opções: ${f.opcoes.join(', ')}` : ''}</p>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {editavel && (
            <div>
              <Botao variante="outline-primary" tamanho="sm" icone="mais" disabled={campos.length >= LIMITES.campos} onClick={() => salvar({ campos: [...campos, { chave: '', nome: '', tipo: 'texto' }] })}>
                Adicionar campo
              </Botao>
            </div>
          )}
        </div>
        {erro && (
          <p className="u-error" role="alert">
            {erro}
          </p>
        )}
      </div>
      </LimiteOpcional>
      {editavel && <SeletorEtiquetas aberto={seletor} aoFechar={() => setSeletor(false)} selecionadas={etiquetas} aoAlternar={alternarEtiqueta} />}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Registrar no CRM
// ---------------------------------------------------------------------------------------------------------------------------------

/** Busca um recurso do CRM quando `chave` existe (e de novo quando ela muda ou em "Tentar de novo"). `chave` nula = nao busca. */
function useCargaCrm<T>(chave: string | null, buscar: (sinal: AbortSignal) => Promise<T>) {
  const { tratarErro } = useSessao();
  const [dados, setDados] = useState<T | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const buscarRef = useRef(buscar);
  buscarRef.current = buscar;
  useEffect(() => {
    setDados(null);
    setErro(false);
    if (!chave) {
      setCarregando(false);
      return;
    }
    const c = new AbortController();
    setCarregando(true);
    buscarRef
      .current(c.signal)
      .then((r) => setDados(r))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        if (tratarErro(e)) return;
        setErro(true);
      })
      .finally(() => {
        if (!c.signal.aborted) setCarregando(false);
      });
    return () => c.abort();
  }, [chave, tentativa, tratarErro]);
  return { dados, carregando, erro, recarregar: () => setTentativa((n) => n + 1) };
}

function FalhaCrm({ texto, carregando, aoTentar }: { texto: string; carregando: boolean; aoTentar: () => void }) {
  return (
    <Alerta
      tom="warning"
      acao={
        <>
          <Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={aoTentar} carregando={carregando}>
            Tentar de novo
          </Botao>{' '}
          <LinkTexto href="/integracao">Abrir Integração</LinkTexto>
        </>
      }
    >
      {texto}
    </Alerta>
  );
}

/** Lista de paineis do CRM (so busca quando o usuario pode editar). */
function usePaineis(editavel: boolean) {
  const paineis = useCargaCrm<{ itens: ItemCatalogo[] }>(editavel ? 'paineis' : null, (sinal) => catalogoCrmApi.paineis(sinal));
  const itens = Array.isArray(paineis.dados?.itens) ? paineis.dados!.itens : [];
  return { ...paineis, itens };
}

function FalhaPaineis({ paineis }: { paineis: ReturnType<typeof usePaineis> }) {
  if (paineis.erro) return <FalhaCrm texto="Não foi possível carregar os painéis do CRM do Uppchannel. Confira o token em Integração e tente de novo." carregando={paineis.carregando} aoTentar={paineis.recarregar} />;
  if (!paineis.carregando && paineis.dados && paineis.itens.length === 0) return <p className="u-help">O Uppchannel ainda não tem painéis de CRM. Crie um por lá e volte aqui.</p>;
  return null;
}

/** Criar card no CRM: painel e etapas em que o agente pode criar o card. */
function BlocoCrm() {
  const { entrada, editavel, gravar, pendencia, erro } = useAcao(HAB_CRM);
  const { painel, etapas } = lerCrm({ [HAB_CRM]: entrada });
  const [trocar, setTrocar] = useState<ItemCatalogo | null>(null);
  const [aviso, setAviso] = useState('');

  const paineis = usePaineis(editavel);
  const detalhe = useCargaCrm<PainelCrm>(editavel && painel?.id ? painel.id : null, (sinal) => catalogoCrmApi.painel(painel!.id, sinal));
  const etapasDoPainel = Array.isArray(detalhe.dados?.etapas) ? detalhe.dados!.etapas : [];

  const salvar = (mudanca: Record<string, unknown>, imediato = true) => gravar({ ...entrada, ...mudanca }, { imediato });

  // Trocar de painel limpa as etapas (os ids sao do painel antigo).
  const aplicarPainel = (item: ItemCatalogo) => {
    gravar({ ...entrada, painel: { id: item.id, nome: item.nome.trim().slice(0, LIMITES.nome) }, etapas: [] }, { imediato: true });
    setTrocar(null);
    setAviso('');
  };
  const escolherPainel = (id: string) => {
    if (!id || id === painel?.id) return;
    const item = paineis.itens.find((p) => p.id === id);
    if (!item) return;
    if (etapas.length > 0) setTrocar(item);
    else aplicarPainel(item);
  };
  const adicionarEtapa = (id: string) => {
    const item = etapasDoPainel.find((e) => e.id === id);
    if (!item || etapas.some((e) => e.id === item.id)) return;
    const chave = gerarChave(item.nome, etapas.map((e) => e.chave), 'etapa');
    salvar({ etapas: [...etapas, { chave, id: item.id, nome: item.nome.trim().slice(0, LIMITES.nome) }] });
  };
  const removerEtapa = (i: number) => {
    salvar({ etapas: etapas.filter((_, j) => j !== i) });
    setAviso(`${etapas[i]!.nome} removida.`);
  };

  const opcoesPaineis = paineis.itens.map((p) => ({ valor: p.id, rotulo: p.nome }));
  if (painel && !opcoesPaineis.some((o) => o.valor === painel.id)) opcoesPaineis.unshift({ valor: painel.id, rotulo: painel.nome });
  const opcoesEtapas = etapasDoPainel.filter((e) => !etapas.some((x) => x.id === e.id)).map((e) => ({ valor: e.id, rotulo: e.nome }));

  return (
    <>
      <Pendencia texto={pendencia} />
      <LimiteOpcional
        chave={HAB_CRM}
        titulo="Limitar o que o agente pode usar (opcional)"
        editavel={editavel}
        entrada={entrada}
        rotuloRemover="Remover limite"
        textoRemover="O agente poderá criar o card em qualquer painel e etapa do CRM da empresa. As escolhas desta lista serão apagadas."
        textoSemLimite="Sem limite: o agente pode criar o card em qualquer painel e etapa do CRM da empresa."
        aoRemover={() => gravar({ ...entrada, painel: undefined, etapas: [] }, { imediato: true })}
      >
        <div className="u-stack">
          <div>
            <p className="u-help">Sem nada aqui, o agente pode usar qualquer painel e etapa do CRM da empresa. Escolha o painel e as etapas para restringir; o limite só vale com painel e ao menos uma etapa.</p>
            <p className="u-help">O agente cria um card por conversa. O agente não informa valor do negócio.</p>
          </div>

          <div className="u-stack">
            <h4 className="u-agente-acao__titulo">Painel do CRM</h4>
            {editavel ? (
              <>
                <Campo rotulo="Painel">
                  <Select opcoes={opcoesPaineis} valor={painel?.id ?? null} aoMudar={escolherPainel} placeholder="Escolha o painel" carregando={paineis.carregando} textoVazio="O Uppchannel ainda não tem painéis de CRM." />
                </Campo>
                <FalhaPaineis paineis={paineis} />
              </>
            ) : (
              <ValorLeitura rotulo="Painel" valor={painel?.nome} />
            )}
          </div>

          <div className="u-stack">
            <div>
              <h4 className="u-agente-acao__titulo">Etapas em que o agente pode criar o card</h4>
              <p className="u-help">O agente só usa as etapas desta lista. A ordem não importa.</p>
            </div>
            {etapas.length === 0 && <p className="u-agente-lista__vazio">{painel ? 'Nenhuma etapa ainda. Adicione ao menos uma para o limite valer.' : 'Escolha o painel para liberar as etapas.'}</p>}
            {etapas.length > 0 && (
              <ul className="u-agente-destinos">
                {etapas.map((e, i) => {
                  const sumiu = editavel && !!detalhe.dados && !etapasDoPainel.some((x) => x.id === e.id);
                  return (
                    <li key={e.chave} className="u-agente-destino">
                      <div className="u-agente-destino__topo">
                        <span className="u-agente-destino__nome">{e.nome}</span>
                        {editavel && <Botao soIcone icone="lixeira" variante="ghost" tamanho="sm" aria-label={`Remover a etapa ${e.nome}`} onClick={() => removerEtapa(i)} />}
                      </div>
                      {sumiu && (
                        <p className="u-help u-agente-aviso">
                          <Icone nome="info" />
                          <span>Esta etapa não aparece mais no painel do Uppchannel. Remova-a ou confira o painel.</span>
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="u-sr-only" role="status">
              {aviso}
            </p>
            {editavel && painel && (
              <>
                {detalhe.erro && <FalhaCrm texto="Não foi possível carregar as etapas do painel. Confira o token em Integração e tente de novo." carregando={detalhe.carregando} aoTentar={detalhe.recarregar} />}
                {detalhe.carregando && (
                  <p className="u-help" role="status">
                    Carregando as etapas do painel...
                  </p>
                )}
                {detalhe.dados && etapasDoPainel.length === 0 && <p className="u-help">Este painel ainda não tem etapas no Uppchannel.</p>}
                {detalhe.dados && etapasDoPainel.length > 0 && (
                  <div>
                    <Campo rotulo="Adicionar etapa">
                      <Select
                        opcoes={opcoesEtapas}
                        valor={null}
                        aoMudar={adicionarEtapa}
                        placeholder={etapas.length >= LIMITES.etapas ? 'Limite de etapas atingido' : 'Escolha uma etapa do painel'}
                        desabilitado={etapas.length >= LIMITES.etapas}
                        textoVazio="Todas as etapas do painel já foram adicionadas."
                      />
                    </Campo>
                  </div>
                )}
              </>
            )}
          </div>

          {erro && (
            <p className="u-error" role="alert">
              {erro}
            </p>
          )}
        </div>
      </LimiteOpcional>
      <ModalConfirmacao
        aberto={!!trocar}
        aoFechar={() => setTrocar(null)}
        aoConfirmar={() => trocar && aplicarPainel(trocar)}
        titulo="Trocar de painel?"
        descricao="As etapas escolhidas serão removidas, porque pertencem ao painel atual. Você escolhe de novo no painel novo."
        rotuloConfirmar="Trocar de painel"
        destrutivo={false}
      />
    </>
  );
}

const TEXTOS_POR_PAINEL = {
  [HAB_MOVER_CARD]: {
    campo: 'etapas' as const,
    titulo: 'Etapas para as quais o agente pode mover o card',
    ajuda: 'O agente só move o card para as etapas desta lista. A ordem não importa.',
    vazio: 'Nenhuma etapa ainda: sem limite.',
    adicionar: 'Adicionar etapa',
    escolha: 'Escolha uma etapa do painel',
    todas: 'Todas as etapas do painel já foram adicionadas.',
    carregando: 'Carregando as etapas do painel...',
    semNoPainel: 'Este painel ainda não tem etapas no Uppchannel.',
    falha: 'Não foi possível carregar as etapas do painel. Confira o token em Integração e tente de novo.',
    remover: 'Remover a etapa',
    prefixoChave: 'etapa',
    max: LIMITES.etapas,
    textoRemover: 'O agente poderá mover o card para qualquer etapa do painel. A lista será apagada.',
    textoSemLimite: 'Sem limite: o agente pode mover o card para qualquer etapa do painel.',
    ajudaPainel: 'Sem nada aqui, o agente pode mover o card para qualquer etapa. Para restringir, escolha um painel só para carregar as etapas e adicione as permitidas. O painel não é salvo.',
    removida: 'removida.',
  },
  [HAB_RESULTADO_CARD]: {
    campo: 'motivos' as const,
    titulo: 'Motivos de perda que o agente pode usar',
    ajuda: 'O agente só marca o card como perdido com um motivo desta lista. Ganho não precisa de motivo.',
    vazio: 'Nenhum motivo ainda: sem limite.',
    adicionar: 'Adicionar motivo',
    escolha: 'Escolha um motivo do painel',
    todas: 'Todos os motivos do painel já foram adicionados.',
    carregando: 'Carregando os motivos de perda...',
    semNoPainel: 'Este painel ainda não tem motivos de perda no Uppchannel.',
    falha: 'Não foi possível carregar os motivos de perda do painel. Confira o token em Integração e tente de novo.',
    remover: 'Remover o motivo',
    prefixoChave: 'motivo',
    max: LIMITES.motivos,
    textoRemover: 'O agente poderá usar qualquer motivo de perda do painel. A lista será apagada.',
    textoSemLimite: 'Sem limite: o agente pode usar qualquer motivo de perda do painel.',
    ajudaPainel: 'Sem nada aqui, o agente pode usar qualquer motivo de perda. Para restringir, escolha um painel só para carregar os motivos e adicione os permitidos. O painel não é salvo.',
    removida: 'removido.',
  },
};

/**
 * Marcar ganho ou perdido: quais resultados o agente pode marcar (os dois por padrão, só ganho ou só perdido; restrição restaurada em 18/12/2026)
 * e, com perdido liberado, o limite opcional de motivos de perda. Ao menos um resultado fica marcado: o último não pode ser desmarcado.
 */
function BlocoResultadoCard() {
  const { entrada, editavel, gravar } = useAcao(HAB_RESULTADO_CARD);
  const liberados = lerResultados({ [HAB_RESULTADO_CARD]: entrada });
  const opcoes: Array<{ valor: 'ganho' | 'perdido'; campo: 'permitirGanho' | 'permitirPerdido'; rotulo: string }> = [
    { valor: 'ganho', campo: 'permitirGanho', rotulo: 'Ganho' },
    { valor: 'perdido', campo: 'permitirPerdido', rotulo: 'Perdido' },
  ];
  const alternar = (campo: 'permitirGanho' | 'permitirPerdido', marcar: boolean) => {
    const { [campo]: _antigo, ...resto } = entrada;
    gravar(marcar ? resto : { ...resto, [campo]: false }, { imediato: true });
  };
  return (
    <>
      <fieldset className="u-agente-lista">
        <legend className="u-label">Resultados que o agente pode marcar</legend>
        {editavel ? (
          <>
            {opcoes.map((o) => {
              const marcado = liberados.includes(o.valor);
              const ultimo = marcado && liberados.length === 1;
              return (
                <CaixaSelecao
                  key={o.valor}
                  rotulo={o.rotulo}
                  checked={marcado}
                  disabled={ultimo}
                  title={ultimo ? 'Deixe ao menos um resultado liberado.' : undefined}
                  onChange={(e) => alternar(o.campo, e.target.checked)}
                />
              );
            })}
            <p className="u-help">Por padrão o agente pode marcar os dois. Deixe ao menos um resultado liberado.</p>
          </>
        ) : (
          <p className="u-agente-leitura">{liberados.length === 2 ? 'Ganho e perdido' : liberados[0] === 'ganho' ? 'Só ganho' : 'Só perdido'}</p>
        )}
      </fieldset>
      {liberados.includes('perdido') ? <BlocoCrmPorPainel chave={HAB_RESULTADO_CARD} /> : <p className="u-help">Com só ganho liberado, o agente não usa motivos de perda.</p>}
    </>
  );
}

/** Mover card e Marcar ganho ou perdido: limite e uma lista (etapas ou motivos) tirada de um painel que so serve para carregar as opcoes. */
function BlocoCrmPorPainel({ chave }: { chave: typeof HAB_MOVER_CARD | typeof HAB_RESULTADO_CARD }) {
  const t = TEXTOS_POR_PAINEL[chave];
  const { entrada, editavel, gravar, pendencia, erro } = useAcao(chave);
  const acoes = { [chave]: entrada };
  const lista: Array<{ chave: string; id: string; nome: string }> = chave === HAB_MOVER_CARD ? lerEtapas(acoes, chave) : lerMotivos(acoes);
  const [painelId, setPainelId] = useState<string | null>(null);
  const [trocar, setTrocar] = useState<ItemCatalogo | null>(null);
  const [aviso, setAviso] = useState('');

  const paineis = usePaineis(editavel);
  const detalhe = useCargaCrm<PainelCrm>(editavel && painelId ? painelId : null, (sinal) => catalogoCrmApi.painel(painelId!, sinal));
  const doPainel: ItemCatalogo[] = (t.campo === 'etapas' ? detalhe.dados?.etapas : detalhe.dados?.motivosPerda) ?? [];
  const doPainelLista = Array.isArray(doPainel) ? doPainel : [];

  const salvar = (novos: typeof lista) => gravar({ ...entrada, [t.campo]: novos }, { imediato: true });
  const escolherPainel = (id: string) => {
    if (!id || id === painelId) return;
    const item = paineis.itens.find((p) => p.id === id);
    if (!item) return;
    // Os itens ja escolhidos sao do painel anterior (o painel nao e salvo): trocar de painel na tela os limpa, depois de confirmar.
    if (painelId && lista.length > 0) setTrocar(item);
    else setPainelId(id);
  };
  const adicionar = (id: string) => {
    const item = doPainelLista.find((e) => e.id === id);
    if (!item || lista.some((e) => e.id === item.id)) return;
    const nova = gerarChave(item.nome, lista.map((e) => e.chave), t.prefixoChave);
    salvar([...lista, { chave: nova, id: item.id, nome: item.nome.trim().slice(0, LIMITES.nome) }]);
  };
  const remover = (i: number) => {
    salvar(lista.filter((_, j) => j !== i));
    setAviso(`${lista[i]!.nome} ${t.removida}`);
  };

  const opcoesPaineis = paineis.itens.map((p) => ({ valor: p.id, rotulo: p.nome }));
  const opcoesItens = doPainelLista.filter((e) => !lista.some((x) => x.id === e.id)).map((e) => ({ valor: e.id, rotulo: e.nome }));

  return (
    <>
      <Pendencia texto={pendencia} />
      <LimiteOpcional
        chave={chave}
        titulo="Limitar o que o agente pode usar (opcional)"
        editavel={editavel}
        entrada={entrada}
        rotuloRemover="Remover limite"
        textoRemover={t.textoRemover}
        textoSemLimite={t.textoSemLimite}
        // Remover o limite de motivos mantém os resultados liberados de Marcar ganho ou perdido.
        aoRemover={() => gravar(Object.fromEntries(Object.entries(entrada).filter(([k]) => k !== t.campo)), { imediato: true })}
      >
        <div className="u-stack">
          <p className="u-help">{t.ajudaPainel}</p>
          {editavel && (
            <div className="u-stack">
              <Campo rotulo="Painel para carregar as opções">
                <Select opcoes={opcoesPaineis} valor={painelId} aoMudar={escolherPainel} placeholder="Escolha o painel" carregando={paineis.carregando} textoVazio="O Uppchannel ainda não tem painéis de CRM." />
              </Campo>
              <FalhaPaineis paineis={paineis} />
            </div>
          )}

          <div className="u-stack">
            <div>
              <h4 className="u-agente-acao__titulo">{t.titulo}</h4>
              <p className="u-help">{t.ajuda}</p>
            </div>
            {lista.length === 0 && <p className="u-agente-lista__vazio">{t.vazio}</p>}
            {lista.length > 0 && (
              <ul className="u-agente-destinos">
                {lista.map((e, i) => (
                  <li key={e.chave} className="u-agente-destino">
                    <div className="u-agente-destino__topo">
                      <span className="u-agente-destino__nome">{e.nome}</span>
                      {editavel && <Botao soIcone icone="lixeira" variante="ghost" tamanho="sm" aria-label={`${t.remover} ${e.nome}`} onClick={() => remover(i)} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="u-sr-only" role="status">
              {aviso}
            </p>
            {editavel && painelId && (
              <>
                {detalhe.erro && <FalhaCrm texto={t.falha} carregando={detalhe.carregando} aoTentar={detalhe.recarregar} />}
                {detalhe.carregando && (
                  <p className="u-help" role="status">
                    {t.carregando}
                  </p>
                )}
                {detalhe.dados && doPainelLista.length === 0 && <p className="u-help">{t.semNoPainel}</p>}
                {detalhe.dados && doPainelLista.length > 0 && (
                  <div>
                    <Campo rotulo={t.adicionar}>
                      <Select opcoes={opcoesItens} valor={null} aoMudar={adicionar} placeholder={lista.length >= t.max ? 'Limite atingido' : t.escolha} desabilitado={lista.length >= t.max} textoVazio={t.todas} />
                    </Campo>
                  </div>
                )}
              </>
            )}
          </div>

          {erro && (
            <p className="u-error" role="alert">
              {erro}
            </p>
          )}
        </div>
      </LimiteOpcional>
      <ModalConfirmacao
        aberto={!!trocar}
        aoFechar={() => setTrocar(null)}
        aoConfirmar={() => {
          if (trocar) {
            salvar([]);
            setPainelId(trocar.id);
          }
          setTrocar(null);
        }}
        titulo="Trocar de painel?"
        descricao={`${t.campo === 'etapas' ? 'As etapas escolhidas serão removidas' : 'Os motivos escolhidos serão removidos'}, porque pertencem ao painel atual. Você escolhe de novo no painel novo.`}
        rotuloConfirmar="Trocar de painel"
        destrutivo={false}
      />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------

/** Bloco de configuracao que abre logo abaixo da habilidade ligada. `null` para habilidades sem configuracao propria. */
export function BlocoAcao({ chave, nome }: { chave: string; nome: string }) {
  let corpo: ReactNode = null;
  if (chave === HAB_TRANSFERIR_EQUIPE || chave === HAB_TRANSFERIR_ATENDENTE) corpo = <BlocoTransferir chave={chave} />;
  else if (chave === HAB_CONCLUIR) corpo = <BlocoConcluir />;
  else if (chave === HAB_CONTATO) corpo = <BlocoContato />;
  else if (chave === HAB_CRM) corpo = <BlocoCrm />;
  else if (chave === HAB_MOVER_CARD) corpo = <BlocoCrmPorPainel chave={chave} />;
  else if (chave === HAB_RESULTADO_CARD) corpo = <BlocoResultadoCard />;
  else if (chave === HAB_ANOTAR_CARD) corpo = <></>; // sem limite: so a orientacao
  if (corpo === null) return null;
  return (
    <div id={`habilidade-${chave}`} tabIndex={-1} role="group" aria-label={`Como usar: ${nome}`} className="u-agente-acao">
      <Orientacao chave={chave} />
      {corpo}
    </div>
  );
}
