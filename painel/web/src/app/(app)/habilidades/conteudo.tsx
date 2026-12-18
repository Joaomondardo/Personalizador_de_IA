'use client';

import { CabecalhoPagina, EstadoSemPermissao, Pagina } from '@/componentes';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { ehMaster } from '../../_sessao/permissoes';
import { ehContaUpp } from '../../_tipos/acesso';
import { HabilidadesEmpresa } from './_componentes/HabilidadesEmpresa';
import { HabilidadesGlobais } from './_componentes/HabilidadesGlobais';

/**
 * Uma tela, duas familias de rota: a conta cliente liga e desliga as habilidades da empresa (/tenant/skills);
 * a conta Upp mantem o catalogo global (/skills). A escolha aqui e so conveniencia: a API recusa a rota errada.
 */
export function ConteudoHabilidades() {
  const { sessao } = useSessao();
  if (ehContaUpp(sessao) && !ehMaster(sessao)) {
    // /skills exige MASTER: sem MASTER nem busca.
    return (
      <Pagina larga>
        <CabecalhoPagina titulo="Habilidades" />
        <EstadoSemPermissao mensagem="Só administradores da Upp mantêm o catálogo global de habilidades. Se você precisa deste acesso, fale com quem administra a conta da Upp." />
      </Pagina>
    );
  }
  return ehContaUpp(sessao) ? <HabilidadesGlobais /> : <HabilidadesEmpresa />;
}
