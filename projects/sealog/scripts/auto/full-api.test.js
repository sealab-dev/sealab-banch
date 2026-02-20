import http from 'k6/http';
import { check, sleep, group } from 'k6';
import {
  BASE_URL,
  SWAGGER_URL,
  TEST_USER,
  ADMIN_USER,
  defaultOptions,
  jsonHeaders,
} from '../lib/config.js';
import { parseSwagger } from '../lib/swagger-parser.js';
import { login, authGet } from '../lib/auth.js';

export const options = {
  scenarios: {
    // Public API - 인증 불필요
    public_api: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 5 },
        { duration: '20s', target: 5 },
        { duration: '10s', target: 0 },
      ],
      exec: 'testPublicApi',
    },
    // Authenticated API - 일반 사용자
    auth_api: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 5 },
        { duration: '20s', target: 5 },
        { duration: '10s', target: 0 },
      ],
      exec: 'testAuthApi',
      startTime: '5s', // Public 테스트 시작 후 5초 뒤
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.1'],
  },
};

let swaggerData = null;
let userToken = null;

export function setup() {
  // 1. Swagger 로드
  console.log('=== Swagger 로드 ===');
  const swaggerRes = http.get(SWAGGER_URL);

  if (swaggerRes.status !== 200) {
    console.error(`Swagger 로드 실패: ${swaggerRes.status}`);
    return null;
  }

  const swaggerJson = JSON.parse(swaggerRes.body);
  const endpoints = parseSwagger(swaggerJson);

  console.log(`Public API: ${endpoints.public.length}개`);
  console.log(`Authenticated API: ${endpoints.authenticated.length}개`);
  console.log(`Admin API: ${endpoints.admin.length}개`);

  // 2. 일반 사용자 로그인
  console.log('\n=== 사용자 로그인 ===');
  const userTokens = login(TEST_USER.email, TEST_USER.password);

  return {
    endpoints,
    userAccessToken: userTokens?.accessToken,
  };
}

// Public API 테스트
export function testPublicApi(data) {
  if (!data?.endpoints?.public) return;

  const publicEndpoints = data.endpoints.public.filter(
    (e) => e.method === 'GET',
  );

  for (const endpoint of publicEndpoints) {
    group(`[Public] ${endpoint.path}`, () => {
      const url = buildUrl(endpoint);
      const res = http.get(url, { headers: jsonHeaders });

      check(res, {
        'status 2xx': (r) => r.status >= 200 && r.status < 300,
        '응답시간 OK': (r) => r.timings.duration < 1000,
      });
    });
  }

  sleep(1);
}

// Authenticated API 테스트
export function testAuthApi(data) {
  if (!data?.endpoints?.authenticated || !data?.userAccessToken) {
    console.warn('인증 정보 없음 - 스킵');
    return;
  }

  const authEndpoints = data.endpoints.authenticated.filter(
    (e) => e.method === 'GET',
  );

  for (const endpoint of authEndpoints) {
    group(`[Auth] ${endpoint.path}`, () => {
      const url = buildUrl(endpoint);
      const res = authGet(url, data.userAccessToken);

      check(res, {
        'status 2xx': (r) => r.status >= 200 && r.status < 300,
        '응답시간 OK': (r) => r.timings.duration < 1000,
      });
    });
  }

  sleep(1);
}

// URL 빌더 헬퍼
function buildUrl(endpoint) {
  let url = `${BASE_URL}${endpoint.path}`;

  // Path 파라미터
  const pathParams = endpoint.parameters.filter((p) => p.in === 'path');
  for (const param of pathParams) {
    url = url.replace(`{${param.name}}`, param.example || 'test');
  }

  // Query 파라미터 (pageable 기본값)
  const queryParams = endpoint.parameters.filter((p) => p.in === 'query');
  if (queryParams.length > 0) {
    const params = [];
    for (const p of queryParams) {
      if (p.name === 'page') params.push('page=0');
      else if (p.name === 'size') params.push('size=10');
    }
    if (params.length > 0) url += `?${params.join('&')}`;
  }

  return url;
}
