/**
 * Swagger/OpenAPI JSON을 파싱해서 k6 테스트용 엔드포인트 목록 생성
 */

/**
 * Swagger JSON에서 엔드포인트 정보 추출
 * @param {Object} swaggerJson - OpenAPI 스펙 객체
 * @returns {Object} 카테고리별 엔드포인트 목록
 */
export function parseSwagger(swaggerJson) {
  const endpoints = {
    public: [], // 인증 불필요
    authenticated: [], // 일반 사용자 인증 필요
    admin: [], // 어드민 인증 필요
  };

  const paths = swaggerJson.paths || {};
  const globalSecurity = swaggerJson.security || [];

  for (const [path, methods] of Object.entries(paths)) {
    for (const [method, spec] of Object.entries(methods)) {
      if (['get', 'post', 'put', 'patch', 'delete'].includes(method)) {
        const endpoint = {
          path,
          method: method.toUpperCase(),
          operationId: spec.operationId || `${method}_${path}`,
          summary: spec.summary || '',
          description: spec.description || '',
          tags: spec.tags || [],
          parameters: parseParameters(spec.parameters || []),
          requestBody: parseRequestBody(spec.requestBody),
          responses: spec.responses || {},
        };

        // 인증 분류
        const security =
          spec.security !== undefined ? spec.security : globalSecurity;
        const isPublic =
          security.length === 0 ||
          (spec.security && spec.security.length === 0);
        const isAdmin =
          path.includes('/admin/') ||
          endpoint.tags.some((t) => t.toLowerCase().includes('admin'));

        if (isPublic) {
          endpoints.public.push(endpoint);
        } else if (isAdmin) {
          endpoints.admin.push(endpoint);
        } else {
          endpoints.authenticated.push(endpoint);
        }
      }
    }
  }

  return endpoints;
}

/**
 * 파라미터 파싱
 */
function parseParameters(params) {
  return params.map((p) => ({
    name: p.name,
    in: p.in, // path, query, header
    required: p.required || false,
    schema: p.schema || {},
    example: p.example || p.schema?.example || generateExample(p.schema),
  }));
}

/**
 * Request Body 파싱
 */
function parseRequestBody(requestBody) {
  if (!requestBody) return null;

  const content = requestBody.content || {};
  const jsonContent = content['application/json'];

  if (!jsonContent) return null;

  return {
    required: requestBody.required || false,
    schema: jsonContent.schema || {},
  };
}

/**
 * 스키마 타입에 따른 예시 데이터 생성
 */
function generateExample(schema) {
  if (!schema) return null;

  switch (schema.type) {
    case 'string':
      if (schema.format === 'email') return 'test@example.com';
      if (schema.enum) return schema.enum[0];
      return 'example-string';
    case 'integer':
    case 'number':
      return 1;
    case 'boolean':
      return true;
    case 'array':
      return [];
    case 'object':
      return {};
    default:
      return null;
  }
}

/**
 * 엔드포인트에서 k6 요청 옵션 생성
 */
export function buildRequestOptions(
  endpoint,
  pathParams = {},
  queryParams = {},
) {
  let url = endpoint.path;

  // Path 파라미터 치환
  for (const [key, value] of Object.entries(pathParams)) {
    url = url.replace(`{${key}}`, value);
  }

  // Query 파라미터 추가
  const queryString = Object.entries(queryParams)
    .filter(([_, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');

  if (queryString) {
    url += `?${queryString}`;
  }

  return {
    method: endpoint.method,
    url,
    operationId: endpoint.operationId,
  };
}

/**
 * 스키마에서 샘플 요청 바디 생성
 */
export function generateSampleBody(schema, schemas = {}) {
  if (!schema) return null;

  // $ref 처리
  if (schema.$ref) {
    const refName = schema.$ref.split('/').pop();
    const refSchema = schemas[refName];
    return generateSampleBody(refSchema, schemas);
  }

  if (schema.type === 'object') {
    const obj = {};
    const properties = schema.properties || {};
    const required = schema.required || [];

    for (const [key, propSchema] of Object.entries(properties)) {
      // 필수 필드만 생성 (옵션으로 전체 생성도 가능)
      if (required.includes(key) || propSchema.example !== undefined) {
        obj[key] = propSchema.example || generateExample(propSchema);
      }
    }
    return obj;
  }

  return generateExample(schema);
}

/**
 * 테스트용 체크 함수 생성
 */
export function generateChecks(endpoint) {
  const checks = {};
  const successCodes = ['200', '201', '204'];

  for (const code of successCodes) {
    if (endpoint.responses[code]) {
      checks[`${endpoint.operationId} 성공 (${code})`] = (r) =>
        r.status === parseInt(code);
      break;
    }
  }

  // 기본 체크
  if (Object.keys(checks).length === 0) {
    checks[`${endpoint.operationId} 성공`] = (r) =>
      r.status >= 200 && r.status < 300;
  }

  checks['응답시간 1초 이내'] = (r) => r.timings.duration < 1000;

  return checks;
}
