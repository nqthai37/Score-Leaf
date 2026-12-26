import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { Window } from "happy-dom";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

test("password errors keep the form open and success precedes dashboard replacement", async () => {
  const window = new Window();
  const redirects = [];
  const router = { replace: path => redirects.push(path) };
  const user = { id: "test" };
  let error = new Error("Try a different password.");
  const mocks = {
    "next/navigation": { useRouter: () => router },
    "./study-provider": { useStudy: () => ({ user }) },
    "@/lib/supabase/client": { createClient: () => ({
      auth: { updateUser: async () => ({ error }) },
    }) },
  };
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("../src/components/password-settings.tsx", import.meta.url))],
    bundle: true, write: false, platform: "node", format: "cjs",
    external: ["react", "react/*", ...Object.keys(mocks)],
  });
  const require = createRequire(import.meta.url);
  const module = { exports: {} };
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(
    id => mocks[id] ?? require(id), module, module.exports,
  );
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { act, createElement } = require("react");
  const host = document.createElement("div");
  document.body.append(host);
  const root = require("react-dom/client").createRoot(host);
  const submit = () => act(async () => {
    host.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  });
  try {
    await act(async () => root.render(createElement(module.exports.PasswordSettings, { recovery: true })));
    await submit();
    assert.match(host.querySelector('[role="alert"]').textContent, /different password/);
    error = null;
    await submit();
    assert.match(host.querySelector('[role="status"]').textContent, /Password updated successfully/);
    assert.equal(host.querySelector("form"), null);
    assert.deepEqual(redirects, []);
    await window.happyDOM.waitUntilComplete();
    assert.deepEqual(redirects, ["/dashboard"]);
  } finally {
    await act(async () => root.unmount());
    await window.happyDOM.close();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    delete globalThis.document;
    delete globalThis.window;
  }
});
