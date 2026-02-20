import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL, jsonHeaders } from './config.js';

/**
 * 로그인 후 access_token 반환
 */
export function login(email, password) {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email, password }),
    { headers: jsonHeaders },
  );

  const success = check(res, {
    '로그인 성공': (r) => r.status === 200,
  });

  if (!success) {
    console.error(`로그인 실패: ${res.status} - ${res.body}`);
    return null;
  }

  // 쿠키에서 토큰 추출
  const accessToken = res.cookies['access_token']?.[0]?.value;
  const refreshToken = res.cookies['refresh_token']?.[0]?.value;

  if (!accessToken) {
    console.error('access_token 쿠키 없음');
    console.log('받은 쿠키:', JSON.stringify(res.cookies));
    return null;
  }

  return { accessToken, refreshToken };
}

/**
 * 인증된 GET 요청
 */
export function authGet(url, accessToken, params = {}) {
  return http.get(url, {
    headers: {
      Cookie: `access_token=${accessToken}`,
    },
    ...params,
  });
}

/**
 * 인증된 POST 요청
 */
export function authPost(url, body, accessToken, params = {}) {
  return http.post(url, JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
      Cookie: `access_token=${accessToken}`,
    },
    ...params,
  });
}

/**
 * 인증된 PUT 요청
 */
export function authPut(url, body, accessToken, params = {}) {
  return http.put(url, JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
      Cookie: `access_token=${accessToken}`,
    },
    ...params,
  });
}

/**
 * 인증된 PATCH 요청
 */
export function authPatch(url, body, accessToken, params = {}) {
  return http.patch(url, JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
      Cookie: `access_token=${accessToken}`,
    },
    ...params,
  });
}

/**
 * 인증된 DELETE 요청
 */
export function authDelete(url, accessToken, params = {}) {
  return http.del(url, null, {
    headers: {
      Cookie: `access_token=${accessToken}`,
    },
    ...params,
  });
}
