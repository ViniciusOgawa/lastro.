# lastro

Sistema web de controle financeiro para pequenas empresas: boletos a pagar,
vendas do dia e relatórios, num lugar só.

## O que o sistema faz

| Tela | Para que serve |
|---|---|
| **Início** | Boletos atrasados, que vencem hoje e nos próximos 7 dias; vendas de hoje e do mês, comparadas com o mesmo período do mês anterior |
| **Mês** | Calendário com o total de cada dia, totais do mês (pago e a pagar) e a lista de boletos com paginação |
| **Lançar boleto** | Código de barras ou linha digitável que preenche valor e vencimento (com leitor USB), foto do boleto que preenche tudo (com a chave da IA), beneficiário com busca, mês travado, aviso de possível boleto repetido; Enter salva e prepara o próximo |
| **Últimos lançados** | Os boletos na ordem em que foram cadastrados, agrupados por dia, para conferir com o papel |
| **Caixa** | Fluxo de caixa de 30, 60 ou 90 dias a partir do saldo informado: vendas pelo prazo de cada forma de pagamento, boletos no vencimento e dias no vermelho |
| **Vendas** | Uma linha por dia com dinheiro, Pix, débito e crédito; cada dia é salvo sozinho |
| **Relatórios** | Pago, a vencer e atrasado por semana, mês ou ano, com gráfico por beneficiário; exporta para Excel (CSV) e PDF; baixa o backup de todos os dados |
| **Buscar** | Encontra boletos de qualquer mês por parte do nome do beneficiário, valor, situação (inclusive cancelados), intervalo de vencimento ou linha digitável |
| **Beneficiários** | Cadastro de quem emite os boletos |

Cada boleto pode ser pago (com data e valor reais, que podem incluir juros),
editado ou cancelado. Boletos cancelados saem das listas e dos totais, mas
continuam guardados no banco.

## Tecnologia

- [Next.js](https://nextjs.org) 16 com TypeScript, para as telas e o servidor.
- [Supabase](https://supabase.com), para o banco de dados (Postgres) e o login.
- [Claude](https://platform.claude.com) (opcional), para ler a foto do boleto.
  A foto é enviada à Anthropic; o valor e o vencimento são conferidos pela
  linha digitável, e nada é salvo sem revisão.
- [Lucide](https://lucide.dev), para os ícones.
- [Barlow](https://fonts.google.com/specimen/Barlow) (licença SIL OFL), para o
  logotipo.

## Configuração

As variáveis ficam num arquivo `.env.local`, que não vai para o repositório.
Use o [`.env.example`](.env.example) como modelo.

| Variável | Obrigatória | O que é |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Sim | Endereço do projeto no Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sim | Chave **publicável** do projeto |
| `NOME_DA_EMPRESA` | Não | Nome da empresa, mostrado no menu abaixo do logotipo |
| `ANTHROPIC_API_KEY` | Não | Chave **secreta** da API da Anthropic, para ler os dados do boleto pela foto. Sem ela, a foto só é anexada |

Use sempre a chave publicável. A chave secreta (`service_role`) nunca deve ir
para o `.env.local`, para a Vercel nem para o código.

## Como rodar no computador

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Crie o `.env.local` a partir do `.env.example` e preencha as variáveis.

3. Inicie o servidor e abra <http://localhost:3000>:

   ```bash
   npm run dev
   ```

O comando usa os certificados do sistema operacional (`--use-system-ca`, Node.js
22.15 ou mais novo), porque antivírus como o Kaspersky trocam o certificado das
conexões e o Node.js recusaria a leitura da foto.

Para conferir o código e gerar a versão de produção:

```bash
npm run lint
```

```bash
npm run build
```

## Preparar o Supabase (uma única vez)

1. Crie um projeto em <https://supabase.com>.
2. No **SQL Editor**, rode, nesta ordem, cada arquivo de
   [`supabase/migrations`](supabase/migrations):

   | Arquivo | O que faz |
   |---|---|
   | `0001_esquema_inicial.sql` | Cria as tabelas, as regras de acesso e as categorias iniciais |
   | `0002_beneficiario_da_descricao.sql` | Liga boletos antigos aos beneficiários pelo nome digitado na descrição; num banco novo, não faz nada |
   | `0003_vendas.sql` | Cria a tabela das vendas de cada dia |
   | `0004_codigo_e_anexo.sql` | Acrescenta o código de barras e o anexo dos boletos, e cria o espaço de arquivos privado `boletos` |
   | `0005_saldos.sql` | Cria a tabela do saldo informado, usada no fluxo de caixa |

3. Em **Authentication > Sign In / Providers**, desligue **Allow new users to
   sign up**. O sistema não tem tela de cadastro.
4. Em **Authentication > Users**, crie os usuários (e-mail e senha).

## Publicar na internet (Vercel)

1. Crie uma conta em <https://vercel.com> entrando com o GitHub.
2. Em **Add New > Project**, importe este repositório. A Vercel reconhece o
   Next.js sozinha; não mude os comandos de build.
3. Em **Settings > Environment Variables**, cadastre as variáveis da tabela de
   configuração.
4. Clique em **Deploy**. Depois disso, cada envio ao ramo `main` publica uma
   nova versão sozinho. Uma variável nova ou alterada só vale depois de um novo
   deploy.

## Backup

O plano gratuito do Supabase não faz backup. Em **Relatórios > Baixar backup**,
o sistema gera um arquivo JSON com todas as tabelas. As fotos dos boletos ficam
no Storage do Supabase e não entram no arquivo.

Para restaurar, as tabelas devem ser gravadas na ordem em que aparecem no
arquivo. Num projeto novo do Supabase, os usuários têm outros identificadores,
e as colunas `criado_por` e `pago_por` precisam ser esvaziadas antes.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `src/app/login` | Tela de entrada e ações de entrar e sair |
| `src/app/(app)` | Telas internas, só para quem está logado |
| `src/app/(app)/contas` | Lançar, editar, pagar e cancelar boletos; últimos lançados |
| `src/app/(app)/vendas` | Registro diário de vendas |
| `src/app/(app)/relatorios` | Relatórios por período e por beneficiário |
| `src/componentes` | Peças de tela reaproveitadas: menu, tabela de boletos, paginação, logotipo |
| `src/lib` | Regras sem tela: datas, valores, períodos, consultas ao banco |
| `src/lib/supabase` | Conexão com o Supabase |
| `src/proxy.ts` | Renova a sessão e barra quem não está logado |
| `src/app/globals.css` | Cores, fontes e componentes visuais |
| `supabase/migrations` | Esquema do banco de dados |

## Identidade visual

- **Logotipo:** "lastro" em minúsculas na fonte Barlow, seguido de um ponto
  quadrado azul. Fica em [`src/componentes/marca.tsx`](src/componentes/marca.tsx).
- **Ícone da aba:** um "l." branco com o ponto azul num quadrado grafite, em
  [`src/app/icon.svg`](src/app/icon.svg).
- **Cores:** grafite `#1f2329` no menu e no login; azul aço `#3d5a80` sobre
  fundos claros e `#9fb6d6` sobre o grafite.

## Observações sobre o banco

- No banco, os beneficiários ficam na tabela `favorecidos` e os boletos na
  tabela `contas`.
- As tabelas `categorias`, `recorrencias` e `compras` e as colunas
  `descricao` e `observacao` são de versões anteriores. Continuam guardadas,
  mas o sistema não as usa mais.
- Todo usuário logado enxerga todos os dados. O sistema atende **uma empresa
  por banco**: para outra empresa, use outro projeto no Supabase e outro
  deploy.
