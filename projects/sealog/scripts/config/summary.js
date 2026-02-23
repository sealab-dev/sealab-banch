import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';
import { BASE_URL } from './options.js';

// ─── 테스트 메타 정보 ─────────────────────────────────────────────────────────

const TEST_NAME = __ENV.TEST_NAME || 'none';
const TEST_LABEL = __ENV.TEST_LABEL || 'none';
const TEST_MODE = __ENV.TEST_MODE || 'default';

const now = new Date();
const TIMESTAMP = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, '0'),
  String(now.getDate()).padStart(2, '0'),
  '-',
  String(now.getHours()).padStart(2, '0'),
  String(now.getMinutes()).padStart(2, '0'),
  String(now.getSeconds()).padStart(2, '0'),
].join('');

// ─── 결과 출력 ────────────────────────────────────────────────────────────────
// 이 파일을 수정해서 출력 형식, 저장 경로, 요약 내용을 바꿀 수 있습니다.
// 자동 생성된 테스트는 모두 아래 메트릭 이름을 사용합니다:
//   req_duration  (Trend)  - 응답시간
//   req_fail_rate (Rate)   - 실패율
//   req_count     (Counter) - 총 요청 수

export function handleSummary(data) {
  const fileName = `${TEST_NAME}-${TEST_LABEL}-${TIMESTAMP}`;

  const dur = data.metrics.req_duration?.values;
  const summary = {
    test: {
      name: TEST_NAME,
      label: TEST_LABEL,
      mode: TEST_MODE,
      timestamp: new Date().toISOString(),
    },
    target: BASE_URL,
    results: {
      totalRequests: data.metrics.req_count?.values?.count || 0,
      throughput:
        parseFloat(data.metrics.http_reqs?.values?.rate?.toFixed(2)) || 0,
      responseTime: {
        avg: parseFloat(dur?.avg?.toFixed(2)) || 0,
        min: parseFloat(dur?.min?.toFixed(2)) || 0,
        max: parseFloat(dur?.max?.toFixed(2)) || 0,
        median: parseFloat(dur?.med?.toFixed(2)) || 0,
        p90: parseFloat(dur?.['p(90)']?.toFixed(2)) || 0,
        p95: parseFloat(dur?.['p(95)']?.toFixed(2)) || 0,
      },
      failRate: parseFloat(
        ((data.metrics.req_fail_rate?.values?.rate || 0) * 100).toFixed(2),
      ),
    },
  };

  console.log('\n========== 결과 요약 ==========');
  console.log(`테스트: ${TEST_NAME} [${TEST_LABEL}]`);
  console.log(`총 요청 수:      ${summary.results.totalRequests}`);
  console.log(`처리량 (req/s):  ${summary.results.throughput}`);
  console.log(`응답시간 avg:    ${summary.results.responseTime.avg}ms`);
  console.log(`응답시간 median: ${summary.results.responseTime.median}ms`);
  console.log(`응답시간 p90:    ${summary.results.responseTime.p90}ms`);
  console.log(`응답시간 p95:    ${summary.results.responseTime.p95}ms`);
  console.log(`실패율:          ${summary.results.failRate}%`);
  console.log('================================\n');
  console.log('📁 결과 파일:');
  console.log(`   summary/${fileName}.json`);
  console.log(`   metrics/${fileName}.json\n`);

  return {
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
    [`/results/summary/${fileName}.json`]: JSON.stringify(summary, null, 2),
    [`/results/metrics/${fileName}.json`]: JSON.stringify(data, null, 2),
  };
}
