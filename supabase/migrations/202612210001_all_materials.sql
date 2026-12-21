-- Record every material a project used, not only the main one.
-- Safe to run more than once. finish_project stays for pages opened before this update.
begin;
alter table public.project_materials drop constraint if exists project_materials_pkey;
alter table public.project_materials
 add column if not exists id uuid not null default gen_random_uuid(),
 add column if not exists kind text,
 add column if not exists weight numeric check(weight>0);
alter table public.project_materials add constraint project_materials_pkey primary key(id);
create index if not exists project_materials_project on public.project_materials(project_id);

create or replace function public.finish_project_materials(pid uuid,template text,used jsonb,choice text,picture text,assessment text,saved numeric)
returns void language plpgsql security definer set search_path='' as $$
declare main text; item record; total numeric:=0;
begin
 if auth.uid() is null or choice not in ('Keep','Share','Sell','Donate') then raise exception 'Invalid completion'; end if;
 if jsonb_typeof(used)<>'array' or jsonb_array_length(used) not between 1 and 40 then raise exception 'Choose the materials you used'; end if;
 select category into main from public.project_templates where id=template;
 insert into public.projects(id,owner_id,template_id,outcome,photo,savings) values(pid,auth.uid(),template,choice,picture,saved);
 for item in select * from jsonb_to_recordset(used) as u(material_id uuid,quantity integer,weight numeric) order by material_id loop
 insert into public.project_materials(project_id,material_id,quantity,kind,weight)
 select pid,m.id,item.quantity,m.category,item.weight from public.materials m
 where m.id=item.material_id and m.owner_id=auth.uid() and m.available and m.condition='Clean'
 and item.quantity between 1 and m.quantity and item.weight between 0.01 and m.weight*item.quantity
 for update of m;
 if not found then raise exception 'Check the material quantity, condition and weight'; end if;
 update public.materials set quantity=quantity-item.quantity where id=item.material_id;
 total:=total+item.weight;
 end loop;
 if not exists(select 1 from public.project_materials where project_id=pid and kind=main) then raise exception 'Include the main material'; end if;
 insert into public.project_verifications(project_id,assessment) values(pid,assessment);
 insert into public.impact_records(project_id,weight) values(pid,total);
end $$;
revoke all on function public.finish_project_materials from public,anon;
grant execute on function public.finish_project_materials to authenticated;
notify pgrst,'reload schema';
commit;
