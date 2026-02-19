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


## ------------- 테스트 명령어 ----------------- ##

## 로그인 부하테스트
test-login:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		sealog-k6 run \
		--summary-export=/results/summary-$(shell date +%Y%m%d-%H%M%S).json \
		/scripts/login.js

## 결과 저장하며 테스트
test-login-raw:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		sealog-k6 run \
		--out json=/results/login-$(shell date +%Y%m%d-%H%M%S).json \
		/scripts/login.js

.PHONY: up down clean logs test-login test-login-save