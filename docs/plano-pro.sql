-- Plano Pro (Bac Bo Live): 7 dias grátis após a aprovação, depois Pro vitalício pago por
-- referência ou QR e liberado pelo administrador ao analisar o comprovativo.
-- Correr uma vez no editor SQL do Supabase (é seguro correr de novo).

-- 1. Plano no perfil
alter table public.profiles
  add column if not exists plan text not null default 'free',
  add column if not exists trial_ends_at timestamptz,
  add column if not exists pro_since timestamptz;
do $$ begin
  alter table public.profiles add constraint profiles_plan_check check (plan in ('free', 'pro'));
exception when duplicate_object then null; end $$;

-- Só administradores mudam estado, e-mail ou plano; o teste de 7 dias começa na aprovação.
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if (new.status is distinct from old.status
        or new.email is distinct from old.email
        or new.plan is distinct from old.plan
        or new.trial_ends_at is distinct from old.trial_ends_at
        or new.pro_since is distinct from old.pro_since)
       and not public.has_role(auth.uid(), 'admin') then
      raise exception 'Not allowed to change status or plan';
    end if;
    if new.id = auth.uid() and public.has_role(auth.uid(), 'admin') and new.status <> 'approved' then
      raise exception 'Admin cannot block own account';
    end if;
  end if;
  if new.status = 'approved' and old.status is distinct from 'approved' and new.trial_ends_at is null then
    new.trial_ends_at := now() + interval '7 days';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Contas aprovadas sem data de fim ganham 7 dias a partir de agora (o admin entra sempre, sem precisar do Pro).
update public.profiles set trial_ends_at = now() + interval '7 days'
  where status = 'approved' and trial_ends_at is null;

-- "Aprovado" passa a significar: conta aprovada E (Pro, teste ativo ou admin).
-- Todas as políticas e funções de servidor que usam is_approved ficam protegidas pelo plano.
create or replace function public.is_approved(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = _user_id and status = 'approved'
      and (plan = 'pro'
           or coalesce(trial_ends_at, created_at + interval '7 days') > now()
           or public.has_role(_user_id, 'admin'))
  )
$$;

-- 1b. Checkout personalizável pelo admin (uma única linha, id = 1)
create table if not exists public.checkout_settings (
  id integer primary key default 1 check (id = 1),
  title text not null default 'Bac Bo Live Pro',
  tagline text not null default 'Pagamento único',
  price_kz integer not null default 5000 check (price_kz > 0),
  benefits text[] not null default array[
    'Sinais do robô em tempo real',
    'Estratégias, histórico e roadmap da mesa',
    'Placar de greens, reds e sequências',
    'Acesso vitalício, sem mensalidades'
  ],
  show_reference boolean not null default true,
  show_qr boolean not null default true,
  entity text not null default '10116',
  reference text not null default '956125296',
  holder text not null default 'Cláudio Salem',
  account text not null default '956 125 296',
  qr_url text,
  updated_at timestamptz not null default now(),
  check (show_reference or show_qr)
);
insert into public.checkout_settings (id) values (1) on conflict (id) do nothing;
grant select, update on public.checkout_settings to authenticated;
grant all on public.checkout_settings to service_role;
alter table public.checkout_settings enable row level security;
drop policy if exists "Signed-in users read checkout" on public.checkout_settings;
create policy "Signed-in users read checkout" on public.checkout_settings
  for select to authenticated using (true);
drop policy if exists "Admins edit checkout" on public.checkout_settings;
create policy "Admins edit checkout" on public.checkout_settings
  for update to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Imagem do QR do checkout: bucket público (é um QR de pagamento), só admins carregam.
insert into storage.buckets (id, name, public) values ('checkout-assets', 'checkout-assets', true)
  on conflict (id) do update set public = true;
drop policy if exists "Admins upload checkout assets" on storage.objects;
create policy "Admins upload checkout assets" on storage.objects for insert to authenticated
  with check (bucket_id = 'checkout-assets' and public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins change checkout assets" on storage.objects;
create policy "Admins change checkout assets" on storage.objects for update to authenticated
  using (bucket_id = 'checkout-assets' and public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins delete checkout assets" on storage.objects;
create policy "Admins delete checkout assets" on storage.objects for delete to authenticated
  using (bucket_id = 'checkout-assets' and public.has_role(auth.uid(), 'admin'));

-- 2. Pedidos de pagamento (caixa de comprovativos do admin)
create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('referencia', 'qr')),
  amount integer not null default 5000,
  proof_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create unique index if not exists payment_requests_one_pending
  on public.payment_requests (user_id) where status = 'pending';
grant select, insert on public.payment_requests to authenticated;
grant all on public.payment_requests to service_role;
alter table public.payment_requests enable row level security;

drop policy if exists "Users read own payments, admins all" on public.payment_requests;
create policy "Users read own payments, admins all" on public.payment_requests
  for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
drop policy if exists "Users send own pending payment" on public.payment_requests;
create policy "Users send own pending payment" on public.payment_requests
  for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'pending' and amount = (select c.price_kz from public.checkout_settings c where c.id = 1)
    and reviewed_at is null and reviewed_by is null
    and (storage.foldername(proof_path))[1] = auth.uid()::text
  );

-- Aprovar/recusar: só administradores; aprovar torna a conta Pro vitalícia.
create or replace function public.review_payment(_id uuid, _approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare _user uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Apenas o administrador pode analisar pagamentos.';
  end if;
  update public.payment_requests
     set status = case when _approve then 'approved' else 'rejected' end,
         reviewed_at = now(), reviewed_by = auth.uid()
   where id = _id and status = 'pending'
   returning user_id into _user;
  if _user is null then raise exception 'Pedido já analisado ou inexistente.'; end if;
  if _approve then
    update public.profiles set plan = 'pro', pro_since = coalesce(pro_since, now()) where id = _user;
  end if;
end $$;
revoke execute on function public.review_payment(uuid, boolean) from public, anon;
grant execute on function public.review_payment(uuid, boolean) to authenticated;

-- Preço do Pro: 5.000 Kz (também se o script já tiver corrido antes).
alter table public.payment_requests alter column amount set default 5000;

-- Administradores não precisam do Pro: retira-o se foi dado só por ser admin.
update public.profiles p set plan = 'free', pro_since = null
  where p.plan = 'pro'
    and exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin')
    and not exists (select 1 from public.payment_requests pr where pr.user_id = p.id and pr.status = 'approved');

-- 3. Comprovativos: bucket privado, cada utilizador na sua pasta, admins leem todos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "Users upload own payment proof" on storage.objects;
create policy "Users upload own payment proof" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users read own payment proof, admins all" on storage.objects;
create policy "Users read own payment proof, admins all" on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role(auth.uid(), 'admin'))
  );

-- 4. Teste grátis também para contas criadas já aprovadas (sem passar por "pendente").
create or replace function public.start_free_week()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and new.trial_ends_at is null then
    new.trial_ends_at := now() + interval '7 days';
  end if;
  return new;
end $$;
drop trigger if exists start_free_week on public.profiles;
create trigger start_free_week before insert on public.profiles
  for each row execute function public.start_free_week();
revoke execute on function public.start_free_week() from public, anon, authenticated;
