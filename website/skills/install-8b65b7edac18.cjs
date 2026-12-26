'use strict';
// NEXT project installer. No global installation or package hooks.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root='https://next-visuals.com/skills/';
const fail=message=>{throw new Error(message)};
function fetchFile(relative){
  if(relative && !/^data\/[0-9a-f]{40}\.bin$/.test(relative))fail('Invalid download path.');
  try{
    return execFileSync('curl',['-q','--fail','--silent','--show-error','--proto','=https','--max-time','90','--retry','2',root+relative],{maxBuffer:16*1024*1024,stdio:['ignore','pipe','inherit']});
  }catch{fail('Cannot reach the NEXT library. Check your connection and try again.')}
}
function readPassword(){
  if(!process.stdin.isTTY)fail('Run this command in an interactive terminal.');
  try{
    return execFileSync('/bin/bash',['--noprofile','--norc','-c',
      'IFS= read -rs -p "Library password: " value || exit 1; printf "\\n" >&2; printf "%s" "$value"'],
      {env:{PATH:'/bin:/usr/bin'},stdio:['inherit','pipe','inherit'],maxBuffer:8192});
  }catch{fail('Password entry cancelled.')}
}
function decrypt(box,key){
  try{
    const decipher=crypto.createDecipheriv('aes-256-gcm',key,box.subarray(0,12));
    decipher.setAuthTag(box.subarray(-16));
    return Buffer.concat([decipher.update(box.subarray(12,-16)),decipher.final()]);
  }finally{key.fill(0)}
}
function getArchive(slug){
  const gate=fetchFile('').toString();
  const catalogId=gate.match(/data\/([0-9a-f]{40})\.bin/);
  if(!catalogId)fail('Library unavailable. Copy a fresh command from NEXT.');
  const catalog=fetchFile(catalogId[0]);
  const pass=readPassword();
  let html;
  try{
    const key=crypto.pbkdf2Sync(pass,catalog.subarray(0,32),1200000,32,'sha256');
    html=decrypt(catalog.subarray(32),key);
  }catch{fail('Unable to unlock the library. Check the password and try again.')}
  finally{pass.fill(0)}
  const tag='<script id="files" type="application/json">';
  const begin=html.indexOf(tag);
  const end=html.indexOf('</script>',begin);
  if(begin<0||end<0)fail('Catalogue format changed. Copy a new install command.');
  const files=JSON.parse(html.subarray(begin+tag.length,end).toString());
  html.fill(0);
  if(!Object.hasOwn(files,slug))fail('That skill is unavailable in this library.');
  const [file,encoded]=files[slug];
  const box=fetchFile('data/'+file+'.bin');
  try{return decrypt(box,Buffer.from(encoded,'base64'))}
  catch{fail('The package could not be verified. Nothing was installed.')}
}
function stat(file){
  try{return fs.lstatSync(file)}catch(e){if(e.code!=='ENOENT')throw e}
}
function checkFolder(file){
  const info=stat(file);
  if(info&&!info.isDirectory())fail('Expected a project directory, not a link or file at '+file);
}
function install(){
  const [agent,slug,original]=process.argv.slice(2);
  if(!['claude','codex'].includes(agent)||!/^[a-z0-9][a-z0-9-]*$/.test(slug||''))fail('Use the install command from the library.');
  const project=fs.realpathSync(process.cwd());
  if(project===fs.realpathSync(os.homedir())||project===path.parse(project).root)fail('Open your project folder in Terminal first.');
  const parent=agent==='codex'?'.agents':'.claude';
  const skills=path.join(parent,'skills');
  const name=original||slug;
  if(!/^[a-z0-9][a-z0-9-]*$/.test(name))fail('Invalid skill name.');
  const dest=path.join(skills,name);
  const check=()=>{
    checkFolder(parent);
    checkFolder(skills);
    if(stat(dest))fail(dest+' already exists. No files were replaced.');
  };
  check();
  console.log('Installing '+slug+' in '+path.join(project,dest));
  const archive=getArchive(slug);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'next-install-'));
  try{
    const zip=path.join(tmp,'package.zip'),out=path.join(tmp,'unpacked');
    fs.writeFileSync(zip,archive,{flag:'wx',mode:0o600});
    archive.fill(0);
    const names=execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trimEnd().split('\n');
    const kit=name!==slug;
    const wrapper=names[0].split('/')[0];
    if(!/^[a-z0-9][a-z0-9 ._-]*$/i.test(wrapper))fail('Unexpected archive folder.');
    const prefix=kit?wrapper+'/':name+'/';
    const folder=kit?prefix+name:name;
    if(!names.includes(folder+'/SKILL.md')||names.some(s=>!s.startsWith(prefix)||s.includes('\\')||s.split('/').includes('..')))fail('Unexpected package layout.');
    const attrs=execFileSync('unzip',['-Z','-l',zip],{encoding:'utf8'});
    if(/^l[rwx-]{9}/m.test(attrs))fail('Symbolic links are not supported.');
    execFileSync('unzip',['-qq','-n',zip,'-d',out],{stdio:['ignore','pipe','pipe']});
    const src=path.join(out,folder);
    const doc=fs.readFileSync(path.join(src,'SKILL.md'),'utf8');
    if(doc.match(/^name:\s*["']?([\w.-]+)/m)?.[1]!==name)fail('The skill name did not match.');
    if(kit)fs.copyFileSync(path.join(out,wrapper,'START HERE.md'),path.join(src,'START HERE.md'),fs.constants.COPYFILE_EXCL);
    check();
    fs.mkdirSync(skills,{recursive:true});
    check();
    fs.mkdirSync(dest);
    try{
      for(const item of fs.readdirSync(src)){
        fs.cpSync(path.join(src,item),path.join(dest,item),{recursive:true,force:false,errorOnExist:true});
      }
    }catch(e){
      fail('Copy incomplete ('+e.code+'). Review '+dest+' before retrying.');
    }
    console.log('Installed '+dest+'. Start a new '+(agent==='claude'?'Claude Code':'Codex')+' session in this project.');
  }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
try{install()}catch(e){console.error(e.message);process.exitCode=1}
