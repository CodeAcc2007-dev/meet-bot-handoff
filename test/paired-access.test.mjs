import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,chmodSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {workspaceSession} from "../connector/workspace.mjs";

test("paired launcher sends only workspace settings to its fixed HTTPS origin",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"meet-pair-"));
  t.after(()=>rmSync(dir,{recursive:true}));
  const origin="https://agency.example",envFile=join(dir,".env");
  writeFileSync(envFile,"MEET_BOT_PASSWORD=fixture\nOPENAI_API_KEY=unrelated\n",{mode:0o600});
  for(const client of ["extension","web"]){
    const token=(client==="extension"?"e":"w").repeat(43);
    const result=await workspaceSession({origin,envFile},client,async(url,opts)=>{
      assert.equal(url,origin+"/api/auth/login");
      assert.equal(opts.redirect,"error");
      assert.deepEqual(JSON.parse(opts.body),{username:"alphacode",password:"fixture",...(client==="extension"?{client}:{})});
      return Response.json({username:"alphacode",...(client==="extension"?{token}:{})},
        {headers:client==="web"?{"Set-Cookie":"meet_session="+token+"; HttpOnly"}:{}});
    });
    assert.deepEqual(result,{token,username:"alphacode",paired:true});
  }
  const never=()=>assert.fail("Unexpected network request");
  await assert.rejects(workspaceSession({origin:"http://agency.example",envFile},"web",never),/Invalid workspace/);
  chmodSync(envFile,0o644);
  await assert.rejects(workspaceSession({origin,envFile},"web",never),/Private settings/);
});
