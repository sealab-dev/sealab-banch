import http from 'k6/http';
import { check, sleep, group } from 'k6';
import {
  BASE_URL,
  SWAGGER_URL,
  defaultOptions,
  jsonHeaders,
} from '../lib/config.js';
import { parseSwagger, buildRequestOptions } from '../lib/swagger-parser.js';

export const options = defaultOptions;

// Swagger JSON 로드 (setup에서 한 번만)
export function setup() {
  console.log(`Swagger 로드: ${SWAGGER_URL}`);

  const swaggerRes = http.get(SWAGGER_URL);

  if (swaggerRes.status !== 200) {
    console.error(`Swagger 로드 실패: ${swaggerRes.status}`);
    return { endpoints: { public: [] } };
  }

  const swaggerJson = JSON.parse(swaggerRes.body);
  const endpoints = parseSwagger(swaggerJson);

  console.log(`=== 파싱 완료 ===`);
  console.log(`Public API: ${endpoints.public.length}개`);
  console.log(`Authenticated API: ${endpoints.authenticated.length}개`);
  console.log(`Admin API: ${endpoints.admin.length}개`);

  // Public 엔드포인트만 반환 (인증 없이 테스트)
  return {
    endpoints: endpoints.public,
    schemas: swaggerJson.components?.schemas || {},
  };
}

export default function (data) {
  const { endpoints } = data;

  if (!endpoints || endpoints.length === 0) {
    console.warn('테스트할 엔드포인트 없음');
    return;
  }

  // 각 Public 엔드포인트 테스트
  for (const endpoint of endpoints) {
    // GET 요청만 테스트 (안전한 조회)
    if (endpoint.method !== 'GET') continue;

    group(`${endpoint.method} ${endpoint.path}`, () => {
      let url = `${BASE_URL}${endpoint.path}`;

      // Path 파라미터 처리 (예시 값으로 대체)
      const pathParams = endpoint.parameters.filter((p) => p.in === 'path');
      for (const param of pathParams) {
        const value = param.example || 'test';
        url = url.replace(`{${param.name}}`, value);
      }

      // Query 파라미터 처리
      const queryParams = endpoint.parameters.filter((p) => p.in === 'query');
      if (queryParams.length > 0) {
        const queryString = queryParams
          .filter((p) => p.required || p.name === 'page' || p.name === 'size')
          .map((p) => {
            let value = p.example;
            if (p.name === 'page') value = 0;
            if (p.name === 'size') value = 10;
            return `${p.name}=${encodeURIComponent(value || '')}`;
          })
          .join('&');
        if (queryString) url += `?${queryString}`;
      }

      const res = http.get(url, { headers: jsonHeaders });

      check(res, {
        [`${endpoint.operationId} 성공`]: (r) =>
          r.status >= 200 && r.status < 300,
        '응답시간 1초 이내': (r) => r.timings.duration < 1000,
      });
    });
  }

  sleep(1);
}
