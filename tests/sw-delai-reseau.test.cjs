const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const sw=fs.readFileSync('sw.js','utf8');
test('le service worker sert la version complète sans attendre le réseau',()=>{
  assert.ok(sw.includes("e.respondWith(releaseFile('/index.html', req))"));
  assert.ok(sw.includes('if (saved) return saved'));
  assert.ok(!sw.includes('Promise.race'));
  assert.ok(!sw.includes('supabase.co'));
});
