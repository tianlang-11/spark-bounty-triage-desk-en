import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const cases = JSON.parse(await fs.readFile(path.join(root, 'cases.json'), 'utf8'))
const response = JSON.parse(await fs.readFile(path.join(root, 'response.json'), 'utf8'))
const summary = JSON.parse(await fs.readFile(path.join(root, 'run-summary.json'), 'utf8'))
const evidence = JSON.parse(await fs.readFile(path.join(root, 'evidence.json'), 'utf8'))

const escape = value =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const resultById = new Map(response.map(row => [row.id, row]))
const mismatchIds = new Set(summary.selectedChecks.mismatches.map(row => row.id))
const tools = summary.tools
const usage = summary.output.responses
const predicted = summary.selectedChecks.predictedDistribution
const rawJson = '[\n' + response.map(row => '  ' + JSON.stringify(row)).join(',\n') + '\n]'
const elapsedSeconds = summary.run.elapsedMs / 1000
const elapsedMinutes = Math.floor(elapsedSeconds / 60)
const elapsedRemainder = (elapsedSeconds - elapsedMinutes * 60).toFixed(1)
const outputSpeed =
  summary.output.totalTokens / (summary.output.generationMs / 1000)

const inputCards = cases
  .map(
    ({ id, source }) => `
      <div class="case">
        <span class="case-id">${id}</span>
        <span>${escape(source)}</span>
      </div>`,
  )
  .join('')

const reviewRows = cases
  .map(({ id, source, decision }) => {
    const row = resultById.get(id)
    const mismatch = mismatchIds.has(id)
    const status = mismatch ? 'Flagged' : 'Matched'
    return `
      <tr class="${mismatch ? 'attention' : ''}">
        <td><span class="mini-id">${id}</span></td>
        <td class="source">${escape(source)}</td>
        <td><span class="decision d-${row.decision}">${escape(row.decision)}</span></td>
        <td>${escape(decision)}</td>
        <td class="${mismatch ? 'warn' : 'ok'}">${status}</td>
      </tr>`
  })
  .join('')

const timelineRows = [
  ['01', 'read', 'Load input.txt from the isolated workspace', 'completed'],
  ['02', 'write', 'Write response.json with all 12 objects', `completed · ${evidence.checks.responseBytes} bytes`],
  ['03', 'checker', 'Deterministic labels and verbatim quotes', `10 matched · ${evidence.checks.stdout.match(/needs review (\d+)/)?.[1] || summary.selectedChecks.needsReview} flagged`],
  ['04', 'run.finished', 'Final Harness event; no error field', `event ${summary.run.eventCount}`],
]
  .map(
    ([order, name, detail, status]) => `
      <div class="timeline-row">
        <span class="order">${order}</span>
        <code>${escape(name)}</code>
        <span class="detail">${escape(detail)}</span>
        <span class="status">${escape(status)}</span>
      </div>`,
  )
  .join('')

const usageRows = usage
  .map(
    row => `
      <tr>
        <td>${row.response}</td>
        <td>${row.inputTokens}</td>
        <td>${row.outputTokens}</td>
        <td>${row.firstTokenMs} ms</td>
        <td>${(row.generationMs / 1000).toFixed(2)} s</td>
      </tr>`,
  )
  .join('')

