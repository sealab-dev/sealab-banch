import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, DEFAULT_HEADERS } from './common/config.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 30 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.05'],
  },
};

const TEST_EMAIL = __ENV.TEST_EMAIL || 'test@sealog.com';
const TEST_PASSWORD = __ENV.TEST_PASSWORD || 'password1234!';

export default function () {
  const jar = http.cookieJar(); // VU별 jar 가져오기

  // 1. 로그인
  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: DEFAULT_HEADERS, jar },
  );

  const loginOk = check(loginRes, {
    '로그인 성공 (200)': (r) => r.status === 200,
    '응답시간 1초 이내': (r) => r.timings.duration < 1000,
  });

  if (!loginOk) {
    console.error(
      `로그인 실패 | status: ${loginRes.status} | body: ${loginRes.body}`,
    );
    return;
  }

  // 2. 내 정보 조회 (쿠키 자동 포함)
  const meRes = http.get(`${BASE_URL}/api/me`, { jar });

  check(meRes, {
    '내 정보 조회 성공 (200)': (r) => r.status === 200,
    '응답시간 1초 이내': (r) => r.timings.duration < 1000,
  });

  sleep(1);
}
