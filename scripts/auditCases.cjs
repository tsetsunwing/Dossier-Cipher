/* eslint-disable @typescript-eslint/no-require-imports */
for (const ext of ['.jpg', '.jpeg', '.png', '.webp', '.svg']) {
  require.extensions[ext] = (m) => {
    m.exports = '/stub' + ext;
  };
}
require('tsx');

const { generateVerifiedCaseV3 } = require('../src/engine/caseGenerator');
const { buildTutorialCase } = require('../src/engine/tutorialCase');
const { solveCase } = require('../src/engine/solver');
const { lintCaseNarrative } = require('../src/engine/narrativeLinter');

const TOTAL_GENERATED = 330;
const diffs = ['easy', 'normal', 'hard'];
const themes = ['hk', 'short_drama'];
const ACCESS_CARD_TRICKS = new Set(['proxy_checkin', 'forged_access', 'stolen_card']);

const trickCounts = {};
let accessCardProceduralCount = 0;
const solverErrors = [];
const solverWarnings = {};
const errorByRule = {};
const warnByRule = {};
const samplesByRule = {};

const recordIssues = (issues) => {
  for (const issue of issues) {
    const bucket = issue.severity === 'error' ? errorByRule : warnByRule;
    bucket[issue.ruleId] = (bucket[issue.ruleId] || 0) + 1;
    if (!samplesByRule[issue.ruleId]) samplesByRule[issue.ruleId] = [];
    if (samplesByRule[issue.ruleId].length < 3) {
      samplesByRule[issue.ruleId].push(
        `[${issue.caseSeed}/${issue.trickSubtype}] ${issue.message}`
      );
    }
  }
};

const runOne = (caseData, label) => {
  trickCounts[caseData.trickSubtype] = (trickCounts[caseData.trickSubtype] || 0) + 1;
  if (!caseData.isTutorial && ACCESS_CARD_TRICKS.has(caseData.trickSubtype)) {
    accessCardProceduralCount += 1;
  }
  const sReport = solveCase(caseData);
  if (!sReport.pass) {
    solverErrors.push(`${label}: ${sReport.errors.join(' | ')}`);
  }
  for (const w of sReport.warnings || []) {
    solverWarnings[w] = (solverWarnings[w] || 0) + 1;
  }
  const nReport = lintCaseNarrative(caseData);
  recordIssues(nReport.issues);
};

runOne(buildTutorialCase(), 'tutorial');
for (let i = 0; i < TOTAL_GENERATED; i++) {
  const diff = diffs[i % diffs.length];
  const theme = themes[i % themes.length];
  const seed = `audit-${i}-${diff}-${theme}`;
  runOne(generateVerifiedCaseV3(seed, diff, theme), seed);
}

const totalErrors = Object.values(errorByRule).reduce((a, b) => a + b, 0);
const totalWarns = Object.values(warnByRule).reduce((a, b) => a + b, 0);
const accessCardPct = Number(((accessCardProceduralCount / TOTAL_GENERATED) * 100).toFixed(1));

console.log(
  JSON.stringify(
    {
      totalCases: TOTAL_GENERATED + 1,
      uniqueTrickCount: Object.keys(trickCounts).length,
      accessCardProceduralCount,
      accessCardPct,
      trickCounts,
      solverFailCount: solverErrors.length,
      solverErrorsSample: solverErrors.slice(0, 10),
      solverWarnings,
      narrativeErrorCount: totalErrors,
      narrativeWarnCount: totalWarns,
      errorByRule,
      warnByRule,
      samplesByRule,
    },
    null,
    2
  )
);

if (solverErrors.length > 0 || totalErrors > 0) {
  process.exit(1);
}
