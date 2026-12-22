'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Abas, Alerta, Botao, BotaoLink, CabecalhoPagina, Contador, EsqueletoPagina, EstadoErro, EstadoVazio, Icone, ModalConfirmacao, Pagina, Select, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { errosPorCampo, mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { useGuardaNavegacao } from '@/lib/usarGuardaNavegacao';
import { habilidadesApi } from '../../../../_api/habilidades';
import { definicaoDe, perfisApi, TETO_METODO, tetoDoLimite, type DefinicaoPerfil, type PerfilCompleto } from '../../../../_api/perfis';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { AbaCatalogo } from '../_componentes/AbaCatalogo';
import { AbaEmpresas } from '../_componentes/AbaEmpresas';
import { AbaPadroes } from '../_componentes/AbaPadroes';
import { AbaGeral, AbaHabilidades, AbaLimites, AbaMatriz, AbaRegras } from '../_componentes/abas-simples';

type Aba = 'geral' | 'catalogo' | 'permissoes' | 'limites' | 'habilidades' | 'regras' | 'padroes' | 'empresas';

/** Em qual aba mora cada erro de campo da API (prefixo do caminho). */
function abaDoCampo(campo: string): Aba {
  const p = campo.split('.')[0];
  if (p === 'permissoes') return 'permissoes';
  if (p === 'limites') return 'limites';
  if (p === 'habilidades' || p === 'quandoUsar') return 'habilidades';
  if (p === 'regrasProtegidas') return 'regras';
  if (p === 'padroes') return 'padroes';
  if (p === 'objetivos' || p === 'obrigatorios' || p === 'cardsBase' || p === 'situacaoCatalogo' || p === 'selos') return 'catalogo';
  return 'geral';
}

function validarLocal(d: DefinicaoPerfil): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.nome.trim()) e.nome = 'Informe o nome do perfil.';
  if (!d.funcao.trim()) e.funcao = 'Descreva a função do agente.';
  if ((d.metodo ?? '').trim().length > TETO_METODO) e.metodo = 'Use no máximo 8000 caracteres.';
  if (!d.idioma.trim()) e.idioma = 'Informe o idioma.';
  for (const [k, v] of Object.entries(d.limites)) if (!Number.isInteger(v) || v < 1 || v > tetoDoLimite(k)) e[`limites.${k}`] = `Use um número inteiro de 1 a ${tetoDoLimite(k).toLocaleString('pt-BR')}.`;
  d.regrasProtegidas.forEach((r, i) => {
    if (!r.texto.trim()) e[`regrasProtegidas.${i}.texto`] = 'Escreva o texto da regra.';
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(r.id)) e[`regrasProtegidas.${i}.id`] = 'Use letras minúsculas, números e hífen (até 40).';
    else if (d.regrasProtegidas.findIndex((x) => x.id === r.id) !== i) e[`regrasProtegidas.${i}.id`] = 'Já existe uma regra com este identificador. Escolha outro.';
  });
  d.objetivos.forEach((o, i) => {
    if (!o.titulo.trim()) e[`objetivos.${i}.titulo`] = 'Dê um título ao objetivo.';
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(o.id)) e[`objetivos.${i}.id`] = 'Use letras minúsculas, números e hífen (até 40).';
    else if (d.objetivos.findIndex((x) => x.id === o.id) !== i) e[`objetivos.${i}.id`] = 'Já existe um objetivo com este identificador.';
  });
  return e;
}

/** Publicado no catálogo (como está gravado), sem "Disponível para todas as empresas" e sem empresa marcada: ninguém o encontra (João, 22/12). */
function semEmpresaQueVeja(p: PerfilCompleto): boolean {
  return p.situacaoCatalogo === 'PUBLICADO' && !p.todasEmpresas && p.tenantIds.length === 0;
}

