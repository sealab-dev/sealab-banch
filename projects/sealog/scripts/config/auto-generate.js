#!/usr/bin/env node
'use strict';

/**
 * swagger-config에서 그룹 목록을 가져와 그룹별 k6 테스트 파일 자동 생성
 *
 * 사용법: node scripts/auto-generate.js <BASE_URL> <출력 디렉토리>
 *   예: node scripts/auto-generate.js http://localhost:8081 ./scripts/auto
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

// ─── CLI ──────────────────────────────────────────────────────────────────────

const [, , baseUrl, outputDir] = process.argv;

if (!baseUrl || !outputDir) {
  console.error('Usage: node auto-generate.js <BASE_URL> <output-dir>');
  console.error(
    '  예: node auto-generate.js http://localhost:8081 ./scripts/auto',
  );
  process.exit(1);
}

// ─── HTTP 유틸 ────────────────────────────────────────────────────────────────

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https://') ? https : http;
    client
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} ← ${url}`));
          return;
        }
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error(`JSON 파싱 실패 (${url}): ${e.message}`));
          }
        });
      })
      .on('error', reject);
  });
}

// ─── 컨텍스트 (그룹별 swagger마다 초기화) ─────────────────────────────────────
// Node.js는 단일 스레드 + 순차 처리이므로 모듈 레벨 변수로 관리

let _schemas = {};
let _globalSecurity = [];

// ─── 유틸 ─────────────────────────────────────────────────────────────────────

/** "Admin - Stack" → "admin-stack" */
function tagToFolder(name) {
  return name
    .toLowerCase()
    .replace(/\s*[-–—]\s*/g, '-')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

/** $ref 재귀 resolve */
function resolveRef(schema) {
  if (!schema) return null;
  if (schema.$ref) {
    const refName = schema.$ref.split('/').pop();
    return resolveRef(_schemas[refName]);
  }
  return schema;
}

// ─── 요청 바디 빌더 ────────────────────────────────────────────────────────────

/**
 * 하나의 프로퍼티를 JS 리터럴 라인으로 변환 (중첩 객체 재귀 처리)
 */
function buildPropLine(key, propSchema, indent) {
  const resolved = resolveRef(propSchema);
  if (!resolved) return `${indent}${key}: 'TODO_${key}'`;

  if (resolved.example !== undefined) {
    return `${indent}${key}: ${JSON.stringify(resolved.example)}`;
  }

  if (resolved.type === 'object' || resolved.properties) {
    const innerIndent = indent + '  ';
    const lines = Object.entries(resolved.properties || {}).map(([k, v]) =>
      buildPropLine(k, v, innerIndent),
    );
    return `${indent}${key}: {\n${lines.join(',\n')},\n${indent}}`;
  }

  switch (resolved.type) {
    case 'string':
      return `${indent}${key}: 'TODO_${key}'`;
    case 'integer':
    case 'number':
      return `${indent}${key}: 0`;
    case 'boolean':
      return `${indent}${key}: false`;
    case 'array':
      return `${indent}${key}: []`;
    default:
      return `${indent}${key}: 'TODO_${key}'`;
  }
}

/**
 * requestBody → JS 객체 리터럴 문자열
 * application/json 이 아니면 null 반환 (multipart 등)
 */
function buildBodyLiteral(requestBody) {
  if (!requestBody) return null;

  const jsonContent = (requestBody.content || {})['application/json'];
  if (!jsonContent) return null;

  const schema = resolveRef(jsonContent.schema);
  if (!schema) return null;

  if (schema.type === 'object' || schema.properties) {
    const props = Object.entries(schema.properties || {}).map(
      ([key, propSchema]) => buildPropLine(key, propSchema, '  '),
    );
    return `{\n${props.join(',\n')},\n}`;
  }

  return null;
}

// ─── 파라미터 빌더 ─────────────────────────────────────────────────────────────

/** operation.security 기반 인증 필요 여부 */
function requiresAuth(operation) {
  if (operation.security !== undefined) {
    if (operation.security.length === 0) return false;
    return operation.security.some((s) => 'bearerAuth' in s);
  }
  if (_globalSecurity.length === 0) return false;
  return _globalSecurity.some((s) => 'bearerAuth' in s);
}

/** pageable 파라미터 감지 */
function isPageableParam(param) {
  if (param.name === 'pageable') return true;
  const ref = param.schema?.$ref ?? '';
  return ref.toLowerCase().includes('pageable');
}

/** path parameter 치환 → URL 문자열 */
function buildUrl(urlPath, parameters) {
  let url = urlPath;
  for (const param of parameters.filter((p) => p.in === 'path')) {
    const example = param.example ?? param.schema?.example;
    const value =
      example !== undefined ? String(example) : `TODO_${param.name}`;
    url = url.replace(`{${param.name}}`, value);
  }
  return url;
}

/** query parameter → ?key=value 문자열 */
function buildQueryString(parameters) {
  const queryParams = parameters.filter((p) => p.in === 'query');
  if (queryParams.length === 0) return '';

  if (queryParams.some(isPageableParam)) return '?page=0&size=10';

  const parts = queryParams.map((param) => {
    const example =
      param.example ?? param.schema?.example ?? param.schema?.default;
    const value = example !== undefined ? String(example) : 'TODO';
    return `${param.name}=${value}`;
  });
  return '?' + parts.join('&');
}

/** 응답 성공 코드 (201 있으면 201, 없으면 200) */
function getSuccessCode(responses) {
  return responses['201'] ? 201 : 200;
}

// ─── 파일 내용 생성 ────────────────────────────────────────────────────────────

function generateTestContent(method, urlPath, operation, needsAuth) {
  const {
    operationId,
    parameters = [],
    requestBody,
    responses = {},
  } = operation;
  const methodLower = method.toLowerCase();

  const url = buildUrl(urlPath, parameters);
  const queryStr = buildQueryString(parameters);

  // 생성될 k6 파일 안에서 템플릿 리터럴로 평가됨 → ${BASE_URL} 그대로 유지
  const fullUrl = '${BASE_URL}' + url + queryStr;

  const bodyLiteral = buildBodyLiteral(requestBody);
  const successCode = getSuccessCode(responses);

  const hasBody = ['post', 'put', 'patch'].includes(methodLower);
  const headersVar = needsAuth ? 'authHeaders(accessToken)' : 'jsonHeaders';

  // ── HTTP 호출 코드 (generator 시점에 fullUrl, headersVar 보간) ──
  let httpCall;
  if (methodLower === 'get') {
    httpCall = `http.get(\`${fullUrl}\`, { headers: ${headersVar} })`;
  } else if (methodLower === 'delete') {
    httpCall = `http.del(\`${fullUrl}\`, null, { headers: ${headersVar} })`;
  } else if (hasBody && bodyLiteral) {
    httpCall = `http.${methodLower}(\`${fullUrl}\`, JSON.stringify(${bodyLiteral}), { headers: ${headersVar} })`;
  } else {
    httpCall = `http.${methodLower}(\`${fullUrl}\`, null, { headers: ${headersVar} })`;
  }

  const defaultParam = needsAuth ? '{ accessToken }' : '';

  // ── 파일 내용을 라인 배열로 구성 ──
  // - generator template literal(`...`) → generator 시점 보간 (operationId, httpCall, successCode 등)
  // - 일반 문자열('...') → 출력 파일에 그대로 삽입 (k6 런타임 ${BASE_URL}, ${TEST_NAME} 등 보존)
  const lines = [
    // ── imports ──
    "import http from 'k6/http';",
    "import { check, sleep } from 'k6';",
    "import { Trend, Rate, Counter } from 'k6/metrics';",
    "import { profiles, BASE_URL, TEST_USER, jsonHeaders, authHeaders } from '../../../config/options.js';",
    "import { handleSummary } from '../../../config/summary.js';",
    '',
    // ── 커스텀 메트릭 (summary.js에서 동일 이름으로 참조) ──
    "const reqDuration = new Trend('req_duration', true);",
    "const reqFailRate = new Rate('req_fail_rate');",
    "const reqCount = new Counter('req_count');",
    '',
    // ── 환경변수 (operationId를 TEST_NAME 기본값으로 사용) ──
    `const TEST_NAME = __ENV.TEST_NAME || '${operationId}';`,
    "const TEST_LABEL = __ENV.TEST_LABEL || 'none';",
    "const TEST_MODE = __ENV.TEST_MODE || 'default';",
    '',
    'export const options = profiles[TEST_MODE];',
    '',
  ];

  // ── setup() ──
  // 인증 여부와 관계없이 항상 실행 정보 출력
  // 단일 인용 문자열 안의 `...`과 ${...}는 k6 런타임에서 평가됨
  if (needsAuth) {
    lines.push(
      'export function setup() {',
      "  console.log('\\n========================================');",
      '  console.log(`  테스트: ${TEST_NAME}`);',
      '  console.log(`  라벨:   ${TEST_LABEL}`);',
      '  console.log(`  모드:   ${TEST_MODE}`);',
      '  console.log(`  대상:   ${BASE_URL}`);',
      "  console.log('========================================\\n');",
      '',
      '  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({',
      '    email: TEST_USER.email,',
      '    password: TEST_USER.password,',
      '  }), { headers: jsonHeaders });',
      '',
      '  const accessToken = res.cookies.access_token?.[0]?.value;',
      '  if (!accessToken) {',
      "    throw new Error('로그인 실패: access_token 쿠키를 찾을 수 없습니다');",
      '  }',
      '',
      '  return { accessToken };',
      '}',
      '',
    );
  } else {
    lines.push(
      'export function setup() {',
      "  console.log('\\n========================================');",
      '  console.log(` 테스트: ${TEST_NAME} [${TEST_LABEL}]`);',
      '  console.log(` 모드:   ${TEST_MODE}`);',
      '  console.log(` 대상:   ${BASE_URL}`);',
      "  console.log('========================================\\n');",
      '}',
      '',
    );
  }

  // ── default function ──
  lines.push(
    `export default function (${defaultParam}) {`,
    `  const res = ${httpCall};`,
    '',
    '  reqDuration.add(res.timings.duration);',
    '  reqCount.add(1);',
    '',
    '  const success = check(res, {',
    `    'status is ${successCode}': (r) => r.status === ${successCode},`,
    '  });',
    '',
    '  reqFailRate.add(!success);',
    '',
    '  sleep(1);',
    '}',
    '',
    // ── handleSummary는 summary.js에서 import해서 그대로 re-export ──
    'export { handleSummary };',
    '',
  );

  return lines.join('\n');
}

// ─── 메인 ─────────────────────────────────────────────────────────────────────

const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);

