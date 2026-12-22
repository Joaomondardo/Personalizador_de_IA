'use client';

import { ROTULO_TIPO_HABILIDADE } from '../../../../_api/habilidades';
import { Alerta, Alternador, Botao, LinkTexto, Selo, Icone } from '@/componentes';
import { useAmbienteAgentes } from '../../_componentes/ambiente';
import { textoDoToken, useSemTokenUppchannel } from '../../_componentes/usarSemTokenUppchannel';
import { useEditor } from './contexto';
import { BlocoAcao } from './AcoesHabilidades';
import { HABILIDADES_COM_CONFIG, HABILIDADES_DE_CARD_EXISTENTE, ativasDepoisDeMudar, transferirSemInstrucao, HAB_ANOTAR_CARD, HAB_CONCLUIR, HAB_CONTATO, HAB_CRM, HAB_MOVER_CARD, HAB_RESULTADO_CARD, HAB_TRANSFERIR_ATENDENTE, HAB_TRANSFERIR_EQUIPE } from './acoes';
import { TEXTO_HABILIDADE_ACAO } from './vocabulario';

const ROTULO_TIPO = ROTULO_TIPO_HABILIDADE;

/** Subtitulo de cada habilidade de atendimento. A ordem dentro do grupo e a do catalogo; habilidade fora desta tabela (ex.: de leitura) fica num grupo final, sem subtitulo. */
const GRUPO_DA_HABILIDADE: Record<string, string> = {
  [HAB_TRANSFERIR_EQUIPE]: 'Atendimento',
  [HAB_TRANSFERIR_ATENDENTE]: 'Atendimento',
  [HAB_CONCLUIR]: 'Atendimento',
  [HAB_CONTATO]: 'Contato',
  [HAB_CRM]: 'CRM',
  [HAB_MOVER_CARD]: 'CRM',
  [HAB_ANOTAR_CARD]: 'CRM',
  [HAB_RESULTADO_CARD]: 'CRM',
};
const ORDEM_GRUPOS = ['Atendimento', 'Contato', 'CRM', ''];
/** Transferir e concluir agem no Uppchannel: sem o token guardado em Integração, não funcionam em conversa real. */
const PRECISAM_DO_TOKEN: readonly string[] = [HAB_TRANSFERIR_EQUIPE, HAB_TRANSFERIR_ATENDENTE, HAB_CONCLUIR];

