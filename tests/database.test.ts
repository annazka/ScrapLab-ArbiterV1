import { PGlite } from '@electric-sql/pglite'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { catalog } from '../src/lib/catalog'

test('Supabase migration, private data, atomic impact and marketplace visibility', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const u = randomUUID(),
    other = randomUUID(),
    mid = randomUUID(),
    pid = randomUUID(),
    lid = randomUUID()
  await db.exec(`
 create role authenticated;
 create role anon;
 create schema auth;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${u}'),('${other}');
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid',true)::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create schema storage;
 create table storage.buckets (id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(name text,bucket_id text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 `)
  await db.exec(readFileSync('supabase/migrations/202612140001_scraplab.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/202612200001_members_only.sql', 'utf8'))
  const all = readFileSync('supabase/migrations/202612210001_all_materials.sql', 'utf8')
  await db.exec(all.replace("notify pgrst,'reload schema';", ''))
  // running it twice is safe
  await db.exec(all.replace("notify pgrst,'reload schema';", ''))
  const rows = async (sql: string) => (await db.query(sql)).rows
  for (const r of catalog)
    assert.deepEqual(
      await rows(`select operation from tutorial_steps where template_id='${r.id}' order by step`),
      r.steps.map(({ operation }) => ({ operation })),
    )
  await db.exec(`set role authenticated; set app.uid='${u}';
 insert into materials(id,name,category,quantity,weight,condition) values ('${mid}','Bottle','Plastic bottle',2,100,'Clean')`)
  for (let n = 0; n < 30; n++)
    assert.deepEqual(await rows('select claim_ai_call() as allowed'), [{ allowed: true }])
  assert.deepEqual(await rows('select claim_ai_call() as allowed'), [{ allowed: false }])
  await assert.rejects(db.exec('delete from ai_usage'))
  const finish = (id = pid, g = 80) =>
    db.exec(`select finish_project('${id}','${mid}','planter',${g},'Sell','photo','',0)`)
  await assert.rejects(finish(pid, 120))
  await finish()
  await assert.rejects(finish())
  assert.deepEqual(await rows('select quantity from materials'), [{ quantity: 1 }])
  assert.deepEqual(await rows('select weight::int from impact_records'), [{ weight: 80 }])
  await assert.rejects(db.exec('update impact_records set weight=999'))
  await db.exec(`insert into marketplace_listings(id,project_id,title,description,materials,location,seller,price,category,photo)
 values ('${lid}','${pid}','Plant','New','PET','Town','Maker',4,'Upcycled products','photo');
 set app.uid='${other}'`)
  for (const table of [
    'materials',
    'projects',
    'project_materials',
    'impact_records',
    'project_verifications',
  ])
    assert.equal((await rows('select * from ' + table)).length, 0)
  await assert.rejects(finish(randomUUID()))
  await assert.rejects(db.exec(`select confirm_transfer('${pid}',4)`))
  assert.equal((await rows('select * from marketplace_listings')).length, 1)
  await db.exec(`insert into listing_inquiries(id,listing_id,body,contact) values(gen_random_uuid(),'${lid}','available?','email');
 set app.uid='${u}'`)
  assert.equal((await rows('select * from listing_inquiries')).length, 1)
  await db.exec(`select confirm_transfer('${pid}',4)`)
  await assert.rejects(db.exec(`select confirm_transfer('${pid}',4)`))
  // several materials in one project: every one leaves the stock and counts toward impact
  const rope = randomUUID(),
    two = randomUUID()
  await db.exec(`insert into materials(id,name,category,quantity,weight,condition) values
 ('${rope}','Rope','Rope',1,30,'Clean'),('${randomUUID()}','Bottles','Plastic bottle',0,40,'Clean')`)
  const used = (rows: object[]) =>
    db.exec(
      `select finish_project_materials('${two}','planter','${JSON.stringify(rows)}'::jsonb,'Keep','photo','',0)`,
    )
  await assert.rejects(used([{ material_id: rope, quantity: 1, weight: 20 }]))
  await assert.rejects(
    used([
      { material_id: mid, quantity: 2, weight: 50 },
      { material_id: rope, quantity: 1, weight: 20 },
    ]),
  )
  await assert.rejects(used([{ material_id: mid, quantity: 1, weight: 101 }]))
  await used([
    { material_id: mid, quantity: 1, weight: 70 },
    { material_id: rope, quantity: 1, weight: 25 },
  ])
  assert.deepEqual(await rows(`select quantity from materials where id in ('${mid}','${rope}')`), [
    { quantity: 0 },
    { quantity: 0 },
  ])
  assert.deepEqual(await rows(`select weight::int from impact_records where project_id='${two}'`), [
    { weight: 95 },
  ])
  assert.deepEqual(
    await rows(
      `select kind,quantity,weight::int from project_materials where project_id='${two}' order by kind`,
    ),
    [
      { kind: 'Plastic bottle', quantity: 1, weight: 70 },
      { kind: 'Rope', quantity: 1, weight: 25 },
    ],
  )
  await db.exec('reset app.uid; set role anon')
  await assert.rejects(db.exec('select * from marketplace_listings'))
  await assert.rejects(db.exec('select * from materials'))
  assert.deepEqual(await rows('select platform_impact() as totals'), [
    { totals: { weight: 175, total: 2, kept: 1, transferred: 1 } },
  ])
})
