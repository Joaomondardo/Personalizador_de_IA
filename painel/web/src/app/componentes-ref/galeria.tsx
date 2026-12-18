'use client';

import { useState, type ReactNode } from 'react';
import {
  Abas, AbasPilula, Alerta, Alternador, AreaTexto, Avatar, BloqueadoPelaUpp, Botao, BotaoLink, Busca, CabecalhoPagina, CaixaSelecao, Campo, CartaoRadio, Cartao, Chip,
  Contador, Entrada, Esqueleto, EsqueletoPagina, EsqueletoTexto, EstadoErro, EstadoSemPermissao, EstadoVazio, Faixa, Gaveta, GrupoRadio, Icone, LinkTexto, Modal,
  ModalConfirmacao, Paginacao, Passos, Radio, Segmentado, Select, SeletorTema, Selo, Tabela, textoContador, useToast, type NomeIcone, type StatusSelo,
} from '@/componentes';

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 'var(--up-space-8)' }}>
      <h3 style={{ fontFamily: 'var(--up-font-display)', fontSize: 'var(--up-font-size-xl)', lineHeight: 'var(--up-line-height-xl)', fontWeight: 600, color: 'var(--up-text-heading)', margin: '0 0 var(--up-space-4)' }}>{titulo}</h3>
      <div className="u-stack" style={{ gap: 'var(--up-space-4)' }}>{children}</div>
    </section>
  );
}

const ICONES: NomeIcone[] = ['busca', 'x', 'check', 'chevron-baixo', 'mais', 'recarregar', 'alerta', 'info', 'sucesso', 'erro', 'olho', 'cadeado', 'usuario', 'usuarios', 'empresa', 'agente', 'livro', 'ajuda', 'sair', 'sol', 'lua', 'monitor', 'menu', 'lixeira', 'editar', 'copiar', 'arquivo', 'caixa', 'faisca'];
const STATUS: StatusSelo[] = ['ativo', 'inativo', 'concluido', 'rascunho', 'pendente', 'erro', 'atrasado', 'info'];
const PAISES = ['Brasil', 'Argentina', 'Chile', 'Colômbia', 'México', 'Peru', 'Uruguai', 'Paraguai', 'Equador', 'Bolívia', 'Venezuela'].map((p) => ({ valor: p.toLowerCase(), rotulo: p }));

interface Linha { id: string; nome: string; perfil: string; status: StatusSelo }
const LINHAS: Linha[] = [
  { id: '1', nome: 'Atendimento geral', perfil: 'Atendimento', status: 'ativo' },
  { id: '2', nome: 'Agente de vendas com um nome muito comprido que precisa quebrar sem estourar a coluna da tabela inteira', perfil: 'Comercial', status: 'rascunho' },
  { id: '3', nome: 'Suporte nível 2', perfil: 'Suporte', status: 'inativo' },
];

