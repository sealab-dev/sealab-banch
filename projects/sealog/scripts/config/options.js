// 환경변수로 설정 가능
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export const TEST_USER = {
  email: __ENV.TEST_EMAIL || 'test@local.com',
  password: __ENV.TEST_PASSWORD || 'test1234',
};

export const ADMIN_USER = {
  email: __ENV.ADMIN_EMAIL || 'admin@local.com',
  password: __ENV.ADMIN_PASSWORD || 'admin1234',
};

// 공통 헤더
export const jsonHeaders = {
  'Content-Type': 'application/json',
};

// 인증 헤더 생성 (쿠키 방식) - 제거해도 됨
// HttpOnly 쿠키는 cookieJar로 자동 관리됨
export function getAuthJar(baseUrl) {
  const jar = http.cookieJar();
  const res = http.post(
    `${baseUrl}/api/auth/login`,
    JSON.stringify({ email: TEST_USER.email, password: TEST_USER.password }),
    { headers: jsonHeaders },
  );
  if (res.status !== 200) throw new Error('로그인 실패');
  return jar; // 서버가 set-cookie로 준 HttpOnly 쿠키가 jar에 자동 저장됨
}

// 인증 헤더 생성 (쿠키 방식) - 자동 생성 테스트에서 사용
export function authHeaders(accessToken) {
  return {
    'Content-Type': 'application/json',
    Cookie: `access_token=${accessToken}`,
  };
}

// 테스트 프로필 (default | load | stress)
// TEST_MODE 환경변수로 선택, 기본값 default
export const profiles = {
  // 기본: 부하가 늘어날 때 성능이 어떻게 변하는지
  default: {
    stages: [
      { duration: '10s', target: 10 },
      { duration: '30s', target: 10 },
      { duration: '10s', target: 30 },
      { duration: '30s', target: 30 },
      { duration: '10s', target: 50 },
      { duration: '30s', target: 50 },
      { duration: '10s', target: 0 },
    ],
    thresholds: {
      http_req_duration: ['p(95)<1000'],
      http_req_failed: ['rate<0.05'],
      req_duration: ['p(90)<300', 'p(95)<500'],
      req_fail_rate: ['rate<0.05'],
    },
  },
  // 부하: 높은 부하를 오래 버틸 수 있는지
  load: {
    stages: [
      { duration: '15s', target: 30 },
      { duration: '1m', target: 30 },
      { duration: '15s', target: 50 },
      { duration: '1m', target: 50 },
      { duration: '15s', target: 0 },
    ],
    thresholds: {
      http_req_duration: ['p(90)<300', 'p(95)<500'],
      http_req_failed: ['rate<0.01'],
      req_duration: ['p(90)<300', 'p(95)<500'],
      req_fail_rate: ['rate<0.01'],
    },
  },
  // 스트레스: 한계점이 어디인지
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
      http_req_duration: ['p(95)<2000'],
      http_req_failed: ['rate<0.1'],
      req_duration: ['p(90)<1000', 'p(95)<2000'],
      req_fail_rate: ['rate<0.1'],
    },
  },
};
