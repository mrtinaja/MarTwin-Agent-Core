import assert from 'node:assert/strict';
const base = process.env.TEST_BASE_URL || 'http://localhost:3100';
for (const route of ['/api/workspace','/api/connections','/api/google','/api/context']) {
  const response = await fetch(base+route); assert.equal(response.status,401,route+' requiere autenticación');
}
for (const [route,method] of [['/api/workspace','PUT'],['/api/connections','POST'],['/api/connections','DELETE'],['/api/chat','POST'],['/api/context','POST'],['/api/context','DELETE']]) {
  const cross = await fetch(base+route,{method,headers:{'Content-Type':'application/json',Origin:'https://untrusted.invalid'},body:'{}'}); assert.equal(cross.status,403);
  const unauth = await fetch(base+route,{method,headers:{'Content-Type':'application/json',Origin:base},body:'{}'}); assert.equal(unauth.status,401);
}
for (const route of ['/api/docs/read','/api/system/files','/documentacion/prompts/CORE_BEHAVIOR.md']) assert.equal((await fetch(base+route)).status,404,route+' histórico no expuesto');
const home = await fetch(base); assert.equal(home.status,200); assert.equal(home.headers.get('x-frame-options'),'DENY');
const health = await (await fetch(base+'/api/health')).json(); assert.equal(health.status,'ok');
assert.ok(!(await home.text()).includes('logs_cotizacion'));
console.log('HTTP: autenticación, origen, aislamiento de rutas históricas, cabeceras y health verificados.');
