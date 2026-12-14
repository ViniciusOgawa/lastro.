-- Vendas da empresa: um registro por dia, com o total de cada forma de pagamento.
-- Cria uma tabela nova; não mexe nos boletos nem em nenhum outro dado.
--
-- Rode uma única vez, no SQL Editor do Supabase. Se algo falhar no meio, nada
-- é gravado.

begin;

create table public.vendas (
  dia date primary key,
  dinheiro numeric(12, 2) not null default 0 check (dinheiro >= 0),
  pix numeric(12, 2) not null default 0 check (pix >= 0),
  debito numeric(12, 2) not null default 0 check (debito >= 0),
  credito numeric(12, 2) not null default 0 check (credito >= 0),
  -- Dia em que a empresa não abriu: não conta como esquecido.
  fechado boolean not null default false,
  criado_por uuid references auth.users (id) default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  check (not fechado or dinheiro + pix + debito + credito = 0)
);

create trigger vendas_atualizado_em
  before update on public.vendas
  for each row execute function public.marcar_atualizacao();

-- Só usuários logados leem e gravam, como nas outras tabelas.
alter table public.vendas enable row level security;

create policy "usuarios logados" on public.vendas
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.vendas to authenticated;

commit;
