import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const foundation=file('online/economy/supabase/migrations/20261217000100_foundation.sql');
const story=file('online/economy/supabase/migrations/20261217000200_private_story_save.sql');
const installer=file('online/economy/supabase/setup/story-and-social-after-foundation.sql');
test('one-paste installer matches the individual versions and installs only after foundation',async()=>{
  execFileSync(process.execPath,[new URL('../tools/economy/build-social-setup.mjs',import.meta.url).pathname,'--check']);
  const db=new PGlite();
  try{
    await db.exec(file('tools/sql/auth-stub.sql'));
    await assert.rejects(db.exec(installer),/Apply the initial online migration/);
    await db.exec('rollback');
    await db.exec(foundation);
    await db.exec(installer);
    const sql="select to_regclass('economy_private.story_saves') a,to_regclass('economy_private.social_profiles') b";
    assert.deepEqual((await db.query(sql)).rows[0],{a:'economy_private.story_saves',b:'economy_private.social_profiles'});
    await assert.rejects(db.exec(installer),/A later migration is already installed/);
    await db.exec('rollback');
    const before=(await db.query(sql)).rows[0];
    assert.deepEqual(before,{a:'economy_private.story_saves',b:'economy_private.social_profiles'});
  }finally{await db.close();}
});
test('existing story installation is left untouched; the standalone social migration can be used',async()=>{
  const db=new PGlite();
  try{
    await db.exec(file('tools/sql/auth-stub.sql'));
    await db.exec(foundation);
    await db.exec(story);
    await assert.rejects(db.exec(installer),/A later migration is already installed/);
    await db.exec('rollback');
    assert.equal((await db.query("select to_regclass('economy_private.social_profiles') x")).rows[0].x,null);
    await db.exec(file('online/economy/supabase/migrations/20261217000300_social.sql'));
    assert.equal((await db.query("select to_regclass('economy_private.social_profiles') x")).rows[0].x,'economy_private.social_profiles');
  }finally{await db.close();}
});
