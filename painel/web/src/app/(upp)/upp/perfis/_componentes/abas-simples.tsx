'use client';

import { Alternador, AreaTexto, Botao, Campo, Cartao, Entrada, Segmentado, Selo } from '@/componentes';
import type { Habilidade } from '../../../../_api/habilidades';
import { CARACTERES_POR_TOKEN, ROTULO_CAMPO, ROTULO_NIVEL, SECOES_PERFIL, TETO_LIMITE_PADRAO, TETO_METODO, tetoDoLimite, type DefinicaoPerfil, type ModeloPerfil, type NivelPermissao, type RegraProtegida } from '../../../../_api/perfis';

export type Erros = Record<string, string>;
export type Mudar = (p: Partial<DefinicaoPerfil>) => void;

const NIVEIS: NivelPermissao[] = ['oculto', 'leitura', 'edicao'];
const OPCOES_NIVEL = NIVEIS.map((n) => ({ valor: n, rotulo: ROTULO_NIVEL[n] }));

export function SeletorNivel({ rotulo, valor, aoMudar }: { rotulo: string; valor: NivelPermissao; aoMudar: (n: NivelPermissao) => void }) {
  return (
    <div style={{ maxWidth: '100%', overflowX: 'auto' }}>
      <Segmentado rotulo={rotulo} tamanho="sm" valor={valor} aoMudar={aoMudar} opcoes={OPCOES_NIVEL} />
    </div>
  );
}

export function AbaGeral({ def, mudar, erros }: { def: DefinicaoPerfil; mudar: Mudar; erros: Erros }) {
  return (
    <div className="u-stack" style={{ maxWidth: '48rem' }}>
      <Cartao titulo="Identificação do perfil">
        <Campo rotulo="Nome do perfil" obrigatorio erro={erros.nome} contador={{ atual: def.nome.length, max: 120 }}><Entrada value={def.nome} onChange={(e) => mudar({ nome: e.target.value })} autoComplete="off" /></Campo>
        <Campo rotulo="Descrição" opcional erro={erros.descricao} contador={{ atual: def.descricao.length, max: 500 }} ajuda="O cliente lê este texto ao escolher o perfil."><AreaTexto value={def.descricao} onChange={(e) => mudar({ descricao: e.target.value })} rows={3} /></Campo>
        <Campo rotulo="Idioma" obrigatorio erro={erros.idioma} ajuda="Idioma em que o agente responde."><Entrada value={def.idioma} onChange={(e) => mudar({ idioma: e.target.value })} autoComplete="off" /></Campo>
        <Alternador marcado={def.ativo} aoMudar={(v) => mudar({ ativo: v })} rotulo="Perfil ativo" descricao="Perfis desativados não aparecem para os clientes. Perfis não são apagados." />
      </Cartao>
      <Cartao titulo="Função do agente" descricao="Instrução principal enviada ao agente. O cliente nunca vê este texto.">
        <Campo rotulo="Função" obrigatorio erro={erros.funcao} contador={{ atual: def.funcao.length, max: 4000 }}><AreaTexto value={def.funcao} onChange={(e) => mudar({ funcao: e.target.value })} rows={8} /></Campo>
      </Cartao>
      <Cartao titulo="Método do perfil" descricao="Método de trabalho deste perfil: como conduzir a conversa, as técnicas e o que um bom atendimento desse tipo faz. Só a Upp escreve e vê; o cliente nunca vê. Entra nas instruções de todo agente deste perfil, antes do texto do cliente. Opcional: vazio não muda nada.">
        <Campo rotulo="Método" opcional erro={erros.metodo} contador={{ atual: (def.metodo ?? '').length, max: TETO_METODO }} ajuda={`Cerca de ${Math.ceil((def.metodo ?? '').trim().length / CARACTERES_POR_TOKEN).toLocaleString('pt-BR')} tokens a mais em cada chamada ao modelo. Ao alterar, os agentes publicados deste perfil passam a mostrar o aviso de instruções atualizadas e precisam ser publicados de novo para usar o método novo. Linhas que começam com # e linhas só de --- são escapadas.`}><AreaTexto value={def.metodo ?? ''} onChange={(e) => mudar({ metodo: e.target.value })} rows={14} /></Campo>
      </Cartao>
    </div>
  );
}