async function main() {
  // 1. swagger-config에서 그룹 목록 가져오기
  const configUrl = `${baseUrl}/v3/api-docs/swagger-config`;
  console.log(`\nswagger-config 조회 중: ${configUrl}`);

  let swaggerConfig;
  try {
    swaggerConfig = await fetchJson(configUrl);
  } catch (e) {
    console.error(`오류: ${e.message}`);
    process.exit(1);
  }

  const groups = swaggerConfig.urls ?? [];
  if (groups.length === 0) {
    console.error('오류: swagger-config에서 그룹(urls)을 찾을 수 없습니다');
    process.exit(1);
  }

  console.log(
    `그룹 ${groups.length}개: ${groups.map((g) => g.name).join(', ')}\n`,
  );

  let totalGenerated = 0;
  let totalSkipped = 0;

  // 2. 그룹별 swagger 가져와서 테스트 파일 생성
  for (const { name: groupName } of groups) {
    const swaggerUrl = `${baseUrl}/v3/api-docs/${groupName}`;
    console.log(`\n[${groupName}] ${swaggerUrl}`);

    let swagger;
    try {
      swagger = await fetchJson(swaggerUrl);
    } catch (e) {
      console.error(`  오류: ${e.message} — 건너뜀`);
      continue;
    }

    // 그룹별 컨텍스트 초기화
    _globalSecurity = swagger.security || [];
    _schemas = (swagger.components || {}).schemas || {};

    const groupFolder = tagToFolder(groupName);
    const paths = swagger.paths || {};
    console.log(`  경로 ${Object.keys(paths).length}개 스캔`);

    for (const [urlPath, methods] of Object.entries(paths)) {
      for (const [method, operation] of Object.entries(methods)) {
        if (!httpMethods.has(method)) continue;
        if (!operation || typeof operation !== 'object') continue;

        const { operationId, tags = [] } = operation;
        if (!operationId) {
          console.warn(
            `  SKIP  ${method.toUpperCase()} ${urlPath} — operationId 없음`,
          );
          totalSkipped++;
          continue;
        }

        const tag = tags[0] || 'default';
        const tagFolder = tagToFolder(tag);
        const needsAuth = requiresAuth(operation);
        const content = generateTestContent(
          method,
          urlPath,
          operation,
          needsAuth,
        );

        // scripts/auto/{group}/{tag}/{operationId}.test.js
        const dir = path.join(outputDir, groupFolder, tagFolder);
        fs.mkdirSync(dir, { recursive: true });

        const filePath = path.join(dir, `${operationId}.test.js`);
        fs.writeFileSync(filePath, content, 'utf-8');

        const label = needsAuth ? '[AUTH]' : '[PUB] ';
        console.log(`  ${label} ${filePath}`);
        totalGenerated++;
      }
    }
  }

  console.log(
    `\n✓ 총 ${totalGenerated}개 생성${totalSkipped > 0 ? `, ${totalSkipped}개 건너뜀` : ''}\n`,
  );
}

main().catch((err) => {
  console.error(`오류: ${err.message}`);
  process.exit(1);
});
