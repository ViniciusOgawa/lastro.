-- Saldo informado: quanto a empresa tem em caixa e no banco no início de um
-- dia. O fluxo de caixa parte do saldo mais recente e projeta os dias
-- seguintes. Cria uma tabela nova; não mexe nos dados atuais.
--
-- Rode uma única vez, no SQL Editor do Supabase.

begin;

create table public.saldos (
  dia date primary key,
  valor numeric(14, 2) not null,
  criado_por uuid references auth.users (id) default auth.uid(),
  atualizado_em timestamptz not null default now()
);

create trigger saldos_atualizado_em
  before update on public.saldos
  for each row execute function public.marcar_atualizacao();

alter table public.saldos enable row level security;

create policy "usuarios logados" on public.saldos
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.saldos to authenticated;

commit;
