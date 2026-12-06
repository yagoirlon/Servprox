import assert from "node:assert/strict";
import test from "node:test";
import {mkdtemp, mkdir, copyFile, writeFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";

test("Servprox workspace launcher loads the root .env and preserves explicit environment",async()=>{
 const root=await mkdtemp(join(tmpdir(),"servprox-env-test-"));
 try{
  await mkdir(join(root,"scripts"));
  const launcher=join(root,"scripts","servprox-env.mjs");
  const fake=join(root,"pnpm.cjs");
  await copyFile(new URL("./servprox-env.mjs",import.meta.url),launcher);
  await writeFile(join(root,".env"),"SERVPROX_FIXTURE_VALUE=from-file\n");
  await writeFile(fake,'console.log(JSON.stringify({value:process.env.SERVPROX_FIXTURE_VALUE,args:process.argv.slice(2),cwd:process.cwd()}));');
  const env={...process.env,npm_execpath:fake};
  delete env.SERVPROX_FIXTURE_VALUE;
  const run=(extra={})=>spawnSync(process.execPath,[launcher,"--filter","sample","dev"],{cwd:tmpdir(),env:{...env,...extra},encoding:"utf8"});
  const result=run();
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),{value:"from-file",args:["--filter","sample","dev"],cwd:root});
  const override=run({SERVPROX_FIXTURE_VALUE:"explicit"});
  assert.equal(override.status,0,override.stderr);
  assert.equal(JSON.parse(override.stdout).value,"explicit");
 }finally{await rm(root,{recursive:true,force:true});}
});
