// 환경변수로 대상 서버 URL 관리
// 로컬 도커 환경에서는 host.docker.internal 사용
export const BASE_URL = __ENV.BASE_URL;

export const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
};

/**
 * 인증 헤더 생성
 * @param {string} token - JWT accessToken
 */
export function authHeaders(token) {
  return {
    ...DEFAULT_HEADERS,
    Authorization: `Bearer ${token}`,
  };
}

/**
 * 공통 check 헬퍼
 * @param {object} res - k6 response
 * @param {string} label - 로그 레이블
 */
export function checkResponse(res, label) {
  const { check } = require('k6');
  return check(res, {
    [`[${label}] status 200`]: (r) => r.status === 200,
    [`[${label}] response < 500ms`]: (r) => r.timings.duration < 500,
  });
}