function Conteudo() {
  const toast = useToast();
  const [select, setSelect] = useState<string>('');
  const [pais, setPais] = useState<string>('brasil');
  const [alt, setAlt] = useState(true);
  const [marca, setMarca] = useState(true);
  const [radio, setRadio] = useState<string | null>('a');
  const [modo, setModo] = useState<string | null>('simples');
  const [seg, setSeg] = useState('lista');
  const [aba, setAba] = useState('geral');
  const [pilula, setPilula] = useState('um');
  const [pag, setPag] = useState(2);
  const [porPag, setPorPag] = useState(25);
  const [texto, setTexto] = useState('Texto de exemplo');
  const [busca, setBusca] = useState('');
  const [modal, setModal] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [gaveta, setGaveta] = useState(false);
  const [carregandoBtn, setCarregandoBtn] = useState(false);
  const [chips, setChips] = useState(['Comercial', 'Ativo']);

  return (
    <div>
      <Secao titulo="Botões">
        <div className="u-row">
          {(['primary', 'secondary', 'outline-primary', 'ghost', 'destructive'] as const).map((v) => (
            <Botao key={v} variante={v}>{v}</Botao>
          ))}
        </div>
        <div className="u-row">
          <Botao tamanho="sm">Pequeno</Botao>
          <Botao>Médio</Botao>
          <Botao tamanho="lg">Grande</Botao>
          <Botao icone="mais">Com ícone</Botao>
          <Botao disabled>Desabilitado</Botao>
          <Botao variante="secondary" disabled>Desabilitado</Botao>
          <Botao carregando={carregandoBtn} textoCarregando="Salvando..." onClick={() => { setCarregandoBtn(true); setTimeout(() => setCarregandoBtn(false), 1800); }}>Clique para carregar</Botao>
        </div>
        <div className="u-row">
          <Botao soIcone icone="editar" aria-label="Editar" variante="outline-primary" tamanho="sm" />
          <Botao soIcone icone="lixeira" aria-label="Excluir" variante="secondary" />
          <Botao soIcone icone="recarregar" aria-label="Recarregar" variante="secondary" carregando />
          <BotaoLink href="#" variante="outline-primary">Botão que é link</BotaoLink>
          <LinkTexto href="#">Link de texto</LinkTexto>
        </div>
      </Secao>

      <Secao titulo="Selos, contadores e chips">
        <div className="u-row">{STATUS.map((s) => <Selo key={s} status={s} />)}</div>
        <div className="u-row"><Selo>Atendente</Selo><Selo>Administrador</Selo><Contador valor={3} tom="alerta" rotulo="3 não lidos" /><Contador valor={12} /></div>
        <div className="u-row">
          {chips.map((c) => <Chip key={c} rotulo="Filtro:" aoRemover={() => setChips((l) => l.filter((x) => x !== c))} rotuloRemover={`Remover filtro ${c}`}>{c}</Chip>)}
          <Chip rotulo="Perfil:">Somente leitura</Chip>
        </div>
        <div className="u-row"><Avatar nome="Maria Souza" /><Avatar nome="João" tamanho="lg" /><Avatar nome="Equipe Upp Suporte" tamanho="xl" /></div>
      </Secao>

      <Secao titulo="Campos">
        <div className="grid" style={{ display: 'grid', gap: 'var(--up-space-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(min(16rem, 100%), 1fr))' }}>
          <Campo rotulo="Nome do agente" obrigatorio ajuda="Aparece para quem testa o agente."><Entrada placeholder="Ex.: Atendimento geral" /></Campo>
          <Campo rotulo="E-mail" obrigatorio erro="Informe um e-mail válido."><Entrada defaultValue="nao-e-um-email" /></Campo>
          <Campo rotulo="Desabilitado"><Entrada disabled defaultValue="Não editável" /></Campo>
          <Campo rotulo="Com ícone" opcional><Entrada icone="busca" placeholder="Buscar" /></Campo>
          <Campo rotulo="Senha"><Entrada type="password" revelavel defaultValue="segredo1234" /></Campo>
          <Campo rotulo="Com contador" contador={{ atual: texto.length, max: 40 }}><Entrada value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
          <Campo rotulo="Instruções" contador={{ atual: texto.length, max: 200 }} ajuda="Descreva o comportamento esperado."><AreaTexto value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
          <BloqueadoPelaUpp rotulo="Modelo de linguagem" valor="Modelo padrão da Upp" ajuda="Para mudar, fale com a Upp." />
          <BloqueadoPelaUpp rotulo="Limite de agentes" valor="" />
        </div>
        <div style={{ maxWidth: '28rem' }}><Busca valor={busca} aoMudar={setBusca} rotulo="Buscar agentes" placeholder="Buscar agentes" /></div>
      </Secao>

      <Secao titulo="Select (listbox próprio)">
        <div style={{ display: 'grid', gap: 'var(--up-space-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(min(16rem, 100%), 1fr))' }}>
          <Campo rotulo="Perfil" obrigatorio><Select valor={select} aoMudar={setSelect} opcoes={[{ valor: 'a', rotulo: 'Atendimento', descricao: 'Respostas gerais' }, { valor: 'b', rotulo: 'Comercial' }, { valor: 'c', rotulo: 'Indisponível', desabilitada: true }]} opcaoVazia="Nenhum" placeholder="Selecione um perfil" /></Campo>
          <Campo rotulo="País (com busca, mais de 8 opções)"><Select valor={pais} aoMudar={setPais} opcoes={PAISES} /></Campo>
          <Campo rotulo="Com erro" erro="Escolha uma opção."><Select valor="" aoMudar={() => undefined} opcoes={PAISES} /></Campo>
          <Campo rotulo="Desabilitado"><Select valor="brasil" aoMudar={() => undefined} opcoes={PAISES} desabilitado /></Campo>
          <Campo rotulo="Carregando opções"><Select valor="" aoMudar={() => undefined} opcoes={[]} carregando /></Campo>
          <Campo rotulo="Erro ao carregar"><Select valor="" aoMudar={() => undefined} opcoes={[]} erroCarregar="Não foi possível carregar as opções." aoTentarDeNovo={() => toast.info('Tentando de novo')} /></Campo>
          <Campo rotulo="Sem opções"><Select valor="" aoMudar={() => undefined} opcoes={[]} textoVazio="Nenhum perfil cadastrado." /></Campo>
        </div>
      </Secao>

      <Secao titulo="Seleção">
        <div className="u-row" style={{ gap: 'var(--up-space-6)' }}>
          <Alternador marcado={alt} aoMudar={setAlt} rotulo="Agente ativo" descricao="Responde mensagens recebidas." />
          <Alternador marcado={false} aoMudar={() => undefined} rotulo="Desabilitado" desabilitado />
          <CaixaSelecao rotulo="Aceito os termos" checked={marca} onChange={(e) => setMarca(e.target.checked)} />
          <CaixaSelecao rotulo="Desabilitada" disabled />
        </div>
        <GrupoRadio rotulo="Tom de voz" valor={radio} aoMudar={setRadio}>
          <Radio valor="a" rotulo="Formal" descricao="Linguagem mais séria." />
          <Radio valor="b" rotulo="Descontraído" />
          <Radio valor="c" rotulo="Indisponível" desabilitado />
        </GrupoRadio>
        <GrupoRadio rotulo="Modo de criação" valor={modo} aoMudar={setModo}>
          <CartaoRadio valor="simples" rotulo="Modo simples" descricao="Poucas perguntas e um agente pronto." />
          <CartaoRadio valor="avancado" rotulo="Modo avançado" descricao="Controle total sobre cada campo." />
        </GrupoRadio>
        <div className="u-row">
          <Segmentado rotulo="Visualização" valor={seg} aoMudar={setSeg} opcoes={[{ valor: 'lista', rotulo: 'Lista' }, { valor: 'cartoes', rotulo: 'Cartões' }]} />
          <Segmentado rotulo="Escopo" variante="destaque" valor={seg} aoMudar={setSeg} opcoes={[{ valor: 'lista', rotulo: 'Todos' }, { valor: 'cartoes', rotulo: 'Meus' }]} />
        </div>
        <Abas rotulo="Seções" ativa={aba} aoMudar={setAba} itens={[{ id: 'geral', rotulo: 'Geral' }, { id: 'regras', rotulo: 'Regras', contador: 4 }, { id: 'hist', rotulo: 'Histórico' }, { id: 'x', rotulo: 'Bloqueada', desabilitada: true }]} />
        <AbasPilula rotulo="Filtros" ativa={pilula} aoMudar={setPilula} itens={[{ id: 'um', rotulo: 'Todos' }, { id: 'dois', rotulo: 'Publicados' }, { id: 'tres', rotulo: 'Rascunhos' }]} />
        <Passos passos={['Dados', 'Conhecimento', 'Revisão']} atual={1} />
      </Secao>

      <Secao titulo="Cabeçalho de página, cartão e tabela">
        <CabecalhoPagina titulo="Agentes" contador={textoContador(71, 'agente', 'agentes')} acoesSecundarias={<Botao variante="secondary">Importar</Botao>} acaoPrimaria={<Botao icone="mais">Novo agente</Botao>} aoRecarregar={() => toast.info('Recarregado')} />
        <Cartao titulo="Título do cartão" descricao="Descrição curta do conteúdo." acoes={<Botao variante="outline-primary" tamanho="sm">Editar</Botao>} rodape={<><Botao variante="secondary">Cancelar</Botao><Botao>Salvar</Botao></>}>
          Conteúdo do cartão. Texto longo sem espaços: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
        </Cartao>
        <Tabela
          legenda="Agentes de exemplo"
          chave={(l) => l.id}
          linhas={LINHAS}
          selecionadas={new Set(['1'])}
          colunas={[
            { id: 'nome', cabecalho: 'Nome', celula: (l) => l.nome, larguraMinima: '14rem' },
            { id: 'perfil', cabecalho: 'Perfil', celula: (l) => <Selo>{l.perfil}</Selo> },
            { id: 'status', cabecalho: 'Status', celula: (l) => <Selo status={l.status} /> },
            { id: 'acoes', cabecalho: 'Ações', rotuloOculto: true, alinhamento: 'direita', celula: () => <Botao variante="outline-primary" tamanho="sm">Abrir</Botao> },
          ]}
        />
        <Tabela legenda="Carregando" carregando chave={(l: Linha) => l.id} linhas={[]} linhasEsqueleto={3} colunas={[{ id: 'a', cabecalho: 'Nome', celula: (l: Linha) => l.nome }, { id: 'b', cabecalho: 'Perfil', celula: (l: Linha) => l.perfil }]} />
        <Tabela legenda="Vazia" chave={(l: Linha) => l.id} linhas={[]} colunas={[{ id: 'a', cabecalho: 'Nome', celula: (l: Linha) => l.nome }]} />
        <Paginacao pagina={pag} totalPaginas={8} aoMudar={setPag} porPagina={porPag} aoMudarPorPagina={setPorPag} />
      </Secao>

      <Secao titulo="Estados">
        <Cartao semPadding><EstadoVazio titulo="Você ainda não criou nenhum agente" descricao="Crie o primeiro para começar a personalizar o atendimento." acao={<Botao icone="mais">Novo agente</Botao>} /></Cartao>
        <Cartao semPadding><EstadoVazio nivel="tabela" titulo="Nenhum resultado para a busca" /></Cartao>
        <Cartao><EstadoVazio nivel="cartao" titulo="Sem versões publicadas" descricao="Publique o agente para ver o histórico." /></Cartao>
        <EstadoVazio nivel="cartao" contorno titulo="Nenhuma base vinculada." />
        <Cartao semPadding><EstadoErro aoTentarDeNovo={() => toast.info('Tentando de novo')} /></Cartao>
        <Cartao semPadding><EstadoSemPermissao /></Cartao>
        <div className="u-row"><Esqueleto largura="8rem" /><Esqueleto largura="3rem" altura="3rem" forma="circulo" /><Esqueleto largura="6rem" altura="2.5rem" forma="pilula" /></div>
        <EsqueletoTexto />
        <Cartao semPadding><EsqueletoPagina /></Cartao>
      </Secao>

      <Secao titulo="Alertas, faixa e toast">
        <Alerta tom="info" titulo="Informação">Seu agente está em modo de teste.</Alerta>
        <Alerta tom="success">Alterações salvas.</Alerta>
        <Alerta tom="warning" titulo="Atenção" acao={<Botao variante="outline-primary" tamanho="sm">Ver detalhes</Botao>}>Existem alterações não publicadas.</Alerta>
        <Alerta tom="danger" aoFechar={() => undefined}>Não foi possível salvar. Tente de novo.</Alerta>
        <Faixa tom="info">Ambiente de demonstração.</Faixa>
        <div className="u-row">
          <Botao variante="secondary" onClick={() => toast.sucesso('Agente publicado.')}>Toast sucesso</Botao>
          <Botao variante="secondary" onClick={() => toast.erro('Não foi possível publicar.', 'Erro')}>Toast erro</Botao>
          <Botao variante="secondary" onClick={() => toast.aviso('Existem alterações pendentes.')}>Toast aviso</Botao>
          <Botao variante="secondary" onClick={() => toast.info('Sincronizando.')}>Toast info</Botao>
        </div>
      </Secao>

      <Secao titulo="Modal, confirmação e gaveta">
        <div className="u-row">
          <Botao variante="outline-primary" onClick={() => setModal(true)}>Abrir modal</Botao>
          <Botao variante="outline-primary" onClick={() => setConfirmar(true)}>Abrir confirmação</Botao>
          <Botao variante="outline-primary" onClick={() => setGaveta(true)}>Abrir gaveta</Botao>
        </div>
        <Modal aberto={modal} aoFechar={() => setModal(false)} titulo="Novo agente" descricao="Preencha o básico para começar." rodape={<><Botao variante="secondary" onClick={() => setModal(false)}>Cancelar</Botao><Botao onClick={() => setModal(false)}>Criar</Botao></>}>
          <Campo rotulo="Nome" obrigatorio><Entrada /></Campo>
          <Campo rotulo="Perfil"><Select valor={select} aoMudar={setSelect} opcoes={PAISES} /></Campo>
        </Modal>
        <ModalConfirmacao aberto={confirmar} aoFechar={() => setConfirmar(false)} aoConfirmar={() => setConfirmar(false)} titulo="Excluir agente?" descricao="Esta ação não pode ser desfeita. O agente deixa de responder imediatamente." />
        <Gaveta aberto={gaveta} aoFechar={() => setGaveta(false)} titulo="Detalhe do agente" descricao="Atendimento geral" acoes={<Botao variante="outline-primary" tamanho="sm" icone="editar">Editar</Botao>} rodape={<><Botao variante="secondary" onClick={() => setGaveta(false)}>Cancelar</Botao><Botao onClick={() => setGaveta(false)}>Salvar</Botao></>}>
          <dl className="u-meta"><dt>Perfil</dt><dd>Atendimento</dd></dl>
          <dl className="u-meta"><dt>Status</dt><dd><Selo status="ativo" /></dd></dl>
        </Gaveta>
      </Secao>

      <Secao titulo="Ícones">
        <div className="u-row" style={{ gap: 'var(--up-space-4)', color: 'var(--up-icon-default)' }}>{ICONES.map((i) => <Icone key={i} nome={i} tamanho={24} titulo={i} />)}</div>
      </Secao>
    </div>
  );
}

