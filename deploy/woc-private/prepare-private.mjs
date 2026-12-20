import {readFileSync,writeFileSync} from 'node:fs';
const path='server/main.ts';
const before=readFileSync(path,'utf8');
const open='server.listen(config.port, () => {';
const privateOnly="server.listen(config.port, '127.0.0.1', () => {";
if(!before.includes(privateOnly)){
 if(before.split(open).length!==2)throw new Error('Review game server bind point before exposing the test gateway');
 writeFileSync(path,before.replace(open,privateOnly));
}

// Give startup timeouts actionable boundaries without weakening readiness,
// changing database timeouts, or running migrations against a second database.
let main=readFileSync(path,'utf8');
if(!main.includes('[private boot] readiness prerequisites complete')){
 const points=[
  ['  // wait for the database (it may still be starting in docker)',"  console.info('[private boot] connecting to database');"],
  ['  await ensureSchema();',"  console.info('[private boot] database connected; starting schema');"],
  ['  await seedOAuthClients();',"  console.info('[private boot] schema complete; seeding clients');"],
  ['  const game = liveGame();\n  const bankLedgerGrowthMonitor',"  console.info('[private boot] clients seeded; initializing world');"],
  ["  console.log('database ready');","  console.info('[private boot] readiness prerequisites complete');"],
 ];
 for(const [anchor,log] of points){
  if(main.split(anchor).length!==2)throw new Error('Review startup logging anchor: '+anchor);
  main=main.replace(anchor,log+'\n'+anchor);
 }
 writeFileSync(path,main);
}
