begin;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 80), created_at timestamptz default now()
);
create table public.materials (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 100), category text not null, quantity integer not null check(quantity between 0 and 10000),
 dimensions text not null default '', weight numeric not null check(weight>0 and weight<=1000000),
 condition text not null check(condition in ('Clean','Needs cleaning','Damaged','Unsafe')),
 photo text not null default '', available boolean not null default true, created_at timestamptz default now()
);
create table public.project_templates (
 id text primary key, title text not null, category text not null, created_at timestamptz default now()
);
insert into public.project_templates(id,title,category) values
 ('planter','Hanging planter','Plastic bottle'),('organizer','Desk organizer','Cardboard'),('holder','Pencil holder','Tin can');
create table public.tutorial_steps (
 template_id text references public.project_templates, step integer not null, operation text not null, created_at timestamptz default now(), primary key(template_id,step)
);
insert into public.tutorial_steps(template_id,step,operation)
select id, n, op from (values
 ('planter',array['display','highlight','cut','punch','attach','combine','insert']),
 ('organizer',array['display','cut','fold','glue','insert','stack']),
 ('holder',array['display','rotate','paint','insert'])) as plan(id,ops),
 lateral unnest(ops) with ordinality as steps(op,n);
create table public.recommendations (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 results jsonb not null,created_at timestamptz default now()
);
create table public.projects (
 id uuid primary key,owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 template_id text not null references public.project_templates,
 outcome text not null check(outcome in ('Keep','Share','Sell','Donate','Sold','Donated')),
 photo text not null default '',revenue numeric not null default 0 check(revenue between 0 and 1000000),
 savings numeric not null default 0 check(savings between 0 and 1000000),
 created_at timestamptz not null default now()
);
create table public.project_materials (
 project_id uuid references public.projects on delete cascade,material_id uuid references public.materials on delete set null,
 quantity integer not null default 1,created_at timestamptz default now(),primary key(project_id)
);
create table public.project_verifications (
 project_id uuid primary key references public.projects on delete cascade,assessment text not null,created_at timestamptz default now()
);
create table public.impact_records (
 project_id uuid primary key references public.projects on delete cascade,weight numeric not null check(weight>0),created_at timestamptz default now()
);
create table public.marketplace_listings (
 id uuid primary key,owner_id uuid not null default auth.uid() references auth.users on delete cascade, project_id uuid unique references public.projects on delete cascade,
 title text not null,description text not null,materials text not null,location text not null,seller text not null,
 price numeric not null check(price between 0 and 1000000),category text not null check(category in ('Raw materials','Upcycled products','Free & donation','Community showcase')),
 photo text not null, available boolean not null default true,created_at timestamptz default now()
);
create table public.saved_listings (
 owner_id uuid not null default auth.uid() references auth.users on delete cascade,listing_id uuid references public.marketplace_listings on delete cascade,
 created_at timestamptz default now(),primary key(owner_id,listing_id)
);
create table public.custom_requests (
 id uuid primary key, owner_id uuid not null default auth.uid() references auth.users on delete cascade, title text not null,description text not null,
 budget numeric not null check(budget between 0 and 1000000),creator text not null,category text not null,created_at timestamptz default now()
);
create table public.listing_inquiries (
 id uuid primary key,author_id uuid not null default auth.uid() references auth.users on delete cascade,
 listing_id uuid not null references public.marketplace_listings on delete cascade,body text not null,contact text not null,created_at timestamptz default now()
);
create table public.request_offers (
 id uuid primary key,author_id uuid not null default auth.uid() references auth.users on delete cascade,
 request_id uuid not null references public.custom_requests on delete cascade,body text not null,contact text not null,created_at timestamptz default now()
);
create index on public.materials(owner_id);
create index on public.projects(owner_id,created_at);
create index on public.project_materials(material_id);
create index on public.recommendations(owner_id);
create index on public.marketplace_listings(owner_id);
create index on public.marketplace_listings(available,category);
create index on public.custom_requests(owner_id);
create index on public.listing_inquiries(listing_id);
create index on public.request_offers(request_id);

