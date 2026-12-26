// Run from repository root. No external requests or real saves.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const core=fs.readFileSync('js/10-core.js','utf8');
const ctx={
 nextPullIsPity:()=>false,rollGemGrade:()=>1,randomHeroOfGrade:g=>g,
 grants:0,grantHero:g=>{ctx.grants++;return {g}}};
vm.runInNewContext(core.match(/function _pullGem10Draw\(\)[\s\S]*?\n\}/)[0],ctx);
console.log('displayed',ctx._pullGem10Draw().length,'grants',ctx.grants);
assert.equal(ctx.grants,11);
const gift={id:'crimson_v110_gems_1000',title:'v1.1.0 업데이트 선물',body:'함께해 주셔서 감사합니다.',tickets:0,gems:1000,gold:0,expires:'2027-01-10'};
const items=[gift,{...gift,id:'expired',expires:'2000-01-01'}];
class TestDate extends Date { static now(){return Date.parse("2026-12-27")} }
const sandbox={Date:TestDate,window:{fetch:async()=>({ok:true,json:async()=>({ok:true,items})})},S:{gems:17,claimedMail:{}}};
vm.runInNewContext(fs.readFileSync('js/55-mail.js','utf8'),sandbox);
setImmediate(()=>{
 const mail=sandbox.window.caMail;
 assert.equal(mail.pendingCount(),1);
 mail.claim(gift.id);
 assert.equal(sandbox.S.gems,1017);
 sandbox.S=JSON.parse(JSON.stringify(sandbox.S));
 mail.claim(gift.id);mail.claim('expired');mail.claimAll();
 assert.equal(sandbox.S.gems,1017);
 assert.equal(mail.pendingCount(),0);
 console.log('mail PASS',JSON.stringify(gift));
});
