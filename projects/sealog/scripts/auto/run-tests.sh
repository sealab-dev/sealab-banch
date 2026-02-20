#!/bin/bash

# Sealog k6 테스트 실행 스크립트

BASE_URL=${BASE_URL:-"http://localhost:8080"}
TEST_EMAIL=${TEST_EMAIL:-"test@local.com"}
TEST_PASSWORD=${TEST_PASSWORD:-"test1234"}

echo "==================================="
echo "Sealog API 성능 테스트"
echo "==================================="
echo "BASE_URL: $BASE_URL"
echo "TEST_EMAIL: $TEST_EMAIL"
echo ""

case "$1" in
  "public")
    echo ">>> Public API 테스트 실행"
    k6 run \
      -e BASE_URL=$BASE_URL \
      public-api.test.js
    ;;
    
  "auth")
    echo ">>> Authenticated API 테스트 실행"
    k6 run \
      -e BASE_URL=$BASE_URL \
      -e TEST_EMAIL=$TEST_EMAIL \
      -e TEST_PASSWORD=$TEST_PASSWORD \
      authenticated-api.test.js
    ;;
    
  "full")
    echo ">>> 전체 API 테스트 실행"
    k6 run \
      -e BASE_URL=$BASE_URL \
      -e TEST_EMAIL=$TEST_EMAIL \
      -e TEST_PASSWORD=$TEST_PASSWORD \
      full-api.test.js
    ;;
    
  "load")
    echo ">>> 부하 테스트 실행 (50-100 VU)"
    k6 run \
      -e BASE_URL=$BASE_URL \
      -e TEST_EMAIL=$TEST_EMAIL \
      -e TEST_PASSWORD=$TEST_PASSWORD \
      --out json=results/load-test-$(date +%Y%m%d-%H%M%S).json \
      full-api.test.js
    ;;
    
  *)
    echo "사용법: ./run-tests.sh [public|auth|full|load]"
    echo ""
    echo "  public  - Public API만 테스트 (인증 불필요)"
    echo "  auth    - 인증 필요 API 테스트"
    echo "  full    - 전체 API 테스트"
    echo "  load    - 부하 테스트 (결과 저장)"
    ;;
esac