export function ConteudoPerfil() {
  const { id } = useParams<{ id: string }>();
  const novo = id === 'novo';
  const router = useRouter();
  const { tratarErro } = useSessao();
  const toast = useToast();
  const modelo = useCarregar((s) => perfisApi.modelo(s), []);
  const habs = useCarregar((s) => habilidadesApi.listarGlobais(s), []);
  const lista = useCarregar((s) => perfisApi.listar(s), []);
  const perfil = useCarregar<PerfilCompleto | null>(async (s) => (novo ? null : perfisApi.obter(id, s)), [id]);
  const [origemId, setOrigemId] = useState<string>('');
  const [def, setDef] = useState<DefinicaoPerfil | null>(null);
  const [aba, setAba] = useState<Aba>('geral');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Estado inicial do editor: o perfil carregado (edicao) ou uma copia do perfil de origem (novo).
  const baseEdicao = perfil.dados ?? null;
  const origem = novo ? lista.dados?.itens.find((p) => p.id === (origemId || lista.dados?.itens[0]?.id)) ?? null : baseEdicao;
  useEffect(() => {
    if (!origem) return;
    const d = definicaoDe(origem);
    // Copia nasce em rascunho no catalogo: so aparece ao cliente depois que a Upp publicar.
    setDef(novo ? { ...d, nome: '', descricao: '', ativo: true, situacaoCatalogo: 'RASCUNHO' } : d);
    setErros({});
    setAviso(null);
  }, [origem?.id, origem?.atualizadoEm, novo]); // eslint-disable-line react-hooks/exhaustive-deps

  const sujo = useMemo(() => Boolean(def && origem && (novo ? true : JSON.stringify(def) !== JSON.stringify(definicaoDe(origem)))), [def, origem, novo]);

  // Alteracoes nao salvas: confirma antes de sair por link do app e avisa ao fechar a aba.
  const guarda = useGuardaNavegacao(sujo && Boolean(def) && !novo);

  const carregando = modelo.carregando || habs.carregando || (novo ? lista.carregando : perfil.carregando);
  const falha = modelo.erro || habs.erro || (novo ? lista.erro : perfil.erro);
  if (carregando) return <EsqueletoPagina rotulo="Carregando o perfil" />;
  if (falha || !modelo.dados || !habs.dados) {
    const nao = perfil.erro instanceof ErroApi && (perfil.erro.status === 404 || perfil.erro.status === 400);
    return (
      <Pagina>
        {nao ? <EstadoVazio icone="agente" titulo="Perfil não encontrado" acao={<BotaoLink href="/upp/perfis" variante="outline-primary">Voltar para os perfis</BotaoLink>} /> : <EstadoErro aoTentarDeNovo={() => { modelo.recarregar(); habs.recarregar(); lista.recarregar(); perfil.recarregar(); }} mensagem="Não foi possível carregar o perfil." />}
      </Pagina>
    );
  }
  if (!def || !origem) {
    return <Pagina><EstadoVazio icone="agente" titulo="Não há perfil para usar de modelo" descricao="Para criar um perfil novo é preciso copiar um perfil existente. Cadastre o primeiro pelo seed do sistema." /></Pagina>;
  }

  const mudar = (p: Partial<DefinicaoPerfil>) => setDef((d) => (d ? { ...d, ...p } : d));
  const contagem: Record<Aba, number> = { geral: 0, catalogo: 0, permissoes: 0, limites: 0, habilidades: 0, regras: 0, padroes: 0, empresas: 0 };
  for (const k of Object.keys(erros)) contagem[abaDoCampo(k)] += 1;
  const rotuloAba = (t: string, a: Aba) => (contagem[a] > 0 ? <>{t}<Contador valor={contagem[a]} tom="alerta" rotulo={`${contagem[a]} com erro`} /></> : t);

  async function salvar() {
    if (!def) return;
    const local = validarLocal(def);
    // Nomes iguais (sem contar maiusculas e espacos) deixam o cliente sem como distinguir os perfis.
    const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    if (!local.nome && lista.dados?.itens.some((p) => p.id !== (novo ? '' : id) && igual(p.nome, def.nome))) local.nome = 'Já existe um perfil com este nome. Escolha outro para os dois não se confundirem.';
    setErros(local);
    setErroGeral(null);
    if (Object.keys(local).length) {
      setErroGeral('Confira os campos destacados antes de salvar.');
      setAba(abaDoCampo(Object.keys(local)[0]));
      return;
    }
    setSalvando(true);
    try {
      if (novo) {
        const criado = await perfisApi.criar(def);
        toast.sucesso('Perfil criado. Agora defina para quais empresas ele fica disponível.');
        router.replace(`/upp/perfis/${criado.id}`);
      } else {
        const r = await perfisApi.atualizar(id, def);
        perfil.setDados(r.perfil);
        setAviso(r.aviso);
        toast.sucesso('Perfil salvo.');
      }
    } catch (e) {
      if (tratarErro(e)) return;
      const campos = errosPorCampo(e);
      setErros(campos);
      const primeira = Object.keys(campos)[0];
      if (primeira) setAba(abaDoCampo(primeira));
      setErroGeral(primeira ? 'Confira os campos destacados.' : mensagemDeErro(e));
    } finally {
      setSalvando(false);
    }
  }

  const completo = perfil.dados;
  return (
    <Pagina larga>
      <Link href="/upp/perfis" className="u-link u-voltar"><Icone nome="chevron-esquerda" />Perfis de agente</Link>
      <CabecalhoPagina
        titulo={novo ? 'Novo perfil' : def.nome || 'Perfil'}
        descricao={novo ? 'O novo perfil começa como cópia de outro. Ajuste e salve.' : undefined}
        acaoPrimaria={<Botao icone="check" disabled={!sujo} carregando={salvando} textoCarregando="Salvando..." onClick={salvar}>{novo ? 'Criar perfil' : 'Salvar perfil'}</Botao>}
      />
      <div className="u-stack" style={{ marginBottom: 'var(--up-space-5)', maxWidth: '56rem' }}>
        {novo && lista.dados && (
          <div style={{ maxWidth: '24rem' }}>
            <span className="u-label">Copiar de</span>
            <Select aria-label="Perfil usado como modelo" valor={origem.id} aoMudar={(v) => v && setOrigemId(v)} opcoes={lista.dados.itens.map((p) => ({ valor: p.id, rotulo: p.nome }))} />
          </div>
        )}
        {erroGeral && <Alerta tom="danger" aoFechar={() => setErroGeral(null)}>{erroGeral}</Alerta>}
        {aviso && <Alerta tom="info" aoFechar={() => setAviso(null)}>{aviso}</Alerta>}
        {sujo && !novo && <Alerta tom="warning">Há alterações não salvas.</Alerta>}
        {completo && semEmpresaQueVeja(completo) && (
          <Alerta tom="warning" acao={aba === 'empresas' ? undefined : <Botao variante="outline-primary" tamanho="sm" onClick={() => setAba('empresas')}>Abrir Empresas</Botao>}>
            Este modelo está publicado, mas nenhuma empresa consegue vê-lo. Libere na aba Empresas.
          </Alerta>
        )}
      </div>
      <Abas
        rotulo="Seções do perfil"
        ativa={aba}
        aoMudar={setAba}
        prefixoId="perfil"
        itens={[
          { id: 'geral', rotulo: rotuloAba('Geral', 'geral') },
          { id: 'catalogo', rotulo: rotuloAba('Catálogo', 'catalogo') },
          { id: 'permissoes', rotulo: rotuloAba('Permissões', 'permissoes') },
          { id: 'limites', rotulo: rotuloAba('Limites', 'limites') },
          { id: 'habilidades', rotulo: rotuloAba('Habilidades', 'habilidades') },
          { id: 'regras', rotulo: rotuloAba('Regras protegidas', 'regras') },
          { id: 'padroes', rotulo: rotuloAba('Valores padrão', 'padroes') },
          { id: 'empresas', rotulo: 'Empresas', desabilitada: novo },
        ]}
      />
      <div role="tabpanel" id={`perfil-painel-${aba}`} aria-labelledby={`perfil-aba-${aba}`} style={{ marginTop: 'var(--up-space-5)' }}>
        {aba === 'geral' && <AbaGeral def={def} mudar={mudar} erros={erros} />}
        {aba === 'catalogo' && <AbaCatalogo def={def} mudar={mudar} modelo={modelo.dados} erros={erros} nomesHabilidades={Object.fromEntries(habs.dados.itens.map((h) => [h.chave, h.nome]))} />}
        {aba === 'permissoes' && <AbaMatriz def={def} mudar={mudar} modelo={modelo.dados} erros={erros} />}
        {aba === 'limites' && <AbaLimites def={def} mudar={mudar} modelo={modelo.dados} erros={erros} />}
        {aba === 'habilidades' && <AbaHabilidades def={def} mudar={mudar} habilidades={habs.dados.itens} erros={erros} />}
        {aba === 'regras' && <AbaRegras def={def} mudar={mudar} padrao={modelo.dados.regrasProtegidasPadrao} erros={erros} />}
        {aba === 'padroes' && <AbaPadroes def={def} mudar={mudar} modelo={modelo.dados} habilidades={habs.dados.itens} erros={erros} />}
        {aba === 'empresas' && completo && <AbaEmpresas perfil={completo} // So a disponibilidade muda aqui: o resto do perfil (e o que esta sendo editado nas outras abas) fica como esta.
          aoSalvo={(p) => perfil.setDados(baseEdicao ? { ...baseEdicao, todasEmpresas: p.todasEmpresas, tenantIds: p.tenantIds } : p)} />}
      </div>
      <ModalConfirmacao
        aberto={guarda.pendente !== null}
        aoFechar={guarda.cancelar}
        aoConfirmar={guarda.confirmar}
        destrutivo
        titulo="Sair sem salvar?"
        rotuloConfirmar="Sair sem salvar"
        descricao={<p>Este perfil tem alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas.</p>}
      />
    </Pagina>
  );
}
