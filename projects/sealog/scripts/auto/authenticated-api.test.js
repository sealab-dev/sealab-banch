import http from 'k6/http';
import { check, sleep, group } from 'k6';
import {
  BASE_URL,
  SWAGGER_URL,
  TEST_USER,
  defaultOptions,
  jsonHeaders,
} from '../lib/config.js';
import { parseSwagger } from '../lib/swagger-parser.js';
import {
  login,
  authGet,
  authPost,
  authPut,
  authPatch,
  authDelete,
} from '../lib/auth.js';

export const options = defaultOptions;

// Swagger JSON 로드 + 로그인
export function setup() {
  // 1. Swagger 로드
  console.log(`Swagger 로드: ${SWAGGER_URL}`);
  const swaggerRes = http.get(SWAGGER_URL);

  if (swaggerRes.status !== 200) {
    console.error(`Swagger 로드 실패: ${swaggerRes.status}`);
    return null;
  }

  const swaggerJson = JSON.parse(swaggerRes.body);
  const endpoints = parseSwagger(swaggerJson);

  console.log(`=== 파싱 완료 ===`);
  console.log(`Authenticated API: ${endpoints.authenticated.length}개`);

  // 2. 로그인
  console.log(`로그인: ${TEST_USER.email}`);
  const tokens = login(TEST_USER.email, TEST_USER.password);

  if (!tokens) {
    console.error('로그인 실패 - 테스트 중단');
    return null;
  }

  console.log('로그인 성공');

  return {
    endpoints: endpoints.authenticated,
    schemas: swaggerJson.components?.schemas || {},
    accessToken: tokens.accessToken,
  };
}

export default function (data) {
  if (!data || !data.accessToken) {
    console.error('인증 정보 없음');
    return;
  }

  const { endpoints, accessToken, schemas } = data;

  // 안전한 GET 엔드포인트만 테스트
  const safeEndpoints = endpoints.filter((e) => e.method === 'GET');

  for (const endpoint of safeEndpoints) {
    group(`${endpoint.method} ${endpoint.path}`, () => {
      let url = `${BASE_URL}${endpoint.path}`;

      // Path 파라미터 처리
      const pathParams = endpoint.parameters.filter((p) => p.in === 'path');
      for (const param of pathParams) {
        const value = param.example || 'test';
        url = url.replace(`{${param.name}}`, value);
      }

      // Query 파라미터 처리 (pageable)
      const queryParams = endpoint.parameters.filter((p) => p.in === 'query');
      if (queryParams.length > 0) {
        const params = [];
        for (const p of queryParams) {
          if (p.name === 'page') params.push('page=0');
          else if (p.name === 'size') params.push('size=10');
          else if (p.required)
            params.push(`${p.name}=${encodeURIComponent(p.example || '')}`);
        }
        if (params.length > 0) url += `?${params.join('&')}`;
      }

      const res = authGet(url, accessToken);

      check(res, {
        [`${endpoint.operationId} 성공`]: (r) =>
          r.status >= 200 && r.status < 300,
        '응답시간 1초 이내': (r) => r.timings.duration < 1000,
      });

      // 첫 VU에서만 디버깅
      if (__VU === 1 && __ITER === 0 && res.status >= 400) {
        console.log(`[${endpoint.operationId}] ${res.status}: ${res.body}`);
      }
    });
  }

  sleep(1);
}
