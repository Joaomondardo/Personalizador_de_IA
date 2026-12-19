'use client';

import { useId, useState } from 'react';
import { Botao, CaixaSelecao, Modal, Segmentado } from '@/componentes';
import type { DiaEmpresa, HorarioEmpresa, PeriodoEmpresa } from '../../_api/empresas';
import { avisosDoDia, copiarDia, horarioInicial, MAXIMO_PERIODOS, PERIODO_PADRAO, proximoPeriodo, textoDoDia } from './horario';
import { SeletorHora } from './SeletorHora';
import { TEXTOS_DADOS_EMPRESA, TEXTOS_HORARIO as T } from './textos';

interface Props {
  valor: HorarioEmpresa | null;
  aoMudar: (horario: HorarioEmpresa | null) => void;
  podeEditar: boolean;
  /** Erros da API por campo (`horario.dias.0.periodos.1.fim`...). */
  erros: Record<string, string>;
}

type Estado = 'aberto' | 'fechado';

/**
 * Horario de funcionamento da empresa (Frente H, item 1). Sem texto livre: cada dia e Aberto ou Fechado, com ate 2 periodos escolhidos
 * no seletor de hora em rolagem (24 h, de 15 em 15 minutos). Opcional: sem horario, o agente diz que nao tem a informacao.
 */