const mismatches = summary.selectedChecks.mismatches
  .map(
    row => `
      <div class="mismatch">
        <div class="mismatch-head"><span class="mini-id">${row.id}</span><span>${escape(row.predicted)} → ${escape(row.reference)}</span></div>
        <p>${escape(row.source)}</p>
      </div>`,
  )
  .join('')

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bounty Triage Desk · illustrated walkthrough</title>
<style>
  :root {
    --bg:#080a0f;
    --panel:rgba(28,31,39,.84);
    --soft:rgba(255,255,255,.055);
    --line:rgba(255,255,255,.105);
    --text:#f5f5f7;
    --muted:#9da5b4;
    --blue:#79b8ff;
    --green:#72e6a6;
    --amber:#ffd57a;
    --red:#ff929a;
  }
  * { box-sizing:border-box; }
  html,body { margin:0; background:var(--bg); color:var(--text); }
  body { font-family:"SF Pro Display","Segoe UI Variable","Helvetica Neue",Arial,sans-serif; -webkit-font-smoothing:antialiased; }
  .slide {
    display:none;
    width:1440px;
    height:900px;
    overflow:hidden;
    position:relative;
    padding:40px 54px 34px;
    background:
      radial-gradient(circle at 88% 12%,rgba(59,130,246,.19),transparent 31%),
      radial-gradient(circle at 6% 92%,rgba(16,185,129,.10),transparent 28%),
      linear-gradient(145deg,#090b10 0%,#0d1017 58%,#080a0f 100%);
  }
  .topline { display:flex; justify-content:space-between; color:var(--muted); font-size:14px; letter-spacing:.045em; }
  .topline strong { color:#dfe7f5; font-weight:650; }
  .headline { margin-top:18px; display:flex; justify-content:space-between; align-items:end; gap:24px; }
  h1 { margin:0; font-size:40px; line-height:1.08; letter-spacing:-.035em; }
  .sub { margin:8px 0 0; color:#b8c0ce; font-size:16px; }
  .step { white-space:nowrap; color:#b9c7dc; font-size:14px; padding:8px 13px; border-radius:999px; background:rgba(255,255,255,.07); border:1px solid var(--line); }
  .metrics { display:grid; grid-template-columns:repeat(4,1fr); gap:13px; margin-top:20px; }
  .metric { padding:14px 18px; border-radius:17px; background:var(--soft); border:1px solid var(--line); }
  .metric .label { color:var(--muted); font-size:12px; margin-bottom:5px; }
  .metric .value { font-size:27px; font-weight:750; letter-spacing:-.025em; }
  .metric .unit { font-size:12px; color:#c5ccd8; margin-left:5px; letter-spacing:0; font-weight:500; }
  .rule-strip { margin-top:14px; display:flex; gap:9px; align-items:center; color:#cbd2de; font-size:13px; }
  .chip { padding:6px 10px; border-radius:9px; background:rgba(121,184,255,.12); border:1px solid rgba(121,184,255,.25); color:#b9dbff; }
  .arrow { color:#697386; }
  .panel { background:var(--panel); border:1px solid rgba(255,255,255,.095); border-radius:21px; box-shadow:0 24px 60px rgba(0,0,0,.27); }
  .case-grid { height:518px; margin-top:13px; padding:14px; display:grid; grid-template-columns:1fr 1fr; gap:8px 12px; }
  .case { display:grid; grid-template-columns:32px 1fr; gap:9px; align-items:start; padding:9px 12px; border-radius:13px; background:rgba(255,255,255,.045); color:#d8dde6; font-size:12.2px; line-height:1.35; }
  .case-id,.mini-id { display:inline-grid; place-items:center; width:27px; height:27px; border-radius:8px; background:rgba(121,184,255,.13); color:#a9d3ff; font-weight:750; font:700 12px ui-monospace,Consolas,monospace; }
  .two-col { display:grid; grid-template-columns:1.08fr .92fr; gap:15px; margin-top:18px; }
  .raw { height:584px; padding:16px 19px; overflow:hidden; font:11.4px/1.52 ui-monospace,"SFMono-Regular",Consolas,monospace; color:#cfdcf0; white-space:pre-wrap; overflow-wrap:anywhere; }
  .side-stack { display:grid; gap:12px; align-content:start; }
  .info { padding:15px 17px; }
  .info h3 { margin:0 0 7px; font-size:15px; }
  .info p { margin:0; color:#b6becc; font-size:13px; line-height:1.55; }
  .hash { font:11px/1.5 ui-monospace,Consolas,monospace; color:#9eb3cf; overflow-wrap:anywhere; }
  .decision { display:inline-block; padding:4px 8px; border-radius:8px; font-weight:700; font-size:12px; }
  .d-Exclude { background:rgba(255,146,154,.13); color:#ffc0c5; }
  .d-Review { background:rgba(255,213,122,.13); color:#ffe1a5; }
  .d-Contest { background:rgba(186,156,255,.15); color:#d6c3ff; }
  .d-Candidate { background:rgba(114,230,166,.13); color:#a9f3ca; }
  .timeline { margin-top:17px; padding:8px 18px; }
  .timeline-row { display:grid; grid-template-columns:38px 125px 1fr 180px; gap:10px; align-items:center; min-height:43px; border-bottom:1px solid rgba(255,255,255,.065); font-size:13px; }
  .timeline-row:last-child { border-bottom:0; }
  .order { color:#718099; font:11px ui-monospace,Consolas,monospace; }
  code { color:#9fd0ff; font:12px ui-monospace,"SFMono-Regular",Consolas,monospace; }
  .detail { color:#c9ced8; }
  .status { color:#8f9bb0; text-align:right; font-size:12px; }
  .usage { margin-top:12px; padding:6px 16px 8px; height:162px; overflow:hidden; }
  table { width:100%; border-collapse:collapse; table-layout:fixed; }
  th { text-align:left; color:#8d98ab; font-size:11px; font-weight:700; letter-spacing:.04em; padding:6px 7px; border-bottom:1px solid rgba(255,255,255,.11); }
  td { vertical-align:top; color:#d5d9e2; font-size:11.4px; line-height:1.28; padding:5.5px 6px; border-bottom:1px solid rgba(255,255,255,.06); }
  tr:last-child td { border-bottom:0; }
  tr.attention td { background:rgba(255,213,122,.06); }
  .source { color:#b8c0cd; }
  .ok { color:var(--green); font-weight:700; }
  .warn { color:var(--amber); font-weight:750; }
  .results-wrap { margin-top:17px; height:558px; padding:10px 15px; overflow:hidden; }
  .bottom-note { position:absolute; left:54px; right:54px; bottom:22px; display:flex; justify-content:space-between; color:#748094; font-size:11px; }
  .progress { display:flex; gap:7px; align-items:center; }
  .dot { width:9px; height:9px; border-radius:50%; background:#273041; }
  .dot.on { background:#86bfff; box-shadow:0 0 16px rgba(134,191,255,.65); }
  .review-layout { display:grid; grid-template-columns:1.1fr .9fr; gap:16px; margin-top:20px; }
  .mismatches { display:grid; gap:12px; }
  .mismatch { padding:15px 17px; }
  .mismatch-head { display:flex; align-items:center; gap:10px; color:#ffdda0; font-weight:750; font-size:16px; }
  .mismatch p { margin:9px 0 0; color:#bec5d1; font-size:13px; line-height:1.5; }
  .review-side { display:grid; gap:12px; align-content:start; }
  .callout { padding:17px 18px; }
  .callout h3 { margin:0 0 8px; font-size:16px; }
  .callout p { margin:0; color:#b7bfcc; font-size:13px; line-height:1.55; }
  .big-number { font-size:31px; font-weight:800; letter-spacing:-.03em; margin:2px 0 7px; }
  .big-number span { color:var(--amber); }
  .bullet { position:relative; padding-left:15px; margin-top:7px; }
  .bullet:before { content:""; position:absolute; left:0; top:8px; width:5px; height:5px; border-radius:50%; background:#79b8ff; }
</style>
</head>
<body>
<section class="slide" id="slide1">
  <div class="topline"><span><strong>HER Hack-Astron #10</strong> · Open track</span><span>SPARKACEHARNESS / LOCAL SPARK-X2.6-1.7B</span></div>
  <div class="headline"><div><h1>Bounty Triage Desk</h1><p class="sub">Twelve synthetic listings classified on-device; a deterministic check stops two wrong labels.</p></div><span class="step">01 / 05 · Fixed input</span></div>
  <div class="metrics">
    <div class="metric"><div class="label">Synthetic listings</div><div class="value">12</div></div>
    <div class="metric"><div class="label">Categories</div><div class="value">4</div></div>
    <div class="metric"><div class="label">Private records used</div><div class="value">0</div></div>
    <div class="metric"><div class="label">Labels that matched</div><div class="value" style="color:var(--amber)">10<span class="unit">/ 12</span></div></div>
  </div>
  <div class="rule-strip"><span class="chip">Exclude</span><span class="arrow">→</span><span class="chip">Review</span><span class="arrow">→</span><span class="chip">Contest</span><span class="arrow">→</span><span class="chip">Candidate</span><span>Priority fixed before the run. Evidence must be an exact source substring.</span></div>
  <div class="panel case-grid">${inputCards}</div>
  <div class="bottom-note"><span>Input: cases.json · 12 synthetic English listings · no accounts, contacts, or credentials</span><span class="progress"><i class="dot on"></i><i class="dot"></i><i class="dot"></i><i class="dot"></i><i class="dot"></i></span></div>
</section>

<section class="slide" id="slide2">
  <div class="topline"><span><strong>HER Hack-Astron #10</strong> · Open track</span><span>LOCAL OUTPUT / UNMODIFIED</span></div>
  <div class="headline"><div><h1>Model-authored response.json</h1><p class="sub">All 12 evidence strings are exact source substrings; two category labels fail the pre-fixed reference.</p></div><span class="step">02 / 05 · Local inference</span></div>
  <div class="two-col">
    <pre class="panel raw">${escape(rawJson)}</pre>
    <div class="side-stack">
      <div class="panel info"><h3>Model and artifact</h3><p>XHToken/Spark-X2.6-1.7B-GGUF · Q4_K_M<br>response.json · ${evidence.checks.responseBytes} bytes · 12 objects</p></div>
      <div class="panel info"><h3>Predicted distribution</h3><p>${escape(Object.entries(predicted).map(([key,value]) => `${key}: ${value}`).join(' · '))}</p></div>
      <div class="panel info"><h3>File SHA-256</h3><span class="hash">${escape(evidence.checks.responseSha256)}</span></div>
      <div class="panel info"><h3>What changed</h3><p>The file written by the model through the Harness write tool is published without label edits or post-processing.</p></div>
    </div>
  </div>
  <div class="bottom-note"><span>Local runtime: CPU · context 20,480 · output limit 2,048 · reasoning off</span><span class="progress"><i class="dot"></i><i class="dot on"></i><i class="dot"></i><i class="dot"></i><i class="dot"></i></span></div>
</section>

<section class="slide" id="slide3">
  <div class="topline"><span><strong>HER Hack-Astron #10</strong> · Open track</span><span>HARNESS / LOCAL TOOL EXECUTION</span></div>
  <div class="headline"><div><h1>Harness execution evidence</h1><p class="sub">The local model chose the tools; SparkACEHarness mediated file access and emitted the run events.</p></div><span class="step">03 / 05 · Execution</span></div>
  <div class="metrics">
    <div class="metric"><div class="label">Wall time</div><div class="value">${elapsedMinutes}m ${elapsedRemainder}s</div></div>
    <div class="metric"><div class="label">Harness events</div><div class="value">${summary.run.eventCount}</div></div>
    <div class="metric"><div class="label">Visible output tokens</div><div class="value">${summary.output.totalTokens.toLocaleString('en-US')}</div></div>
    <div class="metric"><div class="label">Measured decode speed</div><div class="value">${outputSpeed.toFixed(2)}<span class="unit">token/s</span></div></div>
  </div>
  <div class="panel timeline">${timelineRows}</div>
  <div class="panel usage">
    <table>
      <thead><tr><th style="width:12%">Response</th><th>Input tokens</th><th>Output tokens</th><th>First token</th><th>Generation time</th></tr></thead>
      <tbody>${usageRows}</tbody>
    </table>
  </div>
  <div class="bottom-note"><span>Completed tools: ${escape(tools.map(tool => tool.name).join(' → '))} · final event has no error field</span><span class="progress"><i class="dot"></i><i class="dot"></i><i class="dot on"></i><i class="dot"></i><i class="dot"></i></span></div>
</section>

<section class="slide" id="slide4">
  <div class="topline"><span><strong>HER Hack-Astron #10</strong> · Open track</span><span>DETERMINISTIC CHECK / REVIEW.CSV</span></div>
  <div class="headline"><div><h1>The checker rejects two labels</h1><p class="sub">No model is called in this step. The checker compares ids, categories, evidence substrings, and labels fixed in advance.</p></div><span class="step">04 / 05 · Automated check</span></div>
  <div class="metrics">
    <div class="metric"><div class="label">Items present</div><div class="value">12<span class="unit">/ 12</span></div></div>
    <div class="metric"><div class="label">Quotes located verbatim</div><div class="value">12<span class="unit">/ 12</span></div></div>
    <div class="metric"><div class="label">Labels matched</div><div class="value">10<span class="unit">/ 12</span></div></div>
    <div class="metric"><div class="label">Flagged for review</div><div class="value" style="color:var(--amber)">2</div></div>
  </div>
  <div class="panel results-wrap">
    <table>
      <colgroup><col style="width:5%"><col style="width:58%"><col style="width:12%"><col style="width:12%"><col style="width:13%"></colgroup>
      <thead><tr><th>ID</th><th>Source listing</th><th>Model</th><th>Reference</th><th>Checker</th></tr></thead>
      <tbody>${reviewRows}</tbody>
    </table>
  </div>
  <div class="bottom-note"><span>Output: review.csv · 12 rows · all quote cells located; two category cells need review</span><span class="progress"><i class="dot"></i><i class="dot"></i><i class="dot"></i><i class="dot on"></i><i class="dot"></i></span></div>
</section>

<section class="slide" id="slide5">
  <div class="topline"><span><strong>HER Hack-Astron #10</strong> · Open track</span><span>FAILURE / SCOPE / DISCLOSURE</span></div>
  <div class="headline"><div><h1>What the checker caught</h1><p class="sub">The failed cases are part of the result: they show where a person must inspect before acting.</p></div><span class="step">05 / 05 · Failure and scope</span></div>
  <div class="review-layout">
    <div class="side-stack">
      <div class="panel callout"><div class="big-number">10 matched · <span>2 rejected</span></div><p>Every quote can be found in its source, but correct quotation does not make the chosen label correct.</p></div>
      <div class="mismatches">${mismatches}</div>
    </div>
    <div class="review-side">
      <div class="panel callout"><h3>Runtime limitations</h3><p class="bullet">On this Windows host, full Vulkan offload failed a 1 GB allocation and a partial offload run terminated inside the Vulkan backend. The published run used the CPU baseline.</p><p class="bullet">The CPU run took ${elapsedMinutes}m ${elapsedRemainder}s and produced ${summary.output.totalTokens.toLocaleString('en-US')} visible output tokens. The measured decode rate was ${outputSpeed.toFixed(2)} token/s.</p><p class="bullet">The final JSON is useful as a triage queue because the checker blocks automatic acceptance on B and L; it is not an autonomous payment decision.</p></div>
      <div class="panel callout"><h3>Language handling</h3><p>The public package and screenshots are entirely in English. The raw internal transcript contained one non-English model closing sentence, so the package publishes the unmodified English response and CSV plus a faithful English run summary.</p></div>
    </div>
  </div>
  <div class="bottom-note"><span>Human participant: tianlang-11 · AI assistance: OpenAI Codex · no payment received</span><span class="progress"><i class="dot"></i><i class="dot"></i><i class="dot"></i><i class="dot"></i><i class="dot on"></i></span></div>
</section>
<script>
  const selected = Number(new URLSearchParams(location.search).get('slide') || 1);
  document.querySelectorAll('.slide').forEach((node, index) => {
    node.style.display = index + 1 === selected ? 'block' : 'none';
  });
  document.title = 'Bounty Triage Desk · walkthrough ' + selected;
</script>
</body>
</html>
`

await fs.writeFile(path.join(root, 'walkthrough.html'), html, 'utf8')
console.log('Built walkthrough.html')
