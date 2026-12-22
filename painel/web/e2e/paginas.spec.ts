// Fumaca de navegacao: toda tela do menu abre sem a tela de erro, com titulo (h1) e a entrada correta ativa na barra lateral.
import { expect, test } from './fixtures';
import { aguardarCasca, entrarComo } from './ajudantes';

const CLIENTE: Array<[rota: string, menu: string | null, titulo: RegExp]> = [
  ['/agentes', 'Agentes', /^Agentes$/],
  ['/empresa', 'Sobre a empresa', /^Sobre a empresa$/],
  ['/bases', 'Base de conhecimento', /^Bases de conhecimento$/],
  ['/integracao', 'Integração', /^Integração$/],
  // Fora do menu desde 22/12 (E4.6): abre pelo endereço direto.
  ['/habilidades', null, /^Habilidades$/],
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
      test(`${rota} abre, tem titulo e ${menu ? `marca "${menu}" no menu` : 'nada fica marcado no menu'}`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(rota);
        await aguardarCasca(page);
        await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(titulo);
        const barra = page.getByRole('complementary', { name: 'Menu principal' });
        if (menu) await expect(barra.getByRole('link', { name: menu, exact: true })).toHaveAttribute('aria-current', 'page');
        else await expect(barra.locator('[aria-current="page"]')).toHaveCount(0);
        await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
      });
    }
  });
}