export function HorarioFuncionamento({ valor, aoMudar, podeEditar, erros }: Props) {
  const tituloId = useId();
  const [copiando, setCopiando] = useState<number | null>(null);
  const [destinos, setDestinos] = useState<number[]>([]);
  const [erroCopiar, setErroCopiar] = useState<string | null>(null);

  const mudarDia = (i: number, novo: DiaEmpresa) => valor && aoMudar({ dias: valor.dias.map((d, j) => (j === i ? novo : d)) });
  const mudarPeriodo = (i: number, p: number, campo: keyof PeriodoEmpresa, hora: string) => {
    const dia = valor?.dias[i];
    if (dia) mudarDia(i, { ...dia, periodos: dia.periodos.map((x, k) => (k === p ? { ...x, [campo]: hora } : x)) });
  };

  function abrirCopia(i: number) {
    setCopiando(i);
    setDestinos([]);
    setErroCopiar(null);
  }

  function confirmarCopia() {
    if (copiando === null || !valor) return;
    if (destinos.length === 0) {
      setErroCopiar(T.copiarNenhum);
      return;
    }
    aoMudar(copiarDia(valor, copiando, destinos));
    setCopiando(null);
  }

  return (
    <section className="u-horario" aria-labelledby={tituloId}>
      <div className="u-horario__topo">
        <div>
          <h3 id={tituloId} className="u-horario__titulo">
            {T.titulo}
          </h3>
          <p className="u-apoio">{T.ajuda}</p>
        </div>
        {podeEditar && valor && (
          <Botao variante="ghost" tamanho="sm" icone="lixeira" onClick={() => aoMudar(null)}>
            {T.remover}
          </Botao>
        )}
      </div>

      {!valor ? (
        <div className="u-horario__vazio">
          <p>{T.naoInformado}</p>
          {podeEditar && (
            <Botao variante="secondary" tamanho="sm" icone="relogio" onClick={() => aoMudar(horarioInicial())}>
              {T.informar}
            </Botao>
          )}
        </div>
      ) : (
        <ul className="u-horario__dias">
          {valor.dias.map((dia, i) => {
            const nome = T.dias[i]!;
            const avisos = avisosDoDia(dia);
            const erroDia = erros[`horario.dias.${i}.periodos`];
            return (
              <li key={nome} className="u-horario__dia" data-dia={i}>
                <span className="u-horario__dia-nome">{nome}</span>
                {!podeEditar ? (
                  <span className="u-horario__dia-texto">{textoDoDia(dia)}</span>
                ) : (
                  <div className="u-horario__dia-corpo">
                    <div className="u-horario__dia-linha">
                      <Segmentado<Estado>
                        rotulo={nome}
                        tamanho="sm"
                        valor={dia.aberto ? 'aberto' : 'fechado'}
                        opcoes={[
                          { valor: 'aberto', rotulo: T.aberto },
                          { valor: 'fechado', rotulo: T.fechado },
                        ]}
                        aoMudar={(v) => mudarDia(i, v === 'aberto' ? { aberto: true, periodos: dia.periodos.length ? dia.periodos : [{ ...PERIODO_PADRAO }] } : { aberto: false, periodos: dia.periodos })}
                      />
                      <Botao variante="ghost" tamanho="sm" icone="copiar" aria-label={T.copiarRotulo(nome)} onClick={() => abrirCopia(i)}>
                        {T.copiar}
                      </Botao>
                    </div>
                    {dia.aberto && (
                      <div className="u-horario__periodos">
                        {dia.periodos.map((p, k) => {
                          const avisoId = `${tituloId}-d${i}-p${k}`;
                          const aviso = avisos[k] ?? erros[`horario.dias.${i}.periodos.${k}.fim`] ?? erros[`horario.dias.${i}.periodos.${k}.inicio`];
                          return (
                            <div key={k} className="u-horario__periodo">
                              <div className="u-horario__periodo-linha">
                                <SeletorHora tipo="inicio" valor={p.inicio} rotulo={T.rotuloSeletor(nome, k + 1, 'inicio')} invalido={Boolean(aviso)} descritoPor={aviso ? avisoId : undefined} aoMudar={(h) => mudarPeriodo(i, k, 'inicio', h)} />
                                <span>{T.ate}</span>
                                <SeletorHora tipo="fim" valor={p.fim} rotulo={T.rotuloSeletor(nome, k + 1, 'fim')} invalido={Boolean(aviso)} descritoPor={aviso ? avisoId : undefined} aoMudar={(h) => mudarPeriodo(i, k, 'fim', h)} />
                                {dia.periodos.length > 1 && (
                                  <Botao soIcone variante="ghost" tamanho="sm" icone="x" aria-label={T.removerPeriodo(nome, k + 1)} onClick={() => mudarDia(i, { ...dia, periodos: dia.periodos.filter((_, j) => j !== k) })} />
                                )}
                              </div>
                              {aviso && (
                                <p id={avisoId} className="u-error" aria-live="polite">
                                  {aviso}
                                </p>
                              )}
                            </div>
                          );
                        })}
                        {dia.periodos.length < MAXIMO_PERIODOS && (
                          <Botao variante="ghost" tamanho="sm" icone="mais" aria-label={`${T.adicionarPeriodo}: ${nome}`} onClick={() => mudarDia(i, { ...dia, periodos: [...dia.periodos, dia.periodos.length ? proximoPeriodo(dia.periodos[dia.periodos.length - 1]!) : { ...PERIODO_PADRAO }] })}>
                            {T.adicionarPeriodo}
                          </Botao>
                        )}
                        {erroDia && <p className="u-error">{erroDia}</p>}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        aberto={copiando !== null}
        aoFechar={() => setCopiando(null)}
        titulo={T.copiarTitulo(copiando !== null ? T.dias[copiando]! : '')}
        descricao={T.copiarTexto}
        tamanho="sm"
        rodape={
          <>
            <Botao variante="secondary" onClick={() => setCopiando(null)}>
              {TEXTOS_DADOS_EMPRESA.cancelar}
            </Botao>
            <Botao onClick={confirmarCopia}>{T.copiarConfirmar}</Botao>
          </>
        }
      >
        <div className="u-stack">
          {T.dias.map((nome, i) =>
            i === copiando ? null : (
              <CaixaSelecao
                key={nome}
                rotulo={nome}
                checked={destinos.includes(i)}
                onChange={(e) => {
                  setErroCopiar(null);
                  setDestinos((d) => (e.target.checked ? [...d, i] : d.filter((x) => x !== i)));
                }}
              />
            ),
          )}
          {erroCopiar && <p className="u-error">{erroCopiar}</p>}
        </div>
      </Modal>
    </section>
  );
}
