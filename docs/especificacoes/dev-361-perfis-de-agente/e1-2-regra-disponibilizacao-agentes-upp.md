> Documento do Ruda (DEV-361/DEV-363), convertido do .docx original em `docs/referencia/`.
> **Dados fictícios:** nomes de clientes, agentes, produtos, cidades, endereços, telefones, links e IDs foram trocados por dados inventados, porque este repositório é público. A estrutura e as regras dos prompts foram mantidas.

**UPP TECNOLOGIA**

# E1.2 — Regra de disponibilização dos agentes por empresa

**DOCUMENTAÇÃO FUNCIONAL | PERSONALIZADOR DE AGENTES**

Etapa: E1.2

Objetivo: definir como os agentes do catálogo Upp serão disponibilizados para as empresas.

# 1. Objetivo da etapa

Estabelecer a regra de acesso das empresas aos agentes disponíveis no catálogo da Upp, considerando a estrutura existente atualmente e a evolução futura do produto.

Nesta etapa, o foco é definir a regra de disponibilização. A configuração operacional de cada agente será tratada separadamente.

# 2. Decisão para a versão atual

Na primeira versão, todos os agentes do catálogo estarão disponíveis para todas as empresas.

Na prática, cada empresa terá acesso ao catálogo completo, podendo utilizar os agentes disponíveis e criar suas respectivas instâncias.

Essa decisão considera que atualmente não existe uma segunda área ou tela administrativa destinada ao controle individual dos agentes contratados por cada empresa.

Implementar essa restrição neste momento exigiria desenvolver uma estrutura adicional, aumentando o escopo da entrega.

# 3. Regra comercial futura

Embora a primeira versão disponibilize todos os agentes, a regra comercial desejada para uma evolução futura será:

Cada empresa deverá ter acesso somente aos agentes que efetivamente contratou ou que foram liberados especificamente para ela.

- A Upp mantém um catálogo central de agentes.
- Cada empresa contrata os agentes de que necessita.
- Somente os agentes contratados ficam disponíveis para utilização.
- A Upp poderá controlar quais agentes estão liberados para cada empresa.

Essa regra representa o comportamento futuro desejado, não uma funcionalidade já implementada.

# 4. Conceitos importantes

Agente: modelo disponibilizado no catálogo geral da Upp.

Instância: versão de um agente configurada para atender às necessidades de uma empresa específica.

Liberação: autorização para que determinada empresa tenha acesso e possa utilizar um agente.

Esses conceitos deverão permanecer separados na evolução do produto.

# 5. O que está definido nesta etapa

- Todas as empresas terão acesso a todos os agentes na versão atual.
- O catálogo será centralizado.
- As empresas poderão utilizar os agentes disponíveis.
- A restrição por contratação será uma evolução futura.
- A regra comercial futura será permitir somente os agentes contratados ou liberados para cada empresa.

# 6. O que ficará para uma próxima etapa

Não faz parte desta definição desenvolver ou especificar:

- Tela administrativa para liberar ou bloquear agentes por empresa.
- Configuração individual de acesso.
- Ativação e desativação de agentes por empresa.
- Fluxo de contratação e cancelamento.
- Controle de permissões e disponibilidade por empresa.

Esses pontos serão analisados posteriormente, quando for definida a forma prática de administrar os agentes dentro do sistema.

# 7. Resultado esperado

A E1.2 estabelece uma regra simples para a primeira versão, evitando criar uma complexidade administrativa antes de existir necessidade estrutural para ela.

A solução inicial disponibilizará o catálogo completo para todas as empresas, mantendo registrada a evolução desejada: controle individual dos agentes conforme a contratação de cada cliente.

**STATUS DA E1.2: REGRA DE DISPONIBILIZAÇÃO DEFINIDA.**