export function AbaMatriz({ def, mudar, modelo, erros }: { def: DefinicaoPerfil; mudar: Mudar; modelo: ModeloPerfil; erros: Erros }) {
  const grupos = SECOES_PERFIL.map((s) => ({ ...s, campos: modelo.campos.filter((c) => c.campo.startsWith(`${s.chave}.`)) })).filter((g) => g.campos.length > 0);
  return (
    <div className="u-stack">
        <p className="u-apoio">Para cada campo, escolha o que o cliente pode fazer: não ver (Oculto), ver sem mudar (Somente leitura) ou editar (Edição).</p>
        {grupos.map((g) => (
          <Cartao key={g.chave} nivel={3} titulo={g.titulo}>
            {g.campos.map((c) => (
              <div key={c.campo} className="u-linha-campo">
                <div className="u-linha-campo__texto">
                  <span className="u-linha-campo__rotulo">{ROTULO_CAMPO[c.campo] ?? c.campo}</span>
                  {erros[`permissoes.${c.campo}`] && <span className="u-error"><span>{erros[`permissoes.${c.campo}`]}</span></span>}
                </div>
                {/* Etapa "IA e formatação": o cliente nunca vê (João, 19/12), então não há nível a escolher. "Só a Upp" é PROPOSTA de texto. */}
                {modelo.camposSoDaUpp?.includes(c.campo) ? (
                  <Selo>Só a Upp</Selo>
                ) : (
                  <SeletorNivel rotulo={`Permissão de ${ROTULO_CAMPO[c.campo] ?? c.campo}`} valor={def.permissoes[c.campo] ?? 'oculto'} aoMudar={(n) => mudar({ permissoes: { ...def.permissoes, [c.campo]: n } })} />
                )}
              </div>
            ))}
          </Cartao>
        ))}
    </div>
  );
}

export function AbaLimites({ def, mudar, modelo, erros }: { def: DefinicaoPerfil; mudar: Mudar; modelo: ModeloPerfil; erros: Erros }) {
  const chaves = [
    ...modelo.camposComLimite.map((c) => ({ chave: c, rotulo: ROTULO_CAMPO[c] ?? c, apoio: tetoDoLimite(c) < TETO_LIMITE_PADRAO ? `Máximo de caracteres (até ${tetoDoLimite(c).toLocaleString('pt-BR')})` : 'Máximo de caracteres' })),
    ...modelo.camposLista.map((c) => ({ chave: c, rotulo: ROTULO_CAMPO[c] ?? c, apoio: 'Máximo de caracteres por item da lista' })),
    { chave: modelo.chaveLimiteResposta, rotulo: 'Tamanho máximo da resposta do agente', apoio: 'Em caracteres' },
  ];
  const consumo = [
    { chave: 'consumo.limitePorMensagem', rotulo: 'Limite de consumo por mensagem', apoio: 'Acima dele o cliente é avisado ao salvar e, no modo ativo, confirma ao publicar. Em branco vale 5.000.' },
    { chave: 'consumo.maximoAbsoluto', rotulo: 'Máximo de consumo por mensagem', apoio: 'Teto que o cliente pode aceitar. Só bloqueia a publicação quando o bloqueio estiver ligado. Em branco vale 10.000.' },
  ];
  return (
    <div className="u-stack">
    <Cartao titulo="Limites de tamanho" descricao="Números inteiros de 1 a 20.000 (as instruções de formatação vão até 4.000). Os valores padrão do perfil precisam caber nestes limites.">
      <div className="u-grade-campos">
        {chaves.map((c) => (
          <Campo key={c.chave} rotulo={c.rotulo} erro={erros[`limites.${c.chave}`]} ajuda={c.apoio} semMargem>
            <Entrada
              type="number"
              min={1}
              max={tetoDoLimite(c.chave)}
              value={def.limites[c.chave] ?? ''}
              onChange={(e) => {
                const l = { ...def.limites };
                if (e.target.value === '') delete l[c.chave];
                else l[c.chave] = Number(e.target.value);
                mudar({ limites: l });
              }}
            />
          </Campo>
        ))}
      </div>
    </Cartao>
    <Cartao titulo="Consumo por mensagem" descricao="Números inteiros de 1.000 a 50.000, com o limite até o máximo. Só a Upp altera; o cliente vê a estimativa e o limite, sem editar. Não muda versões já publicadas.">
      <div className="u-grade-campos">
        {consumo.map((c) => (
          <Campo key={c.chave} rotulo={c.rotulo} erro={erros[`limites.${c.chave}`]} ajuda={c.apoio} semMargem>
            <Entrada
              type="number"
              min={1000}
              max={50000}
              value={def.limites[c.chave] ?? ''}
              onChange={(e) => {
                const l = { ...def.limites };
                if (e.target.value === '') delete l[c.chave];
                else l[c.chave] = Number(e.target.value);
                mudar({ limites: l });
              }}
            />
          </Campo>
        ))}
      </div>
    </Cartao>
    </div>
  );
}

