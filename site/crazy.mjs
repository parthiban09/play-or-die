/* Makes the CrazyGames upload (crazygames/ and crazygames.zip) from the game page (../index.html).
   CrazyGames rules: relative paths only, no links to other places to play, no own fullscreen button,
   no text selection on long press. This version plays on one device (no online rooms, no install button).
   Every change must match exactly once, so a changed game page stops the build instead of breaking quietly. */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const here = new URL('.', import.meta.url), at = p => new URL(p, here);
let s = fs.readFileSync(at('../index.html'), 'utf8');
const R = (a, b) => { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`found ${n} times: ${a.slice(0, 90)}`); s = s.replace(a, () => b); };
const out = 'crazygames/';
fs.rmSync(at(out), { recursive: true, force: true }); fs.mkdirSync(at(out + 'lib/'), { recursive: true }); fs.mkdirSync(at(out + 'fonts/'));

// 3D library: inside the upload, checked against the fingerprints the game page uses
for (const [src, name, tag] of [
  ['node_modules/three/build/three.min.js', 'three.min.js', /<script src="[^"]*three\.min\.js" integrity="(sha384-[^"]+)"[^>]*><\/script>/],
  ['node_modules/three/examples/js/controls/OrbitControls.js', 'OrbitControls.js', /<script src="[^"]*OrbitControls\.js" integrity="(sha384-[^"]+)"[^>]*><\/script>/]]) {
  const b = fs.readFileSync(at(src)), m = s.match(tag), h = 'sha384-' + createHash('sha384').update(b).digest('base64');
  if (!m || m[1] !== h) throw new Error(`${name}: fingerprint does not match`);
  fs.writeFileSync(at(out + 'lib/' + name), b); s = s.replace(m[0], () => `<script src="lib/${name}"></script>`);
}

// fonts: inside the upload too
const faces = [['Nunito', '200 1000', '@fontsource-variable/nunito', 'nunito', 'wght'], ['Lilita One', '400', '@fontsource/lilita-one', 'lilita-one', '400']].flatMap(([fam, w, pkg, f, k]) => {
  fs.copyFileSync(at(`node_modules/${pkg}/LICENSE`), at(`${out}fonts/${f}-license.txt`));
  return [['latin-ext', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0'], ['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212']].map(([sub, range]) => {
    const n = `${f}-${sub}.woff2`; fs.copyFileSync(at(`node_modules/${pkg}/files/${f}-${sub}-${k}-normal.woff2`), at(out + 'fonts/' + n));
    return `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(fonts/${n}) format("woff2");unicode-range:${range}}`; }); });
R('<link rel="preconnect" href="https://fonts.googleapis.com">\n', '');
R('<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;800;900&family=Lilita+One&display=swap" rel="stylesheet">\n<style>',
  `<style>\n${faces.join('\n')}\nbody{-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;user-select:none;-webkit-touch-callout:none}\n.tabs{display:none!important}
@media(min-width:861px) and (max-height:800px){#setup{overflow:hidden!important}.menu{height:100%!important;min-height:0!important;padding-block:12px!important}
.sel-box{min-height:0!important;max-height:calc(100vh - 24px)!important;overflow:auto!important;overscroll-behavior:contain}.logo{font-size:clamp(56px,15vh,120px)!important}.tagl{margin-block:8px!important}.mchips{margin-top:10px!important}
.sel-box>.lp:has(>#bStart){position:sticky;bottom:calc(-1 * clamp(16px,2.4vw,28px));z-index:2;margin:12px calc(-1 * clamp(16px,2.4vw,28px)) calc(-1 * clamp(16px,2.4vw,28px))!important;padding:12px clamp(16px,2.4vw,28px);background:rgba(6,24,30,.97);box-shadow:0 -10px 18px rgba(6,24,30,.8)}}`);
s = s.replace(/<meta name="claude:search"[^>]*>\n/, '');

// this version is pass & play only: the online tab is hidden and never opened
R('<button id="tOnline">', '<button id="tOnline" hidden disabled>');

// CrazyGames SDK: gameplay start/stop, their mute setting, and midgame video ads at natural breaks only
// (after a player goes bankrupt, and when the game is over before the "Play again" window).
// Ads are switched off by CrazyGames in Basic Launch: every request then fails at once and play simply goes on.
const SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
R('<script src="lib/three.min.js"></script>', `<script src="${SDK}"></script>
<style>#cgAd{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(4,20,30,.55);color:#fff;font:800 20px Nunito,sans-serif;opacity:0;animation:cgIn .3s .35s forwards}@keyframes cgIn{to{opacity:1}}</style>
<script>
window.CG=(()=>{let sdk=null,adOn=false;const quietFns=[];
 const ready=(async()=>{try{if(window.CrazyGames&&CrazyGames.SDK){await CrazyGames.SDK.init();sdk=CrazyGames.SDK;
  try{sdk.game.addSettingsChangeListener(()=>quietFns.forEach(f=>f(CG.quiet())))}catch(e){}}}catch(e){sdk=null}})();
 const call=f=>ready.then(()=>{try{sdk&&f(sdk)}catch(e){}});
 const CG={ready,
  start:()=>call(s=>s.game.gameplayStart()),
  stop:()=>call(s=>s.game.gameplayStop()),
  quiet:()=>{try{return adOn||!!(sdk&&sdk.game.settings&&sdk.game.settings.muteAudio)}catch(e){return adOn}},
  onQuiet:f=>quietFns.push(f),
  // a midgame ad; the game waits (screen blocked) until it has finished or failed, then carries on
  ad:()=>ready.then(()=>new Promise(res=>{if(!sdk)return res();const b=document.createElement('div');b.id='cgAd';b.textContent='One moment…';document.body.appendChild(b);
   let done=false;const fin=()=>{if(done)return;done=true;clearTimeout(t);adOn=false;quietFns.forEach(f=>f(CG.quiet()));b.remove();res()},t=setTimeout(fin,120000);
   try{sdk.ad.requestAd('midgame',{adStarted:()=>{adOn=true;quietFns.forEach(f=>f(true))},adFinished:fin,adError:fin})}catch(e){fin()}})),
  // a break in play: tell CrazyGames, show an ad if one is due, then play resumes
  breakAd:async()=>{CG.stop();await CG.ad();CG.start()}};
 return CG})();
</script>
<script src="lib/three.min.js"></script>`);
R(`function tone(f,d=.12,type='sine',v=.08,slide=0,delay=0){if(!sndOn)return;`, `CG.onQuiet(q=>{try{if(AC)q?AC.suspend():AC.resume()}catch(e){}});\nfunction tone(f,d=.12,type='sine',v=.08,slide=0,delay=0){if(!sndOn||CG.quiet())return;`);
R(`PL=Array.from({length:nP},`, `CG.start();\n PL=Array.from({length:nP},`);
R(` if(cred)for(const s of given)if(s.mort&&s.owner===PL.indexOf(cred)&&!cred.out)await takeMort(cred,s)}`, ` if(cred)for(const s of given)if(s.mort&&s.owner===PL.indexOf(cred)&&!cred.out)await takeMort(cred,s);\n if(alive().length>1)await CG.breakAd()}`);
R(`  setTimeout(()=>modal(\`<h2 class="win"`, `  CG.stop();setTimeout(async()=>{await CG.ad();modal(\`<h2 class="win"`);
R(`<button class="pri" onclick="location.reload()">Play again</button>\`),D(4200));return}`, `<button class="pri" onclick="location.reload()">Play again</button>\`)},D(4200));return}`);

if (/(?:src|href)="https?:/.test(s.replace(`src="${SDK}"`, ''))) throw new Error('an outside link is left: ' + s.match(/(?:src|href)="https?:[^"]*"/)[0]);
fs.writeFileSync(at(out + 'index.html'), s);
fs.rmSync(at('crazygames.zip'), { force: true });
execFileSync('zip', ['-qrX', '../crazygames.zip', '.'], { cwd: new URL(out, here) });
console.log('made crazygames/ and crazygames.zip');
