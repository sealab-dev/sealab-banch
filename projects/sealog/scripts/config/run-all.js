'use strict';

// 자동 생성된 k6 테스트 전체 순차 실행 (Windows/Mac 공통)
// 사용법: node run-all.js <auto-dir> <compose-file> [mode] [label]

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const [, , autoDir, composeFile, mode = 'default', label = 'none'] = process.argv;

if (!autoDir || !composeFile) {
  console.error('사용법: node run-all.js <auto-dir> <compose-file> [mode] [label]');
  process.exit(1);
}

const { BASE_URL, TEST_EMAIL, TEST_PASSWORD } = process.env;

// 재귀적으로 *.test.js 파일 수집
function findTestFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...findTestFiles(fullPath));
    else if (entry.name.endsWith('.test.js')) results.push(fullPath);
  }
  return results.sort();
}

const files = findTestFiles(autoDir);
if (files.length === 0) {
  console.log('테스트 파일을 찾을 수 없습니다:', autoDir);
  process.exit(0);
}

console.log(`\n총 ${files.length}개 테스트 순차 실행 (모드: ${mode}, 라벨: ${label})\n`);

for (const filePath of files) {
  // Windows 경로 구분자(\\)를 슬래시로 통일
  const rel = path.relative(autoDir, filePath).replace(/\\/g, '/');
  const name = path.basename(rel, '.test.js');

  console.log(`\n▶ ${rel}`);

  spawnSync(
    'docker',
    [
      'compose', '-f', composeFile, 'run', '--rm',
      '-e', `BASE_URL=${BASE_URL}`,
      '-e', `TEST_EMAIL=${TEST_EMAIL}`,
      '-e', `TEST_PASSWORD=${TEST_PASSWORD}`,
      '-e', `TEST_NAME=${name}`,
      '-e', `TEST_MODE=${mode}`,
      '-e', `TEST_LABEL=${label}`,
      'sealog-k6', 'run',
      '--out', 'influxdb=http://sealog-influxdb:8086/k6_sealog',
      `/scripts/auto/${rel}`,
    ],
    { stdio: 'inherit' },
  );
}
