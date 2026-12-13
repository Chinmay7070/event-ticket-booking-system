// Runs every test suite and writes docs/test-report.md.
//
//   node scripts/test-report.mjs
//
// Needs the same setup as the tests themselves: the Postgres container from
// docker-compose.yml, installed packages in backend/ and frontend/, a filled
// backend/.env and a seeded development database for the Playwright check.
//
// The report is committed to a public repository, so it holds only names,
// counts, timings and coverage figures. It never copies error messages or
// server logs, and file paths are written relative to the project.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workDir = mkdtempSync(path.join(tmpdir(), 'test-report-'));

const env = { ...process.env, NO_COLOR: '1' };
delete env.FORCE_COLOR;

/** Runs a Node command in one of the two packages and times it. */
function run(packageName, args, extraEnv = {}) {
  const started = Date.now();
  const result = spawnSync(process.execPath, args, {
    cwd: path.join(root, packageName),
    env: { ...env, ...extraEnv },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  return {
    ok: result.status === 0,
    seconds: (Date.now() - started) / 1000,
    stdout: result.stdout,
  };
}

/** A Markdown table of every covered file, built from the json-summary report. */
function coverageTable(summaryFile, packageDir) {
  const { total, ...files } = JSON.parse(readFileSync(summaryFile, 'utf8'));
  const row = (name, data) =>
    `| ${name} | ${data.statements.pct} | ${data.branches.pct} | ${data.functions.pct} | ${data.lines.pct} |`;
  const rows = Object.entries(files)
    .map(([file, data]) => [path.relative(packageDir, file).replaceAll('\\', '/'), data])
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, data]) => row(`\`${name}\``, data));
  return [
    '| File | % Statements | % Branches | % Functions | % Lines |',
    '| --- | ---: | ---: | ---: | ---: |',
    row('**All files**', total),
    ...rows,
  ].join('\n');
}

function runVitest(packageName) {
  console.log(`Running the ${packageName} suite with coverage...`);
  const jsonFile = path.join(workDir, `${packageName}.json`);
  const coverageDir = path.join(workDir, `${packageName}-coverage`);
  const result = run(packageName, [
    'node_modules/vitest/vitest.mjs',
    'run',
    '--reporter=json',
    `--outputFile=${jsonFile}`,
    '--coverage.enabled',
    '--coverage.reporter=json-summary',
    `--coverage.reportsDirectory=${coverageDir}`,
  ]);
  const json = JSON.parse(readFileSync(jsonFile, 'utf8'));
  const packageDir = path.join(root, packageName);

  const files = json.testResults
    .map((file) => ({
      name: path.relative(packageDir, file.name).replaceAll('\\', '/'),
      passed: file.status === 'passed',
      tests: file.assertionResults.map((test) => ({
        name: [...test.ancestorTitles, test.title].join(' > '),
        status: test.status,
      })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    ok: result.ok,
    seconds: result.seconds,
    files,
    failedFiles: files.filter((file) => !file.passed).length,
    total: json.numTotalTests,
    passed: json.numPassedTests,
    failed: json.numFailedTests,
    skipped: json.numPendingTests + (json.numTodoTests ?? 0),
    coverage: coverageTable(path.join(coverageDir, 'coverage-summary.json'), packageDir),
  };
}

function runPlaywright() {
  console.log('Running the Playwright check...');
  const jsonFile = path.join(workDir, 'playwright.json');
  const result = run(
    'frontend',
    ['node_modules/@playwright/test/cli.js', 'test', '--reporter=json'],
    { PLAYWRIGHT_JSON_OUTPUT_NAME: jsonFile },
  );
  const json = JSON.parse(readFileSync(jsonFile, 'utf8'));

  const tests = [];
  const collect = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      tests.push({
        name: [...titles, spec.title].join(' > '),
        status: spec.ok ? 'passed' : 'failed',
      });
    }
    for (const child of suite.suites ?? []) collect(child, [...titles, child.title]);
  };
  for (const fileSuite of json.suites) collect(fileSuite, [fileSuite.title]);

  const { expected, unexpected, flaky, skipped } = json.stats;
  return {
    ok: result.ok,
    seconds: result.seconds,
    files: json.suites.length,
    tests,
    passed: expected,
    failed: unexpected,
    flaky,
    skipped,
  };
}

const marks = { passed: '✓', failed: '✗' };
const testLine = (test) => `${marks[test.status] ?? '-'} ${test.name.replace(/\s+/g, ' ')}`;
const duration = (seconds) => `${seconds.toFixed(1)} s`;

function testList(suite) {
  return suite.files
    .map((file) =>
      [
        `${file.name} (${file.tests.length})`,
        ...file.tests.map((test) => `  ${testLine(test)}`),
      ].join('\n'),
    )
    .join('\n\n');
}

const fenced = (text) => `\`\`\`text\n${text}\n\`\`\``;

const backend = runVitest('backend');
const frontend = runVitest('frontend');
const playwright = runPlaywright();

const commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
  cwd: root,
  encoding: 'utf8',
}).stdout.trim();
const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
const allPassed = backend.ok && frontend.ok && playwright.ok;

const summaryRow = (name, suite, fileCount) =>
  `| ${name} | ${fileCount} | ${suite.passed} | ${suite.failed} | ${suite.skipped} | ${duration(suite.seconds)} |`;

const report = `# Test report

Generated by \`node scripts/test-report.mjs\`. Do not edit by hand.

- Date: ${date} (India)
- Code under test: commit \`${commit}\`
- Node: ${process.version}
- Result: ${allPassed ? 'all suites passed' : 'at least one suite FAILED'}

## Summary

| Suite | Test files | Passed | Failed | Skipped | Duration |
| --- | ---: | ---: | ---: | ---: | ---: |
${summaryRow('Backend (Vitest, Supertest, real Postgres)', backend, `${backend.files.length - backend.failedFiles}/${backend.files.length} passed`)}
${summaryRow('Frontend (Vitest, React Testing Library, MSW)', frontend, `${frontend.files.length - frontend.failedFiles}/${frontend.files.length} passed`)}
${summaryRow('Browser check (Playwright, Chromium)', playwright, String(playwright.files))}

Durations are wall-clock times for the whole command on one developer machine,
including coverage for the two Vitest suites and server start-up for Playwright.

## Coverage

### Backend

${backend.coverage}

### Frontend

${frontend.coverage}

## Playwright result

${playwright.passed} passed, ${playwright.failed} failed, ${playwright.flaky} flaky, ${playwright.skipped} skipped.
The check drives the real app: the React frontend, the API and the development
database.

${fenced(playwright.tests.map(testLine).join('\n'))}

## Backend tests (${backend.total})

${fenced(testList(backend))}

## Frontend tests (${frontend.total})

${fenced(testList(frontend))}
`;

writeFileSync(path.join(root, 'docs', 'test-report.md'), report);
console.log(`Wrote docs/test-report.md (${allPassed ? 'all passed' : 'FAILURES'})`);
process.exitCode = allPassed ? 0 : 1;