function Ilha({ tema }: { tema: 'light' | 'dark' }) {
  return (
    <div data-theme={tema} style={{ background: 'var(--up-bg-app)', color: 'var(--up-text-body)', padding: 'var(--up-space-6)', borderRadius: 'var(--up-radius-2xl)', border: '1px solid var(--up-border-default)', marginBottom: 'var(--up-space-8)' }}>
      <h2 style={{ fontFamily: 'var(--up-font-display)', fontSize: 'var(--up-font-size-2xl)', lineHeight: 'var(--up-line-height-2xl)', color: 'var(--up-text-heading)', margin: '0 0 var(--up-space-6)' }}>
        Tema {tema === 'light' ? 'claro' : 'escuro'}
      </h2>
      <Conteudo />
    </div>
  );
}

export function Galeria() {
  return (
    <main id="conteudo" className="u-page u-page--larga">
      <div className="u-page-header">
        <div>
          <h1 className="u-page-header__titulo">Componentes</h1>
          <p className="u-page-header__contador">Rota de desenvolvimento. Cada bloco mostra os mesmos componentes em um tema fixo. Modal, gaveta e painel do select seguem o tema escolhido abaixo.</p>
        </div>
        <SeletorTema />
      </div>
      <Ilha tema="light" />
      <Ilha tema="dark" />
    </main>
  );
}