function Habilidades() {
  const { agente, config, alterar, podeEditar, catalogoHabilidades, irParaEtapa } = useEditor();
  // Token do Uppchannel da empresa (tela Integração). Se a leitura falhar (ou o papel não puder ler), o aviso simplesmente não aparece.
  // O hook vem antes do retorno antecipado: a ordem dos hooks não pode mudar entre renderizações.
  const semToken = useSemTokenUppchannel(agente.id);
  const { rotaIntegracao, empresa } = useAmbienteAgentes();
  const chaves = Object.keys(agente.perfil.habilidades);
  if (chaves.length === 0) return null;
  const ativas = config.habilidades?.ativas ?? [];
  const faltaDizerQuando = transferirSemInstrucao(config, agente.perfil.quandoUsar);
  const criarCardLigada = ativas.includes(HAB_CRM);
  const podeMudar = (chave: string) => podeEditar && agente.perfil.habilidades[chave] === 'edicao';
  // "Sugerida para este agente": só nos agentes do catálogo (os que têm objetivos). A que funciona sem configuração já nasce ligada;
  // a que precisa de configuração (equipe, painel...) não liga sozinha e fica marcada para o cliente não precisar adivinhar.
  const doCatalogo = (agente.perfil.objetivos ?? []).length > 0;
  const porGrupo = new Map<string, string[]>();
  for (const chave of chaves) {
    const g = GRUPO_DA_HABILIDADE[chave] ?? '';
    porGrupo.set(g, [...(porGrupo.get(g) ?? []), chave]);
  }
  const grupos = ORDEM_GRUPOS.filter((g) => porGrupo.has(g)).map((g) => [g, porGrupo.get(g)!] as const);

  function mudar(chave: string, ligar: boolean) {
    // Ligar e desligar so mexem em `habilidades.ativas`: a configuracao (limite) e opcional e nunca e apagada ao desligar.
    alterar('habilidades.ativas', ativasDepoisDeMudar(ativas, chave, ligar, podeMudar), { imediato: true });
  }

  return (
    // Sem titulo proprio: o cartao da etapa ja diz "Habilidades" e o que elas sao. Fica so a nota do teste.
    <div className="u-agente-grupo">
      <p className="u-agente-grupo__desc">No teste, as ações do agente são apenas simuladas.</p>
      {grupos.map(([titulo, itens]) => (
        <section key={titulo || 'outras'} className="u-stack" aria-label={titulo || undefined}>
          {titulo && <h3 className="u-agente-acao__titulo">{titulo}</h3>}
          <ul className="u-agente-habilidades">
            {itens.map((chave) => {
              const info = catalogoHabilidades[chave];
              const texto = TEXTO_HABILIDADE_ACAO[chave];
              const ligada = ativas.includes(chave);
              const fixa = agente.perfil.habilidades[chave] === 'leitura';
              const sugerida = doCatalogo && !ligada && !fixa && podeEditar && (HABILIDADES_COM_CONFIG as readonly string[]).includes(chave);
              // Mover, anotar e marcar resultado só ligam com "Criar card" ligada (a API recusa também). A que já estava ligada pode ser desligada.
              const faltaCriarCard = !ligada && podeMudar(chave) && !criarCardLigada && HABILIDADES_DE_CARD_EXISTENTE.includes(chave);
              const desabilitada = fixa || !podeEditar || faltaCriarCard;
              const nome = texto?.nome ?? info?.nome ?? chave;
              return (
                <li key={chave} className="u-agente-habilidade">
                  <Alternador marcado={ligada} desabilitado={desabilitada} aoMudar={(v) => mudar(chave, v)} rotulo={nome} descricao={texto?.descricao ?? info?.descricao} />
                  <div className="u-agente-habilidade__lado">
                    {/* Texto aprovado pelo João em 21/12: "Sugerida para este agente". */}
                    {sugerida && <Selo status="info">Sugerida para este agente</Selo>}
                    {info?.tipo && <Selo>{ROTULO_TIPO[info.tipo] ?? info.tipo}</Selo>}
                    {fixa && (
                      <Selo>
                        <Icone nome="cadeado" tamanho={16} />
                        {ligada ? 'Ativa, definida pela Upp' : 'Desativada, definida pela Upp'}
                      </Selo>
                    )}
                  </div>
                  {faltaCriarCard && (
                    // Os dois textos foram aprovados pelo João em 22/12 (seção 33).
                    <p className="u-help">
                      {podeMudar(HAB_CRM) ? 'Para usar, ligue antes "Criar card no CRM".' : 'Precisa de "Criar card no CRM", que não está liberada neste agente. Fale com a Upp.'}
                    </p>
                  )}
                  {ligada && semToken && PRECISAM_DO_TOKEN.includes(chave) && (
                    // Texto aprovado pelo João em 21/12. "Abrir Integração" é o mesmo link dos avisos de lista que não carrega.
                    <Alerta tom="warning" className="u-agente-habilidade__aviso" acao={rotaIntegracao ? <LinkTexto href={rotaIntegracao}>Abrir Integração</LinkTexto> : undefined}>
                      {textoDoToken('Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela, esta habilidade não funciona nas conversas reais.', empresa !== null)}
                    </Alerta>
                  )}
                  {faltaDizerQuando.includes(chave) && (
                    // Texto aprovado pelo João (19/12). Teste como cliente leigo (19/12): só ligar a habilidade não fez o agente transferir.
                    // Só quando nem o "quando usar" do catálogo nem o cliente dizem quando transferir (João, 22/12).
                    <Alerta
                      tom="warning"
                      titulo="Falta dizer quando transferir"
                      className="u-agente-habilidade__aviso"
                      acao={
                        <Botao variante="outline-primary" tamanho="sm" iconeFinal="chevron-direita" onClick={() => irParaEtapa('regras')}>
                          Ir para Regras
                        </Botao>
                      }
                    >
                      Ligar esta habilidade não basta: o agente só transfere quando as instruções mandarem. Escreva nas regras quando e para quem transferir. Ex.: &quot;Se o contato pedir orçamento, transfira para a equipe Comercial.&quot;
                    </Alerta>
                  )}
                  {ligada && !(HABILIDADES_COM_CONFIG as readonly string[]).includes(chave) && agente.perfil.quandoUsar?.[chave] && (
                    <p className="u-help">
                      <strong>Quando o agente usa:</strong> {agente.perfil.quandoUsar[chave]}
                    </p>
                  )}
                  {ligada && (HABILIDADES_COM_CONFIG as readonly string[]).includes(chave) && <BlocoAcao chave={chave} nome={nome} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function EtapaHabilidades() {
  return (
    <div className="u-agente-etapa">
      <Habilidades />
    </div>
  );
}
