import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const runsRoot = path.join(root, 'runs')
const requested = process.argv[2]
const runName =
  requested ||
  (await fs.readdir(runsRoot, { withFileTypes: true }))
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
    .at(-1)
if (!runName) throw new Error('No run directory found')
const runDir = path.resolve(runsRoot, runName)

const [cases, response, evidence, transcript] = await Promise.all([
  fs.readFile(path.join(root, 'cases.json'), 'utf8').then(JSON.parse),
  fs.readFile(path.join(runDir, 'response.json'), 'utf8').then(JSON.parse),
  fs.readFile(path.join(runDir, 'evidence.json'), 'utf8').then(JSON.parse),
  fs
    .readFile(path.join(runDir, 'events.jsonl'), 'utf8')
    .then(text => text.trim().split(/\r?\n/).map(JSON.parse)),
])

const predicted = new Map(response.map(row => [row.id, row]))
const mismatches = cases
  .filter(item => predicted.get(item.id)?.decision !== item.decision)
  .map(item => ({
    id: item.id,
    predicted: predicted.get(item.id)?.decision,
    reference: item.decision,
    source: item.source,
    evidence: predicted.get(item.id)?.evidence,
  }))
const distribution = {}
for (const row of response) distribution[row.decision] = (distribution[row.decision] || 0) + 1
const usage = transcript
  .filter(event => event.type === 'message.usage')
  .map(event => event.usage)
const completedTools = new Map()
for (const event of transcript) {
  if (event.type === 'part.snapshot' && event.part?.type === 'tool') {
    completedTools.set(`${event.messageId}:${event.part.id}`, {
      name: event.part.name,
      status: event.part.status,
    })
  }
}
const finalEvent = transcript.at(-1)
const cjk = /[\u3400-\u9fff]/
if (cjk.test(JSON.stringify(response))) throw new Error('English response contains CJK text')

const summary = {
  purpose:
    'English derivative of the unmodified local Spark-X2.6 run for public review. No model output or deterministic check result was rewritten.',
  run: {
    startedAt: evidence.startedAt,
    finishedAt: evidence.finishedAt,
    elapsedMs: evidence.elapsedMs,
    eventCount: evidence.run.eventCount,
    finalEventType: finalEvent?.type,
    finalEventHasError: Boolean(finalEvent?.error),
    responseExists: evidence.run.responseExists,
  },
  model: {
    id: evidence.model.id,
    repository: evidence.model.repository,
    revision: evidence.model.revision,
    quantization: evidence.model.quantization,
    settings: evidence.model.settings,
    localLaunchArguments: evidence.model.localTransport.launchArgs,
  },
  tools: [...completedTools.values()],
  output: {
    totalTokens: usage.reduce((sum, item) => sum + item.outputTokens, 0),
    generationMs: usage.reduce((sum, item) => sum + item.generationMs, 0),
    responses: usage.map((item, index) => ({ response: index + 1, ...item })),
  },
  selectedChecks: {
    itemCount: cases.length,
    labelMatches: cases.length - mismatches.length,
    needsReview: mismatches.length,
    evidenceStringsLocatedVerbatim: response.length,
    predictedDistribution: distribution,
    mismatches,
  },
  transcriptPublication: {
    rawTranscriptPublished: false,
    rawTranscriptNote:
      'The raw Harness transcript stays local because the model added a non-English closing sentence and Harness emitted one localized phase label. This English summary preserves the tool calls, usage, timings, checks, and final event; response.json and review.csv are unmodified.',
  },
}

await fs.writeFile(
  path.join(root, 'run-summary.json'),
  JSON.stringify(summary, null, 2) + '\n',
  'utf8',
)
console.log(
  `Built run-summary.json for ${runName}: ${summary.selectedChecks.labelMatches}/${cases.length} label matches`,
)
