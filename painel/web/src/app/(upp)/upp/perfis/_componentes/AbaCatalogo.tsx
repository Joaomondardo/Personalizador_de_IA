'use client';

import { Alternador, AreaTexto, Botao, CaixaSelecao, Campo, Cartao, Entrada } from '@/componentes';
import { ROTULO_CAMPO, ROTULO_OBRIGAVEL, type DefinicaoPerfil, type ModeloPerfil, type ObjetivoCatalogo } from '../../../../_api/perfis';
import type { Erros, Mudar } from './abas-simples';

/** Uma linha por item: perguntas-guia e exemplos sao listas curtas. */
const paraLinhas = (itens: string[]) => itens.join('\n');
const deLinhas = (texto: string) => texto.split('\n').map((l) => l.trim()).filter(Boolean);

function idSugerido(titulo: string, existentes: string[]): string {
  const base =
    titulo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 34) || 'objetivo';
  let id = base;
  for (let n = 2; existentes.includes(id); n += 1) id = `${base}-${n}`;
  return id;
}

/**
 * Catalogo (E1.1, decisoes de 18/12): o perfil e o agente do catalogo. Aqui a Upp decide se ele aparece para o cliente escolher,
 * quais campos sao obrigatorios para publicar (ids da lista C2) e quais objetivos o cliente pode escolher.
 */
export function AbaCatalogo({ def, mudar, modelo, erros }: { def: DefinicaoPerfil; mudar: Mudar; modelo: ModeloPerfil; erros: Erros }) {
  const fixos = modelo.obrigatoriosFixos ?? [];
  const obrigaveis = modelo.idsObrigaveis ?? [];
  const marcados = new Set([...fixos, ...(def.obrigatorios ?? [])]);
  const objetivos = def.objetivos ?? [];

  const alternarObrigatorio = (id: string, v: boolean) => {
    const proximo = new Set(marcados);
    if (v) proximo.add(id);
    else proximo.delete(id);
    mudar({ obrigatorios: obrigaveis.filter((x) => proximo.has(x)) });
  };
  const mudarObjetivo = (i: number, p: Partial<ObjetivoCatalogo>) => mudar({ objetivos: objetivos.map((o, j) => (j === i ? { ...o, ...p } : o)) });

  return (
    <div className="u-stack" style={{ maxWidth: '48rem' }}>
      <Cartao titulo="Situação no catálogo" descricao="Só os agentes publicados aparecem para o cliente escolher. Os agentes que já nasceram deste modelo continuam funcionando se ele voltar para rascunho.">
        <Alternador
          marcado={def.situacaoCatalogo === 'PUBLICADO'}
          aoMudar={(v) => mudar({ situacaoCatalogo: v ? 'PUBLICADO' : 'RASCUNHO' })}
          rotulo="Publicado no catálogo"
          descricao={def.ativo ? 'Também depende das empresas liberadas na aba Empresas.' : 'O perfil está inativo: mesmo publicado, não aparece para o cliente.'}
        />
      </Cartao>

      <Cartao titulo="Campos obrigatórios" descricao="O cliente precisa preencher estes campos para publicar o agente. Nome, saudação e horário valem para todos os agentes.">
        {erros.obrigatorios && <p className="u-error" role="alert">{erros.obrigatorios}</p>}
        <div className="u-stack">
          {obrigaveis.map((id) => {
            const fixo = fixos.includes(id);
            return (
              <CaixaSelecao
                key={id}
                checked={marcados.has(id)}
                disabled={fixo}
                onChange={(e) => alternarObrigatorio(id, e.target.checked)}
                rotulo={ROTULO_OBRIGAVEL[id] ?? ROTULO_CAMPO[id] ?? id}
                descricao={fixo ? 'Obrigatório para todos os agentes.' : undefined}
              />
            );
          })}
        </div>
      </Cartao>

      <Cartao
        titulo="Objetivos que o cliente pode escolher"
        descricao="O cliente escolhe o objetivo do agente nesta lista. Perguntas-guia e exemplos ajudam a completar: um por linha."
        rodape={
          <Botao variante="outline-primary" icone="mais" onClick={() => mudar({ objetivos: [...objetivos, { id: idSugerido('', objetivos.map((o) => o.id)), titulo: '', descricao: '', perguntasGuia: [], exemplos: [] }] })}>
            Adicionar objetivo
          </Botao>
        }
      >
        {erros.objetivos && <p className="u-error" role="alert">{erros.objetivos}</p>}
        {objetivos.length === 0 && <p className="u-apoio">Nenhum objetivo ainda. Sem objetivos, o cliente não tem o que escolher na etapa de objetivo.</p>}
        <div className="u-stack">
          {objetivos.map((o, i) => (
            <Cartao
              key={i}
              nivel={3}
              titulo={o.titulo || `Objetivo ${i + 1}`}
              acoes={<Botao variante="ghost" soIcone icone="lixeira" aria-label={`Remover ${o.titulo || `objetivo ${i + 1}`}`} onClick={() => mudar({ objetivos: objetivos.filter((_, j) => j !== i) })} />}
            >
              <Campo rotulo="Título" obrigatorio erro={erros[`objetivos.${i}.titulo`]} contador={{ atual: o.titulo.length, max: 80 }}>
                <Entrada
                  value={o.titulo}
                  autoComplete="off"
                  onChange={(e) => {
                    const titulo = e.target.value;
                    // Enquanto o identificador segue o sugerido, acompanha o titulo; depois de editado a mao, fica.
                    const outros = objetivos.filter((_, j) => j !== i).map((x) => x.id);
                    const seguia = o.id === idSugerido(o.titulo, outros);
                    mudarObjetivo(i, seguia ? { titulo, id: idSugerido(titulo, outros) } : { titulo });
                  }}
                />
              </Campo>
              <Campo rotulo="Identificador" obrigatorio erro={erros[`objetivos.${i}.id`]} ajuda="Letras minúsculas, números e hífen. O agente guarda este identificador: evite mudar depois de publicado.">
                <Entrada value={o.id} autoComplete="off" onChange={(e) => mudarObjetivo(i, { id: e.target.value })} />
              </Campo>
              <Campo rotulo="Descrição" opcional erro={erros[`objetivos.${i}.descricao`]} contador={{ atual: o.descricao.length, max: 500 }}>
                <AreaTexto value={o.descricao} rows={2} onChange={(e) => mudarObjetivo(i, { descricao: e.target.value })} />
              </Campo>
              <Campo rotulo="Perguntas-guia" opcional erro={erros[`objetivos.${i}.perguntasGuia`]} ajuda="Uma por linha, até 10.">
                <AreaTexto value={paraLinhas(o.perguntasGuia)} rows={3} onChange={(e) => mudarObjetivo(i, { perguntasGuia: deLinhas(e.target.value) })} />
              </Campo>
              <Campo rotulo="Exemplos" opcional erro={erros[`objetivos.${i}.exemplos`]} ajuda="Um por linha, até 10. Sem dados de clientes reais.">
                <AreaTexto value={paraLinhas(o.exemplos)} rows={3} onChange={(e) => mudarObjetivo(i, { exemplos: deLinhas(e.target.value) })} />
              </Campo>
            </Cartao>
          ))}
        </div>
      </Cartao>
    </div>
  );
}
