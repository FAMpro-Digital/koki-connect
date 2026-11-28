'use strict';
// L'ancienne adresse koki-connect.vercel.app renvoie vers le domaine officiel, à la même page.
// Les aperçus Vercel (autres adresses *.vercel.app) ne sont pas redirigés.
const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');const path=require('node:path');
const v=JSON.parse(fs.readFileSync(path.join(__dirname,'..','vercel.json'),'utf8'));
test('redirection permanente de koki-connect.vercel.app vers www.kokiconnect.com',()=>{
 const r=(v.redirects||[]).filter(x=>(x.has||[]).some(h=>h.type==='host'));
 assert.equal(r.length,1);
 assert.deepEqual(r[0],{source:'/:path*',has:[{type:'host',value:'koki-connect.vercel.app'}],destination:'https://www.kokiconnect.com/:path*',permanent:true});
});
