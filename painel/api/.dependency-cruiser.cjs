// Regras de arquitetura (docs/architecture.md, seções 2 a 4). `npm run verificar:arquitetura`.
// Falhar aqui é crítico: não afrouxe uma regra para fazer o código passar, corrija a dependência.

// Pacotes npm aparecem com o caminho resolvido (node_modules/...), por isso o prefixo.
const PACOTES_FRAMEWORK = '^node_modules/(@nestjs/|@prisma/|\\.prisma/|express/|pg/|rxjs/|cookie-parser/|helmet/|morgan/|multer/|rotating-file-stream/)';
const PACOTES_BANCO = '^node_modules/(@prisma/|\\.prisma/|pg/)';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-puro',
      comment:
        'domain/ não importa infrastructure, application, presentation, Nest, Prisma nem bibliotecas de I/O (regra 2).',
      severity: 'error',
      from: { path: '^src/(modulos/[^/]+|compartilhado)/domain/' },
      to: {
        path: [
          '^src/(modulos/[^/]+|compartilhado)/(infrastructure|application|presentation)/',
          '^src/compartilhado/http/',
        ],
      },
    },
    {
      name: 'domain-sem-framework',
      comment: 'domain/ não importa Nest, Prisma, Express nem driver de banco.',
      severity: 'error',
      from: { path: '^src/(modulos/[^/]+|compartilhado)/domain/' },
      to: { path: PACOTES_FRAMEWORK, dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'application-sem-infra',
      comment:
        'application/ usa portas (interfaces de repositório), nunca infrastructure nem presentation (regra 2). ' +
        'Exceção: utilitários sem I/O de banco do kernel (ambiente, cifra, senha, logger).',
      severity: 'error',
      from: { path: '^src/modulos/[^/]+/application/' },
      to: {
        path: '^src/(modulos/[^/]+|compartilhado)/(infrastructure|presentation)/',
        pathNot: '^src/compartilhado/infrastructure/(ambiente|cifra|senha|logger|contexto-requisicao)\\.ts$',
      },
    },
    {
      name: 'application-sem-prisma',
      comment: 'application/ não acessa banco: nada de @prisma/client nem pg (regra 3).',
      severity: 'error',
      from: { path: '^src/modulos/[^/]+/application/' },
      to: { path: PACOTES_BANCO },
    },
    {
      name: 'presentation-sem-banco',
      comment: 'presentation/ não tem SQL nem acesso a banco e não importa repositórios (regra 2).',
      severity: 'error',
      from: { path: '^src/modulos/[^/]+/presentation/' },
      to: { path: [PACOTES_BANCO, '^src/modulos/[^/]+/infrastructure/', '^src/compartilhado/infrastructure/prisma'] },
    },
    {
      name: 'prisma-so-na-infraestrutura',
      comment: '@prisma/client e pg só em infrastructure/ (de um módulo ou do compartilhado).',
      severity: 'error',
      from: { path: '^src/', pathNot: '/infrastructure/' },
      to: { path: PACOTES_BANCO, dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'modulos-so-pela-api-ou-eventos',
      comment:
        'Um módulo só importa outro por application/api/ (interface pública) ou domain/eventos/ (regra 4). Tipos públicos são reexportados pelo *.api.ts.',
      severity: 'error',
      from: { path: '^src/modulos/([^/]+)/' },
      to: {
        path: '^src/modulos/([^/]+)/',
        pathNot: ['^src/modulos/$1/', '^src/modulos/[^/]+/application/api/', '^src/modulos/[^/]+/domain/eventos/'],
      },
    },
    {
      name: 'compartilhado-sem-modulos',
      comment: 'compartilhado/ é o kernel técnico: não depende de nenhum módulo de negócio.',
      severity: 'error',
      from: { path: '^src/compartilhado/' },
      to: { path: '^src/modulos/' },
    },
    {
      name: 'sem-circulares',
      comment: 'Ciclos são proibidos: conhecimento emite BaseRevisada e agentes escuta.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    exclude: { path: ['/tests/', '\\.spec\\.ts$'] },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'default'] },
  },
};
