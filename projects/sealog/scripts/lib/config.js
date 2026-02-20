// 환경변수로 설정 가능
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
export const SWAGGER_URL = `${BASE_URL}/v3/api-docs`;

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

// 인증 헤더 생성 (쿠키 방식)
export function authHeaders(accessToken) {
  return {
    'Content-Type': 'application/json',
    Cookie: `access_token=${accessToken}`,
  };
}

// 기본 테스트 옵션
export const defaultOptions = {
  stages: [
    { duration: '10s', target: 10 },
    { duration: '20s', target: 10 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.05'],
  },
};

// 부하 테스트 옵션
export const loadTestOptions = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 100 },
    { duration: '1m', target: 100 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    http_req_failed: ['rate<0.01'],
  },
};

// 스트레스 테스트 옵션
export const stressTestOptions = {
  stages: [
    { duration: '1m', target: 100 },
    { duration: '2m', target: 200 },
    { duration: '2m', target: 300 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.1'],
  },
};
