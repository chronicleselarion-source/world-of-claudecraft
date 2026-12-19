import {readFileSync,writeFileSync} from 'node:fs';
const path='server/main.ts';
const before=readFileSync(path,'utf8');
const open='server.listen(config.port, () => {';
const privateOnly="server.listen(config.port, '127.0.0.1', () => {";
if(!before.includes(privateOnly)){
 if(before.split(open).length!==2)throw new Error('Review game server bind point before exposing the test gateway');
 writeFileSync(path,before.replace(open,privateOnly));
}
