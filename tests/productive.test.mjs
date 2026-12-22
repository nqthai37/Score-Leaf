import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const owner='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const other='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const job='cccccccc-cccc-4ccc-cccc-cccccccccccc';
try {
 await db.exec(`create role anon;create role authenticated;create role service_role;
 alter default privileges in schema public grant execute on functions to anon, authenticated;
 create schema private;create schema auth;create schema storage;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.owner')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select current_setting('test.claims')::jsonb$$;
 create table storage.objects(bucket_id text,name text,created_at timestamptz default now());
 create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 grant usage on schema auth to authenticated;`);
 await db.exec(await readFile(new URL('../supabase/migrations/202612080008_productive_practice.sql',import.meta.url),'utf8'));
 const policies = await db.query(`select count(*)::int as total from pg_tables
   where schemaname in ('public','private') and tablename like 'productive_%' and rowsecurity`);
 assert.equal(policies.rows[0].total, 4);
 const permissions = await db.query(`select proname,
   has_function_privilege('anon',oid,'execute') as anonymous,
   has_function_privilege('authenticated',oid,'execute') as learner,
   has_function_privilege('service_role',oid,'execute') as worker
   from pg_proc where pronamespace='public'::regnamespace and proname like '%productive%'`);
 assert.equal(permissions.rows.length, 5);
 for (const fn of permissions.rows) {
   assert.equal(fn.anonymous, false, fn.proname);
   const learnerAction = ['submit_productive','delete_productive'].includes(fn.proname);
   assert.equal(fn.learner, learnerAction, fn.proname);
   if (!learnerAction) assert.equal(fn.worker, true, fn.proname);
 }
 await db.query('insert into auth.users values($1),($2)',[owner,other]);
 await db.query("select set_config('test.owner',$1,false),set_config('test.claims','{}',false)",[owner]);
 await db.exec('set role authenticated');
 const submit=(id,task='email-1')=>db.query("select public.submit_productive($1,$2,'My reply')",[id,task]);
 await assert.rejects(submit(job),/Invitation/);
 await db.query("select set_config('test.claims',$1,false)",[JSON.stringify({app_metadata:{productive_beta:true}})]);
 await submit(job);await submit(job);
 await assert.rejects(submit(other),/already processing/);
 await assert.rejects(db.exec('select public.claim_productive()'),/permission denied/);
 await db.query("select set_config('test.owner',$1,false)",[other]);
 assert.equal((await db.exec('select id from public.productive_submissions'))[0].rows.length,0);
 await db.exec('reset role');
 assert.equal((await db.exec('select * from public.claim_productive()'))[0].rows[0].status,'Grading');
 assert.equal((await db.exec('select * from public.claim_productive()'))[0].rows.length,0);
 console.log('PASS: invitation, account isolation, duplicate submission, quota and exclusive job claim');
} finally {await db.close();}
