// Makes test-report.html: every test, step by step, with a picture of each step.
// It is one file with everything inside, so it opens in any browser and can be sent to anyone.
const { writeFileSync } = require('fs');
const r = require('./report-results')();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const name = s => s[0].toUpperCase() + s.slice(1);
const LABEL = { passed: 'Passed', failed: 'Failed', flaky: 'Passed on retry', skipped: 'Not run' };
const ICON = { passed: '✓', failed: '✕', flaky: '!', skipped: '–' };

const failed = r ? r.count('failed') : 0, trouble = !r || r.problems.length > 0 || !r.checks.length;
const verdict = trouble ? 'The test run had a problem' : failed ? `${failed} of ${r.checks.length} checks failed` : r.count('flaky') ? 'No failures, but some tests need a look' : `All ${r.checks.length - r.count('skipped')} checks passed`;
const tone = trouble || failed ? 'failed' : r.count('flaky') ? 'flaky' : 'passed';
const commit = process.env.GITHUB_SHA, repo = process.env.GITHUB_REPOSITORY;

const why = (d, steps) => `<div class="why">${d.why.check ? `<p><b>Check:</b> ${esc(d.why.check)}</p>` : ''}${d.why.expected ? `<p><b>Expected:</b> ${esc(d.why.expected)}</p>` : ''}<p><b>What happened:</b> ${esc(d.why.actual)}</p>${steps ? '<p>The test stopped here, so any later steps did not run.</p>' : ''}<details><summary>Technical details</summary><pre>${esc(d.error.slice(0, 2500))}</pre></details></div>`;
const picture = (src, alt) => src ? `<button class="pic" type="button"><img loading="lazy" src="${src}" alt="${esc(alt)}"></button>` : '<p class="none">No picture for this step.</p>';
const run = (t, device, d) => `<div class="run" data-device="${device}"><ol>${d.steps.map((s, i) => `<li class="${s.failed ? 'bad' : ''}"><div class="words"><span class="n">${i + 1}</span><div><p>${esc(s.words)}</p><span class="tag ${s.failed ? 'failed' : 'passed'}">${s.failed ? 'Failed' : 'Passed'}</span>${s.failed && d.why ? why(d, true) : ''}</div></div>${picture(s.image, `${name(device)}, step ${i + 1}: ${s.words}`)}</li>`).join('')}</ol>${d.status === 'failed' && !d.steps.some(s => s.failed) ? `<div class="after"><p><b>Every step passed, but the test found a problem at the end.</b></p>${why(d, false)}${d.finalImage ? picture(d.finalImage, name(device) + ', end of the test') : ''}</div>` : ''}${d.status === 'flaky' ? '<p class="note">This test failed once, then passed. These pictures are from the run that passed.</p>' : ''}</div>`;
const card = t => {
  const runs = Object.entries(t.devices), bad = runs.some(([, d]) => d.status === 'failed');
  return `<details class="test" data-bad="${bad}" data-words="${esc((t.title + ' ' + runs[0][1].steps.map(s => s.words).join(' ')).toLowerCase())}"${bad ? ' open' : ''}><summary><span class="title">${esc(t.title)}</span><span class="tags">${runs.map(([d, x]) => `<span class="tag ${x.status}">${ICON[x.status]} ${name(d)}: ${LABEL[x.status]}</span>`).join('')}</span></summary>${runs.map(([d, x]) => run(t, d, x)).join('')}</details>`;
};
const areas = r ? r.areas.map(a => ({ ...a, bad: a.rows.some(t => Object.values(t.devices).some(d => d.status === 'failed')) })).sort((a, b) => b.bad - a.bad) : [];

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(verdict)} · Cardfolio test report</title><link rel="icon" href="data:,">
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#1a2029;--mute:#566070;--line:#d8dde5;--link:#1f5fbf;--ok:#17663a;--okbg:#e2f4e8;--no:#a5182b;--nobg:#fde7ea;--warn:#7a4d00;--warnbg:#fff1d1;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#12151b;--card:#1b2028;--ink:#eef1f5;--mute:#a6afbd;--line:#333b47;--link:#8ab8ff;--ok:#86dba6;--okbg:#153524;--no:#ff9dab;--nobg:#43181f;--warn:#ffd27a;--warnbg:#3d2d0c;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
header,main{max-width:1080px;margin:0 auto;padding:0 20px}header{padding-top:32px}
h1{font-size:30px;line-height:1.2;margin:4px 0 8px}h1.failed{color:var(--no)}h1.passed{color:var(--ok)}h1.flaky{color:var(--warn)}h2{font-size:21px;margin:32px 0 12px}
p{margin:0}.mute{color:var(--mute)}a{color:var(--link)}
.bar{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);margin-top:16px}
.bar>div{max-width:1080px;margin:0 auto;padding:12px 20px;display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center}
.set{display:flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}.set button{border:0;border-radius:0;background:var(--card);color:var(--ink);font:inherit;padding:8px 14px;min-height:42px;cursor:pointer}.set button+button{border-left:1px solid var(--line)}.set button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
input{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px 12px;min-height:42px;flex:1 1 200px}
:focus-visible{outline:3px solid var(--link);outline-offset:2px}
.test{background:var(--card);border:1px solid var(--line);border-radius:10px;margin:10px 0}.test[data-bad=true]{border-color:var(--no)}
.test>summary{padding:14px 16px;cursor:pointer;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;list-style:none}.test>summary::-webkit-details-marker{display:none}.test>summary::before{content:"▸";color:var(--mute)}.test[open]>summary::before{content:"▾"}
.title{font-weight:600;flex:1 1 200px}.title::first-letter{text-transform:uppercase}.tags{display:flex;flex-wrap:wrap;gap:6px}
.tag{font-size:14px;font-weight:600;border-radius:6px;padding:2px 8px;white-space:nowrap;color:var(--mute);border:1px solid var(--line)}.tag.passed{color:var(--ok);background:var(--okbg);border-color:transparent}.tag.failed{color:var(--no);background:var(--nobg);border-color:transparent}.tag.flaky{color:var(--warn);background:var(--warnbg);border-color:transparent}
ol{list-style:none;margin:0;padding:0}li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,460px);gap:20px;padding:18px 16px;border-top:1px solid var(--line)}li.bad{background:color-mix(in srgb,var(--nobg) 45%,transparent)}
.words{display:flex;gap:12px}.words>div{min-width:0}.words p{margin-bottom:6px}.n{flex:none;width:28px;height:28px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;font-size:14px;font-weight:600}
.pic{padding:0;border:1px solid var(--line);border-radius:8px;background:#0f131b;cursor:zoom-in;overflow:hidden;max-height:340px;display:block;justify-self:start;max-width:100%}.pic img{display:block;max-width:100%;height:auto}.run[data-device=phone] .pic{max-width:220px;max-height:400px}
.why{margin-top:12px;border-left:4px solid var(--no);padding-left:12px;overflow-wrap:anywhere}.why summary{cursor:pointer;color:var(--link)}pre{white-space:pre-wrap;font-size:13px;overflow:auto}
.after,.note,.none{padding:16px}.none{color:var(--mute)}.empty{padding:32px 0;color:var(--mute)}footer{max-width:1080px;margin:0 auto;padding:24px 20px 48px;color:var(--mute);font-size:14px}
[hidden]{display:none!important}
dialog{border:0;padding:0;max-width:96vw;max-height:96vh;background:var(--card);color:var(--ink);border-radius:10px}dialog::backdrop{background:rgba(0,0,0,.8)}dialog .top{position:sticky;top:0;background:var(--card);display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 14px}dialog button{font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:8px;min-height:42px;padding:6px 14px;cursor:pointer;white-space:nowrap}dialog button:disabled{opacity:.4;cursor:default}dialog .move{display:flex;gap:8px}dialog img{display:block;max-width:100%;margin:0 auto}
@media (max-width:760px){li{grid-template-columns:1fr}h1{font-size:25px}}
</style></head><body>
<header><p class="mute">Cardfolio · Test report</p><h1 class="${tone}">${esc(verdict)}</h1>
${r ? `<p>${r.rows.length} tests, each run on ${r.devices.join(' and ')}: ${r.count('passed')} passed, ${failed} failed${r.count('flaky') ? `, ${r.count('flaky')} passed on retry` : ''}${r.count('skipped') ? `, ${r.count('skipped')} not run` : ''}.</p><p class="mute">Run on ${new Date(r.started).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'long', timeStyle: 'short' })} (UK time)${commit && repo ? ` · version <a href="https://github.com/${esc(repo)}/commit/${esc(commit)}">${esc(commit.slice(0, 7))}</a>` : ''}</p>${r.problems.map(p => `<pre>${esc(p.slice(0, 2500))}</pre>`).join('')}` : '<p>There are no results, so something went wrong before testing started.</p>'}
</header>
${r ? `<div class="bar"><div><div class="set" role="group" aria-label="Pictures from">${r.devices.map((d, i) => `<button type="button" data-show="${d}" aria-pressed="${i === 0}">${name(d)}</button>`).join('')}</div><div class="set" role="group" aria-label="Which tests"><button type="button" data-only="all" aria-pressed="true">All tests</button><button type="button" data-only="bad" aria-pressed="false">Failed only</button></div><input type="search" id="find" placeholder="Search tests and steps" aria-label="Search tests and steps"></div></div>
<main>${areas.map(a => `<section><h2>${esc(a.name)}</h2>${[...a.rows].sort((x, y) => Object.values(y.devices).some(d => d.status === 'failed') - Object.values(x.devices).some(d => d.status === 'failed')).map(card).join('')}</section>`).join('')}<p class="empty" id="empty" hidden></p></main>` : ''}
<footer>Select a test to see its steps, and a picture to enlarge it. Each picture shows the screen at the end of its step. Some tests check data or sums instead of a screen, so they have no pictures.</footer>
<dialog aria-label="Picture"><div class="top"><p id="cap"></p><div class="move"><button type="button" id="prev">Previous</button><button type="button" id="next">Next</button><button type="button" id="shut">Close</button></div></div><img alt=""></dialog>
<script>
const $$=s=>[...document.querySelectorAll(s)],box=document.querySelector('dialog');
if(document.querySelector('.bar')){
let only='all',pics=[],at=0;const find=document.getElementById('find'),empty=document.getElementById('empty');
const press=(s,b)=>$$(s).forEach(x=>x.setAttribute('aria-pressed',x===b));
const device=d=>{$$('.run').forEach(x=>x.hidden=x.dataset.device!==d)};
const filter=()=>{const q=find.value.trim().toLowerCase();let n=0;$$('.test').forEach(t=>{t.hidden=(only==='bad'&&t.dataset.bad!=='true')||!t.dataset.words.includes(q);if(!t.hidden)n++});$$('section').forEach(s=>s.hidden=!s.querySelector('.test:not([hidden])'));empty.hidden=n>0;empty.textContent=only==='bad'&&!q?'No tests failed in this run.':'No tests match.'};
$$('[data-show]').forEach(b=>b.onclick=()=>{press('[data-show]',b);device(b.dataset.show)});
$$('[data-only]').forEach(b=>b.onclick=()=>{only=b.dataset.only;press('[data-only]',b);filter()});
find.oninput=filter;
const firstBad=document.querySelector('.run li.bad,.run .after');const start=firstBad&&!document.querySelector('.run[data-device="'+$$('[data-show]')[0].dataset.show+'"] :is(li.bad,.after)')?firstBad.closest('.run').dataset.device:$$('[data-show]')[0].dataset.show;
press('[data-show]',$$('[data-show]').find(b=>b.dataset.show===start));device(start);
const show=i=>{at=i;const im=pics[i].querySelector('img');box.querySelector('img').src=im.src;box.querySelector('img').alt=im.alt;document.getElementById('cap').textContent=im.alt;document.getElementById('prev').disabled=i===0;document.getElementById('next').disabled=i===pics.length-1;box.scrollTop=0};
$$('.pic').forEach(p=>p.onclick=()=>{pics=[...p.closest('.run').querySelectorAll('.pic')];show(pics.indexOf(p));box.showModal()});
document.getElementById('prev').onclick=()=>show(at-1);document.getElementById('next').onclick=()=>show(at+1);document.getElementById('shut').onclick=()=>box.close();
box.onclick=e=>{if(e.target===box)box.close()};box.onkeydown=e=>{if(e.key==='ArrowLeft'&&at>0)show(at-1);if(e.key==='ArrowRight'&&at<pics.length-1)show(at+1)};
}
</script></body></html>`;
writeFileSync('test-report.html', html);
console.log('Saved test-report.html. Open it in a browser.');