do $$
declare t text;
begin
 foreach t in array array['profiles','materials','project_templates','tutorial_steps','recommendations','projects','project_materials','project_verifications','impact_records','marketplace_listings','saved_listings','custom_requests','listing_inquiries','request_offers'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;
grant select on public.project_templates,public.tutorial_steps,public.marketplace_listings to anon;
grant insert,update,delete on public.profiles,public.materials,public.recommendations,public.saved_listings,public.custom_requests,public.marketplace_listings to authenticated;
grant insert on public.listing_inquiries, public.request_offers to authenticated;
create policy own on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy own on public.materials for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy own on public.recommendations for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy templates on public.project_templates for select using(true);
create policy steps on public.tutorial_steps for select using(true);
create policy own on public.projects for select using(owner_id=auth.uid());
create policy own on public.project_materials for select using(exists(select 1 from public.projects where id=project_id));
create policy own on public.project_verifications for select using(exists(select 1 from public.projects where id=project_id));
create policy own on public.impact_records for select using(exists(select 1 from public.projects where id=project_id));
create policy own on public.marketplace_listings for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid() and (project_id is null or exists(select 1 from public.projects p where p.id=project_id and p.owner_id=auth.uid())));
create policy visible on public.marketplace_listings for select using(available);
create policy own on public.saved_listings for all using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy own on public.custom_requests for all using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy browse on public.custom_requests for select to authenticated using(true);
create policy send on public.listing_inquiries for insert with check(author_id=auth.uid() and exists(select 1 from public.marketplace_listings where id=listing_id and available and category<>'Community showcase' and owner_id<>auth.uid()));
create policy read on public.listing_inquiries for select using(author_id=auth.uid() or exists(select 1 from public.marketplace_listings where id=listing_id and owner_id=auth.uid()));
create policy send on public.request_offers for insert with check(author_id=auth.uid() and exists(select 1 from public.custom_requests where id=request_id and owner_id<>auth.uid()));
create policy read on public.request_offers for select using(author_id=auth.uid() or exists(select 1 from public.custom_requests where id=request_id and owner_id=auth.uid()));

create function public.finish_project(pid uuid,material uuid,template text,grams numeric,choice text,picture text,assessment text,saved numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or choice not in ('Keep','Share','Sell','Donate') then raise exception 'Invalid completion'; end if;
 update public.materials m set quantity=quantity-1
 where m.id=material and m.owner_id=auth.uid() and m.available and m.quantity>0 and m.condition='Clean' and grams between 0.01 and m.weight
 and m.category=(select category from public.project_templates where id=template);
 if not found then raise exception 'Check the material quantity, condition and weight'; end if;
 insert into public.projects(id,owner_id,template_id,outcome,photo,savings) values(pid,auth.uid(),template,choice,picture,saved);
 insert into public.project_materials(project_id,material_id) values(pid,material);
 insert into public.project_verifications(project_id,assessment) values(pid,assessment);
 insert into public.impact_records(project_id,weight) values(pid,grams);
end $$;
create function public.confirm_transfer(pid uuid,amount numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.projects set outcome=case when outcome='Sell' then 'Sold' else 'Donated' end,revenue=amount
 where owner_id=auth.uid() and id=pid and ((outcome='Sell' and amount>0) or (outcome='Donate' and amount=0));
 if not found then raise exception 'No pending transfer'; end if;
 update public.marketplace_listings set available=false where project_id=pid and owner_id=auth.uid();
end $$;
-- Bound model usage by account, including parallel serverless requests.
create table public.ai_usage (
 owner_id uuid primary key references auth.users on delete cascade,
 started_at timestamptz not null default now(),
 calls int not null default 1
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon,authenticated;
create function public.claim_ai_call() returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into public.ai_usage as usage(owner_id) values(auth.uid())
 on conflict(owner_id) do update set
 calls=case when usage.started_at<=now()-interval '1 hour' then 1 else usage.calls+1 end,
 started_at=case when usage.started_at<=now()-interval '1 hour' then now() else usage.started_at end
 where usage.calls<30 or usage.started_at<=now()-interval '1 hour';
 return found;
end $$;
revoke all on function public.claim_ai_call from public;
grant execute on function public.claim_ai_call to authenticated;
create function public.platform_impact() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('weight',coalesce(sum(weight),0),'total',count(*),'kept',count(*) filter(where outcome='Keep'),'transferred',count(*) filter(where outcome in ('Sold','Donated'))) from public.impact_records i join public.projects p on p.id=i.project_id;
$$;
revoke all on function public.finish_project,public.confirm_transfer,public.platform_impact from public;
grant execute on function public.finish_project,public.confirm_transfer to authenticated;
grant execute on function public.platform_impact to anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('scrap-photos','scrap-photos',false,2097152,array['image/jpeg']),('scrap-market','scrap-market',true,2097152,array['image/jpeg']);
create policy upload_scrap on storage.objects for insert to authenticated
 with check(bucket_id in ('scrap-photos','scrap-market') and (storage.foldername(name))[1]=auth.uid()::text);
create policy read_scrap on storage.objects for select to authenticated
 using(bucket_id in ('scrap-photos','scrap-market') and (storage.foldername(name))[1]=auth.uid()::text);
create policy delete_scrap on storage.objects for delete to authenticated
 using(bucket_id in ('scrap-photos','scrap-market') and (storage.foldername(name))[1]=auth.uid()::text);
commit;
