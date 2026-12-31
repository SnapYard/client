import { readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

/** Days that the relay keeps a report, and that a copy of its picture may stay on the computer that fetched it. */
const DAYS = 90
/** Deletes the copies of pictures whose reports are older than that. A report's name begins with when it came, in UTC. */
export function clearCopies(folder: string, now = Date.now()) {
  const oldest = new Date(now - DAYS * 86_400_000).toISOString().replace(/\D/g, '').slice(0, 14)
  let files: string[] = []
  try {
    files = readdirSync(folder)
  } catch {
    // None was ever fetched.
  }
  const old = files.filter(f => /^\d{14}-[0-9a-f]{8}\.jpg$/.test(f) && f.slice(0, 14) < oldest)
  for (const f of old) rmSync(join(folder, f))
  return old.length
}

/**
 * A script that lists the newest reports in a folder on the server, in Node's own words, for `node -e`.
 * AWS cuts what a command says after 24,000 characters, and strangers write the reports, so it keeps to less than that by itself.
 */
export const listScript = (
  folder: string,
) => `const fs=require('fs'),z=require('zlib'),d=${JSON.stringify(folder + '/')};
let all=[];try{all=fs.readdirSync(d).sort().reverse()}catch{}
const cut=(v,n)=>typeof v==='string'?(v.length>n?v.slice(0,n)+'…':v):typeof v==='number'?v:undefined,
pack=o=>z.gzipSync(JSON.stringify([all.length,o])).toString('base64'),out=[];
for(const f of all.slice(0,25)){let r;try{r=JSON.parse(fs.readFileSync(d+f,'utf8'))}catch{}
if(!r||typeof r!=='object')r={text:'(unreadable)'};
const o={text:cut(r.text,1000)};
for(const k of ['build','island','doing','players','screen','browser','quality','fps'])o[k]=cut(r[k],160);
if(Array.isArray(r.at))o.at=r.at.slice(0,3).map(v=>cut(v,20));
if(Array.isArray(r.errors))o.errors=r.errors.slice(0,4).map(v=>cut(v,300));
o.picture=!!r.picture;out.push([f,o]);
if(pack(out).length>20000)out[out.length-1]=[f,{text:cut(r.text,60),picture:o.picture}];
if(pack(out).length>23000){out.pop();break}}
process.stdout.write(pack(out))`
