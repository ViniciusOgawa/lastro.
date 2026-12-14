-- Código de barras e anexo dos boletos.
--
-- * contas.codigo_barras: a linha digitável (47 ou 48 algarismos), para
--   copiar na hora de pagar.
-- * contas.anexo: caminho do arquivo (foto ou PDF do boleto) no espaço de
--   arquivos "boletos".
-- * Espaço de arquivos "boletos", privado: só usuários logados leem e gravam.
--
-- Rode uma única vez, no SQL Editor do Supabase. Não mexe nos dados atuais.

begin;

alter table public.contas
  add column codigo_barras text
    check (codigo_barras is null or codigo_barras ~ '^[0-9]{44,48}$'),
  add column anexo text;

-- Espaço de arquivos privado, com até 10 MB por arquivo e só imagens e PDF.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'boletos',
  'boletos',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do nothing;

create policy "boletos: usuarios logados leem"
  on storage.objects for select to authenticated
  using (bucket_id = 'boletos');

create policy "boletos: usuarios logados enviam"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'boletos');

create policy "boletos: usuarios logados trocam"
  on storage.objects for update to authenticated
  using (bucket_id = 'boletos');

create policy "boletos: usuarios logados apagam"
  on storage.objects for delete to authenticated
  using (bucket_id = 'boletos');

commit;
