/* Makes the website version of the game in public/ from the game page (../index.html).
   Every change below must match exactly once, so a changed game page stops the build instead of breaking quietly. */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const here = new URL('.', import.meta.url), at = p => new URL(p, here);
let s = fs.readFileSync(at('../index.html'), 'utf8');
const R = (a, b) => { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`found ${n} times: ${a.slice(0, 90)}`); s = s.replace(a, () => b); };

// 3D library: served by this site, checked against the same fingerprints the game page uses
fs.rmSync(at('public/'), { recursive: true, force: true }); fs.mkdirSync(at('public/lib/'), { recursive: true });
for (const [src, out, tag] of [
  ['node_modules/three/build/three.min.js', 'three.min.js', /<script src="[^"]*three\.min\.js" integrity="(sha384-[^"]+)"[^>]*><\/script>/],
  ['node_modules/three/examples/js/controls/OrbitControls.js', 'OrbitControls.js', /<script src="[^"]*OrbitControls\.js" integrity="(sha384-[^"]+)"[^>]*><\/script>/]]) {
  const b = fs.readFileSync(at(src)), m = s.match(tag), h = 'sha384-' + createHash('sha384').update(b).digest('base64');
  if (!m || m[1] !== h) throw new Error(`${out}: fingerprint does not match`);
  fs.writeFileSync(at('public/lib/' + out), b); s = s.replace(m[0], () => `<script src="/lib/${out}"></script>`);
}

// page head: the security rules are sent as headers instead (_headers below)
R(`<meta http-equiv="Content-Security-Policy" content="object-src 'none'; base-uri 'none'; form-action 'none'">\n`, '<meta name="description" content="Buy up a city beneath the sea with your friends. A 3D board game for 2 to 8 players.">\n<link rel="icon" href="/app/icon.svg">\n<link rel="manifest" href="/manifest.webmanifest">\n<link rel="apple-touch-icon" href="/app/icon-apple.png">\n<meta name="theme-color" content="#0a4fa0">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="Play Or Die">\n');

// fonts: served by this site too, so the app looks right without internet
fs.mkdirSync(at('public/fonts/'));
const faces = [['Nunito', '200 1000', '@fontsource-variable/nunito', 'nunito', 'wght'], ['Lilita One', '400', '@fontsource/lilita-one', 'lilita-one', '400']].flatMap(([fam, w, pkg, f, k]) => {
  fs.copyFileSync(at(`node_modules/${pkg}/LICENSE`), at(`public/fonts/${f}-license.txt`));
  return [['latin-ext', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0'], ['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212']].map(([sub, range]) => {
    const n = `${f}-${sub}.woff2`; fs.copyFileSync(at(`node_modules/${pkg}/files/${f}-${sub}-${k}-normal.woff2`), at('public/fonts/' + n));
    return `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(/fonts/${n}) format("woff2");unicode-range:${range}}`; }); });
R('<link rel="preconnect" href="https://fonts.googleapis.com">\n', '');
R('<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;800;900&family=Lilita+One&display=swap" rel="stylesheet">\n<style>', `<style>\n${faces.join('\n')}
#bInstall{display:block;width:max-content;min-height:44px;margin:12px 0 0;padding:0 20px;font-size:15px}#bInstall[hidden],#installTip[hidden]{display:none}
#installTip{width:fit-content;max-width:340px;margin:10px 0 0;padding:10px 14px;border-radius:14px;background:#0e2f4d;color:#fff;font-size:15px}
@media(max-width:900px){#bInstall,#installTip{margin-inline:auto}}`);
R(`onclick="location.reload()"`, 'data-reload');

// rooms: 6-character codes, no public list, the server says who the host is
R(`for(let q=0;q<4;q++)c+=codeChars`, 'for(let q=0;q<6;q++)c+=codeChars');
R(`NET.pod=await NET.room.join('pod-'+c)}catch(e){$('#onErr').textContent='Could not open a room right now. Try again.';return}`,
  `NET.pod=await NET.room.join(c,{create:true})}catch(e){$('#onErr').textContent=e.text||'Could not open a room right now. Try again.';return}\n NET.me=NET.pod.me;NET.pod.onState(netState);`);
{ const a = s.indexOf(' const ad=NET.room.peers().find(pr=>!pr.sameTab&&pr.presence&&pr.presence.ad&&pr.presence.ad.c===c'), end = " try{NET.pod=await NET.room.join('pod-'+c)}catch(e){return err('Could not join right now. Try again.')}\n", b = s.indexOf(end);
  if (a < 0 || b < a) throw new Error('joinRoom changed');
  s = s.slice(0, a) + ` if(NET.joining)return;NET.joining=true;err('Joining…');\n try{NET.pod=await NET.room.join(c)}catch(e){NET.joining=false;return err(e.text||'Could not join right now. Try again.')}\n err('');NET.me=NET.pod.me;NET.pod.onState(netState);\n` + s.slice(b + end.length); }
R('NET.code=c;NET.hostPeer=ad.peer;', 'NET.code=c;NET.hostPeer=NET.pod.host;');
R(`if(!/^[a-z0-9]{4}$/.test(c))return err('Enter the 4-letter room code.');`, `if(!/^[a-z0-9]{6}$/.test(c))return err('Enter the 6-character room code.');`);
R(`joinRoom(clean($('#onCode').value,4).toLowerCase())`, `joinRoom(clean($('#onCode').value.trim(),6).toLowerCase())`);
R('<input id="onCode" maxlength="4" placeholder="Code" aria-label="Room code" style="width:110px;', '<input id="onCode" maxlength="6" value="${esc(NET.inv||\'\')}" placeholder="Code" aria-label="Room code" autocomplete="off" style="width:130px;');
R(`\n   <h3 style="margin-top:12px">Open rooms</h3><div class="rooms" id="onList"></div><p class="onote" id="onErr"></p></div>`, '\n   <p class="onote" id="onErr">${NET.inv?"You have an invitation. Pick your name and token, then press Join.":"Ask the host for the room code."}</p></div>');
R('NET.kicked.add(pr.peer);drawOnline()', 'NET.kicked.add(pr.peer);NET.pod.kick(pr.peer);drawOnline()');

// invite link
// someone who was invited only needs Join
R('<div class="ob"><h3>Create a room</h3>', '<div class="ob"${NET.inv?\' style="display:none"\':""}><h3>Create a room</h3>');
R('<button id="onJoin">Join</button>', '<button id="onJoin"${NET.inv?\' class="pri"\':""}>Join</button>');
R(`Friends open this same game, choose Play online and join with this code\${isHost?'':''}.</p>`, `Send your friends the link, or let them type this code under Play online.</p><div class="orow" style="margin-top:8px"><button id="onInv">Copy invite link</button></div>`);
R(` $('#onLeave').onclick=()=>location.reload()}`, ` $('#onInv').onclick=async e=>{const t=location.origin+'/#room='+NET.code,b=e.currentTarget;try{await navigator.clipboard.writeText(t);b.textContent='Link copied'}catch(x){$('#onErr').textContent=t}};
 $('#onLeave').onclick=()=>{if(NET.pod)NET.pod.leave();location.replace(location.pathname);location.reload()}}
/* connection messages */
let tagWas=null;function netState(w){const t=$('#netTag');if(w==='left')return;if(w==='ok'){if(tagWas!=null){t.textContent=tagWas[0];t.style.display=tagWas[1];tagWas=null}return}
 NET.why=w;if(tagWas==null)tagWas=[t.textContent,t.style.display];t.style.display='block';t.textContent=w==='lost'?'Connection lost. Reconnecting…':'Online game ended';
 if(w!=='lost'&&NET.mode==='host'&&!NET.started){NET.view='lobby';NET.mode='local';NET.pod=null;drawOnline();const e=$('#onErr');if(e)e.textContent='The room was closed. Create a new one.'}}`);
R(`modal('<h2 style="font-size:26px">The host left</h2><p style="color:var(--muted)">This game has ended because the host closed it.</p>`, `const kk=NET.why==='kicked',ll=NET.why==='lost-for-good'||NET.why==='gone';modal('<h2 style="font-size:26px">'+(kk?'You were removed':ll?'Connection lost':'The host left')+'</h2><p style="color:var(--muted)">'+(kk?'The host removed you from this room.':ll?'You could not be reconnected to this game.':'This game has ended because the host closed it.')+'</p>`);
R(`<h3>Online play isn't available here</h3><p>Open this game on claude.ai while signed in. Everyone who should play needs the game shared with them, then they open the same link at the same time.</p>`, `<h3>Online play isn't available right now</h3><p>Reload the page and try again.</p>`);
R('drawSetup();\nfunction startGame()', `drawSetup();
{const m=location.hash.match(/^#room=([a-z0-9]{6})$/i);if(m){NET.inv=m[1].toLowerCase();setTab(true)}}
addEventListener('hashchange',()=>{if(/^#room=[a-z0-9]{6}$/i.test(location.hash)&&!NET.pod)location.reload()});
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-reload]'))location.reload()});
function startGame()`);

// the game script goes into its own file, so the page can refuse every inline script
{ const a = s.lastIndexOf('<script>'), b = s.lastIndexOf('</script>'); fs.writeFileSync(at('public/game.js'), s.slice(a + 8, b));
  s = s.slice(0, a) + '<script src="/net.js"></script>\n<script src="/game.js"></script>\n<script src="/app.js"></script>' + s.slice(b + 9); }
if (/<script(?! src="\/)/.test(s) || /\son[a-z]+="/.test(s)) throw new Error('inline script left in the page');
for (const f of ['net.js', 'app.js']) fs.copyFileSync(at('client/' + f), at('public/' + f));
fs.cpSync(at('client/app/'), at('public/app/'), { recursive: true });

// every file address gets a fingerprint, so a saved copy can never be mixed with a newer page
const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 10), files = ['/', '/manifest.webmanifest'];
s = s.replace(/(?:src|href)="(\/[^"?]+\.(?:js|svg|png))"|url\((\/fonts\/[^)]+)\)/g, (m, a, b) => { const p = a || b, u = p + '?v=' + hash(fs.readFileSync(at('public' + p))); files.push(u); return m.replace(p, u); });
fs.writeFileSync(at('public/index.html'), s);
fs.writeFileSync(at('public/manifest.webmanifest'), JSON.stringify({
  id: '/', name: 'Play Or Die', short_name: 'Play Or Die', description: 'Buy up a city beneath the sea with your friends. A 3D board game for 2 to 8 players.',
  start_url: '/', scope: '/', display: 'standalone', orientation: 'any', background_color: '#38c9f2', theme_color: '#0a4fa0', lang: 'en', categories: ['games'],
  icons: [{ src: '/app/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/app/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/app/icon-mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  screenshots: [{ src: '/app/shot-wide.jpg', sizes: '1280x800', type: 'image/jpeg', form_factor: 'wide', label: 'An octopus juggles the dice' }, { src: '/app/shot-phone.jpg', sizes: '390x844', type: 'image/jpeg', form_factor: 'narrow', label: 'The board on a phone' }]
}, null, 1));
const sw = fs.readFileSync(at('client/sw.js'), 'utf8').replace('__FILES__', () => JSON.stringify(files));
fs.writeFileSync(at('public/sw.js'), sw.replace('__VERSION__', hash(sw + s)));
fs.writeFileSync(at('public/_headers'), `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; manifest-src 'self'; worker-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000
`);
console.log('built public/', fs.readdirSync(at('public/')).join(' '));
