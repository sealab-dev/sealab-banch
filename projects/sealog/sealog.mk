## Sealog 부하테스트
include projects/sealog/.env
export

## ------------- compose 설정 ----------------- ##
COMPOSE = docker compose -f projects/sealog/sealog.compose.yml


## ------------- 기본 명령어 ----------------- ##

## 인프라 시작
up:
	$(COMPOSE) up -d sealog-influxdb sealog-grafana
	@echo "========= Sealog Grafana : http://localhost:3001 ==========="
	@echo "========= 대시보드 임포트 ID: 2587 ========="

## 인프라 종료
down:
	$(COMPOSE) down

## 인프라 종료 + 데이터 초기화
clean:
	$(COMPOSE) down -v

## 로그 확인
logs:
	$(COMPOSE) logs -f

## ------------- Refresh Token 테스트 ------------- ##

## Refresh Token 기본 테스트 (10→30→50 VU 단계적 부하)
test-refresh:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		-e TEST_LABEL=$(L) \
		-e TEST_MODE=default \
		sealog-k6 run \
		--out influxdb=http://sealog-influxdb:8086/k6_sealog \
		/scripts/manual/refresh-token.test.js

## Refresh Token 부하 테스트 (30→50 VU 지속)
test-refresh-load:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		-e TEST_LABEL=$(or $(TEST_LABEL),load) \
		-e TEST_MODE=load \
		sealog-k6 run \
		--out influxdb=http://sealog-influxdb:8086/k6_sealog \
		/scripts/manual/refresh-token.test.js

## Refresh Token 스트레스 테스트 (30→60→100 VU 한계치 탐색)
test-refresh-stress:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		-e TEST_LABEL=$(or $(TEST_LABEL),database) \
		-e TEST_MODE=stress \
		sealog-k6 run \
		--out influxdb=http://sealog-influxdb:8086/k6_sealog \
		/scripts/manual/refresh-token.test.js


.PHONY: up down clean logs test-login test-login-save test-refresh test-refresh-load test-refresh-stress