// Fumaca de navegacao: toda tela do menu abre sem a tela de erro, com titulo (h1) e a entrada correta ativa na barra lateral.
import { expect, test } from './fixtures';
import { aguardarCasca, entrarComo } from './ajudantes';

const CLIENTE: Array<[rota: string, menu: string, titulo: RegExp]> = [
  ['/agentes', 'Agentes', /^Agentes$/],
  ['/empresa', 'Sobre a empresa', /^Sobre a empresa$/],
  ['/bases', 'Base de conhecimento', /^Bases de conhecimento$/],
  ['/integracao', 'Integração', /^Integração$/],
  ['/habilidades', 'Habilidades', /^Habilidades$/],
  ['/guias', 'Guias', /Guia/],
];

const UPP: Array<[rota: string, menu: string, titulo: RegExp]> = [
  ['/upp/empresas', 'Empresas', /^Empresas$/],
  ['/upp/perfis', 'Perfis', /Perfis/],
  ['/upp/administradores', 'Administradores', /^Administradores da Upp$/],
  ['/upp/guias', 'Guias', /Guia/],
];

for (const [conta, rotas] of [['alfa', CLIENTE], ['upp', UPP]] as const) {
  test.describe(`telas da conta ${conta === 'alfa' ? 'de cliente' : 'Upp'}`, () => {
    test.beforeEach(async ({ context }) => {
      await entrarComo(context, conta);
    });
    for (const [rota, menu, titulo] of rotas) {
      test(`${rota} abre, tem titulo e marca "${menu}" no menu`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(rota);
        await aguardarCasca(page);
        await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(titulo);
        await expect(page.getByRole('complementary', { name: 'Menu principal' }).getByRole('link', { name: menu, exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
      });
    }
  });
}
