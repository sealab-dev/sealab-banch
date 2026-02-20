import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';
import { BASE_URL, TEST_USER, jsonHeaders } from '../lib/config.js';

// 커스텀 메트릭 - refresh 엔드포인트 전용
const refreshDuration = new Trend('refresh_duration', true);
const refreshFailRate = new Rate('refresh_fail_rate');
const refreshCount = new Counter('refresh_total_count');

// 환경변수
const TEST_NAME = __ENV.TEST_NAME || 'refresh-token';
const TEST_LABEL = __ENV.TEST_LABEL || 'default';
const TEST_MODE = __ENV.TEST_MODE || 'default';

// 타임스탬프 생성 (YYYYMMDD-HHmmss)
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

const profiles = {
  // 기본: 2코어 1GB 서버 적정 부하
  default: {
    stages: [
      { duration: '10s', target: 10 }, // warm-up
      { duration: '30s', target: 10 }, // 경부하 유지
      { duration: '10s', target: 30 }, // ramp-up
      { duration: '30s', target: 30 }, // 중부하 유지
      { duration: '10s', target: 50 }, // ramp-up
      { duration: '30s', target: 50 }, // 고부하 유지
      { duration: '10s', target: 0 }, // cool-down
    ],
    thresholds: {
      refresh_duration: ['p(90)<300', 'p(95)<500'],
      refresh_fail_rate: ['rate<0.05'],
      http_req_duration: ['p(95)<500'],
      http_req_failed: ['rate<0.05'],
    },
  },
  // 부하: 지속적 중부하
  load: {
    stages: [
      { duration: '15s', target: 30 },
      { duration: '1m', target: 30 },
      { duration: '15s', target: 50 },
      { duration: '1m', target: 50 },
      { duration: '15s', target: 0 },
    ],
    thresholds: {
      refresh_duration: ['p(90)<300', 'p(95)<500'],
      refresh_fail_rate: ['rate<0.01'],
      http_req_duration: ['p(90)<300', 'p(95)<500'],
      http_req_failed: ['rate<0.01'],
    },
  },
  // 스트레스: 한계치 탐색
  stress: {
    stages: [
      { duration: '15s', target: 30 },
      { duration: '30s', target: 30 },
      { duration: '15s', target: 60 },
      { duration: '30s', target: 60 },
      { duration: '15s', target: 100 },
      { duration: '30s', target: 100 },
      { duration: '15s', target: 0 },
    ],
    thresholds: {
      refresh_duration: ['p(90)<1000', 'p(95)<2000'],
      refresh_fail_rate: ['rate<0.1'],
      http_req_duration: ['p(95)<2000'],
      http_req_failed: ['rate<0.1'],
    },
  },
};

export const options = profiles[TEST_MODE];

// setup: 1회 로그인 후 refresh_token 확보
export function setup() {
  console.log(`\n========================================`);
  console.log(`  테스트: ${TEST_NAME}`);
  console.log(`  라벨: ${TEST_LABEL}`);
  console.log(`  모드: ${TEST_MODE}`);
  console.log(`  대상: ${BASE_URL}`);
  console.log(`========================================\n`);

  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({
      email: TEST_USER.email,
      password: TEST_USER.password,
    }),
    { headers: jsonHeaders },
  );

  const success = check(res, {
    '로그인 성공': (r) => r.status === 200,
  });

  if (!success) {
    console.error(`로그인 실패: ${res.status} - ${res.body}`);
    return null;
  }

  const accessToken = res.cookies['access_token']?.[0]?.value;
  const refreshToken = res.cookies['refresh_token']?.[0]?.value;

  if (!refreshToken) {
    console.error('refresh_token 쿠키 없음');
    console.log('받은 쿠키:', JSON.stringify(res.cookies));
    return null;
  }

  console.log('로그인 완료 - refresh_token 확보\n');
  return { accessToken, refreshToken };
}

// VU 시나리오: refresh 엔드포인트 반복 호출
export default function (data) {
  if (!data || !data.refreshToken) {
    console.error('토큰 없음 - setup 실패');
    sleep(1);
    return;
  }

  const res = http.post(`${BASE_URL}/api/auth/refresh`, null, {
    headers: {
      Cookie: `refresh_token=${data.refreshToken}`,
    },
    tags: { name: 'refresh' },
  });

  // 커스텀 메트릭 기록
  refreshDuration.add(res.timings.duration);
  refreshCount.add(1);

  const success = check(res, {
    'refresh 성공 (200)': (r) => r.status === 200,
    'refresh 응답시간 < 500ms': (r) => r.timings.duration < 500,
  });

  refreshFailRate.add(!success);

  // 새 토큰이 내려오면 갱신
  const newRefreshToken = res.cookies['refresh_token']?.[0]?.value;
  if (newRefreshToken) {
    data.refreshToken = newRefreshToken;
  }

  sleep(0.1); // 100ms 간격
}

export function handleSummary(data) {
  const fileName = `${TEST_NAME}-${TEST_LABEL}-${TIMESTAMP}`;

  // 핵심 요약 데이터
  const summary = {
    test: {
      name: TEST_NAME,
      label: TEST_LABEL,
      mode: TEST_MODE,
      timestamp: new Date().toISOString(),
    },
    target: BASE_URL,
    results: {
      totalRequests: data.metrics.refresh_total_count?.values?.count || 0,
      throughput:
        parseFloat(data.metrics.http_reqs?.values?.rate?.toFixed(2)) || 0,
      responseTime: {
        avg:
          parseFloat(data.metrics.refresh_duration?.values?.avg?.toFixed(2)) ||
          0,
        min:
          parseFloat(data.metrics.refresh_duration?.values?.min?.toFixed(2)) ||
          0,
        max:
          parseFloat(data.metrics.refresh_duration?.values?.max?.toFixed(2)) ||
          0,
        median:
          parseFloat(data.metrics.refresh_duration?.values?.med?.toFixed(2)) ||
          0,
        p90:
          parseFloat(
            data.metrics.refresh_duration?.values['p(90)']?.toFixed(2),
          ) || 0,
        p95:
          parseFloat(
            data.metrics.refresh_duration?.values['p(95)']?.toFixed(2),
          ) || 0,
      },
      failRate: parseFloat(
        ((data.metrics.refresh_fail_rate?.values?.rate || 0) * 100).toFixed(2),
      ),
    },
  };

  // 콘솔 출력
  console.log(`\n========== 결과 요약 ==========`);
  console.log(`테스트: ${TEST_NAME} [${TEST_LABEL}]`);
  console.log(`총 요청 수:      ${summary.results.totalRequests}`);
  console.log(`처리량 (req/s):  ${summary.results.throughput}`);
  console.log(`응답시간 avg:    ${summary.results.responseTime.avg}ms`);
  console.log(`응답시간 median: ${summary.results.responseTime.median}ms`);
  console.log(`응답시간 p90:    ${summary.results.responseTime.p90}ms`);
  console.log(`응답시간 p95:    ${summary.results.responseTime.p95}ms`);
  console.log(`실패율:          ${summary.results.failRate}%`);
  console.log(`================================\n`);
  console.log(`📁 결과 파일:`);
  console.log(`   summary/${fileName}.json`);
  console.log(`   metrics/${fileName}.json\n`);

  return {
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
    [`/results/summary/${fileName}.json`]: JSON.stringify(summary, null, 2),
    [`/results/metrics/${fileName}.json`]: JSON.stringify(data, null, 2),
  };
}