export function AbaHabilidades({ def, mudar, habilidades, erros }: { def: DefinicaoPerfil; mudar: Mudar; habilidades: Habilidade[]; erros: Erros }) {
  return (
    <Cartao titulo="Habilidades do perfil" descricao="Quais habilidades o cliente vê e pode ligar. Habilidades ainda não implementadas não aparecem para o cliente, mesmo com nível liberado.">
      {habilidades.map((h) => (
        <div key={h.chave} className="u-linha-campo">
          <div className="u-linha-campo__texto">
            <span className="u-linha-campo__rotulo">{h.nome}</span>
            <span className="u-linha-campo__apoio">{h.implementada ? h.descricao : `${h.descricao} (ainda não implementada)`}</span>
            {erros[`habilidades.${h.chave}`] && <span className="u-error"><span>{erros[`habilidades.${h.chave}`]}</span></span>}
          </div>
          <SeletorNivel rotulo={`Nível de ${h.nome}`} valor={def.habilidades[h.chave] ?? 'oculto'} aoMudar={(n) => mudar({ habilidades: { ...def.habilidades, [h.chave]: n } })} />
        </div>
      ))}
    </Cartao>
  );
}

export function AbaRegras({ def, mudar, padrao, erros }: { def: DefinicaoPerfil; mudar: Mudar; padrao: RegraProtegida[]; erros: Erros }) {
  const idsPadrao = new Set(padrao.map((r) => r.id));
  const set = (i: number, p: Partial<RegraProtegida>) => mudar({ regrasProtegidas: def.regrasProtegidas.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  function nova() {
    let n = def.regrasProtegidas.length + 1;
    const ids = new Set(def.regrasProtegidas.map((r) => r.id));
    while (ids.has(`regra-${n}`)) n += 1;
    mudar({ regrasProtegidas: [...def.regrasProtegidas, { id: `regra-${n}`, texto: '', visivelCliente: false }] });
  }
  return (
    <div className="u-stack" style={{ maxWidth: '56rem' }}>
      <p className="u-apoio">Regras protegidas valem para todo agente deste perfil e o cliente não consegue contorná-las. As quatro regras padrão não podem ser removidas, mas você escolhe se o cliente as vê.</p>
      {erros.regrasProtegidas && <p className="u-error" role="alert"><span>{erros.regrasProtegidas}</span></p>}
      {def.regrasProtegidas.map((r, i) => {
        // So a primeira regra com o id de uma regra padrao e a padrao; uma nova com o mesmo id continua editavel (e recebe o erro de id repetido).
        const fixa = idsPadrao.has(r.id) && def.regrasProtegidas.findIndex((x) => x.id === r.id) === i;
        return (
          <Cartao key={i} nivel={3} titulo={fixa ? `Regra padrão: ${r.id}` : `Regra: ${r.id}`} acoes={fixa ? undefined : <Botao soIcone icone="lixeira" variante="ghost" tamanho="sm" aria-label={`Remover a regra ${r.id}`} onClick={() => mudar({ regrasProtegidas: def.regrasProtegidas.filter((_, j) => j !== i) })} />}>
            <Campo rotulo="Texto da regra" erro={erros[`regrasProtegidas.${i}.texto`]} contador={{ atual: r.texto.length, max: 1000 }}><AreaTexto value={r.texto} onChange={(e) => set(i, { texto: e.target.value })} rows={3} /></Campo>
            {!fixa && <Campo rotulo="Identificador" erro={erros[`regrasProtegidas.${i}.id`]} ajuda="Letras minúsculas, números e hífen."><Entrada value={r.id} onChange={(e) => set(i, { id: e.target.value })} /></Campo>}
            <Alternador marcado={r.visivelCliente} aoMudar={(v) => set(i, { visivelCliente: v })} rotulo="Visível ao cliente" descricao="O cliente vê a regra em modo leitura. Regras internas ficam escondidas." />
          </Cartao>
        );
      })}
      <div><Botao variante="outline-primary" icone="mais" onClick={nova} disabled={def.regrasProtegidas.length >= 30}>Adicionar regra</Botao></div>
    </div>
  );
}
