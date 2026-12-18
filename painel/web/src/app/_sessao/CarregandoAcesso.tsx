import { CascaAutenticacao, Esqueleto } from '@/componentes';

/** Fallback de Suspense das telas de acesso: a casca ja aparece, so o formulario carrega. */
export function CarregandoAcesso() {
  return (
    <CascaAutenticacao titulo="Carregando">
      <div role="status" className="u-stack">
        <span className="u-sr-only">Carregando</span>
        <Esqueleto altura="2.5rem" />
        <Esqueleto altura="2.5rem" />
        <Esqueleto altura="2.5rem" forma="pilula" />
      </div>
    </CascaAutenticacao>
  );
}
