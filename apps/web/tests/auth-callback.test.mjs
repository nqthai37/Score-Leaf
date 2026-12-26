import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const bundle = await build({
  entryPoints: [fileURLToPath(new URL("../app/auth/callback/route.ts", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "esm",
  plugins: [{ name: "callback-boundaries", setup(b) {
    b.onResolve({filter: /^(next\/server|@\/lib\/supabase\/server)$/}, a => ({path:a.path, namespace:"mock"}));
    b.onLoad({filter:/.*/,namespace:"mock"}, a => ({contents:a.path==="next/server"
      ? "export const NextResponse={redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})}"
      : "export const createClient=async()=>({auth:{verifyOtp:args=>globalThis.verify(args),exchangeCodeForSession:(...args)=>globalThis.exchange(...args)}})"}));
  }}],
});
const {GET,POST}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].text).toString("base64"));
test("confirmation, recovery and expired callback links", async()=>{
  for(const [response,destination] of [
    [{data:{redirectType:null},error:null},"/review"],
    [{data:{redirectType:"recovery"},error:null},"/settings/reset-password"],
    [{data:{session:null},error:{message:"expired"}},"/login?signin=error&next=%2Freview"],
  ]){
    globalThis.exchange=(code,options)=>{assert.equal(code,"example");assert.equal(options.flowId,"sample");return response};
    const url=new URL("http://127.0.0.1:3000/auth/callback?next=/review&code=example&sb_flow_id=sample");
    const result=await GET({url:url.href,nextUrl:url});
    assert.equal(result.status,303);
    assert.equal(result.headers.get("location"),url.origin+destination);
  }
  delete globalThis.exchange;
});

test("an expired recovery link opens the form for requesting another", async () => {
  const url = new URL("https://scoreleaf.vercel.app/auth/callback?error=access_denied&next=/settings/reset-password");
  const result = await GET({url: url.href, nextUrl: url});
  const target = new URL(result.headers.get("location"));
  assert.equal(target.pathname, "/login");
  assert.equal(target.searchParams.get("next"), "/settings/reset-password");
  assert.equal(target.searchParams.get("signin"), "error");
});

test("email links work in a fresh browser and previews do not redeem them", async () => {
  const origin = "https://scoreleaf.vercel.app";
  const url = new URL("/auth/callback", origin);
  const form = new URLSearchParams({type:"signup",token_hash:"example",next:"/review"});
  url.search = form.toString();
  const landing = await GET({url:url.href,nextUrl:url});
  assert.equal(landing.headers.get("referrer-policy"), "strict-origin");
  assert.match(await landing.text(), /method="post"/);
  const submit = (from = origin) => POST({
    url:url.href, nextUrl:url, headers:new Headers({origin:from}), formData:async()=>form,
  });
  assert.equal((await submit("https://example.com")).status,403);
  assert.equal((await submit("null")).status,403);
  globalThis.verify = args => {
    assert.equal(args.type, form.get("type"));
    assert.equal(args.token_hash,"example");
    return {data:{session:{}},error:null};
  };
  assert.match(await (await submit()).text(), /Email confirmed/);
  form.set("type","magiclink");
  assert.equal((await submit()).headers.get("location"),origin+"/review");
  form.set("next","/settings/reset-password");
  assert.equal((await submit()).headers.get("location"),origin+"/dashboard");
  form.set("next","/review");
  form.set("type","recovery");
  assert.equal((await submit()).headers.get("location"),origin+"/settings/reset-password");
  globalThis.verify = () => ({data:{},error:{code:"otp_expired"}});
  assert.equal((await submit()).headers.get("location"),origin+"/login?signin=expired&next=%2Fsettings%2Freset-password");
  delete globalThis.verify;
});
