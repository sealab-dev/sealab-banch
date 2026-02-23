## Sealog 부하테스트
include projects/sealog/.sealog.env
export

## ------------- compose 설정 ----------------- ##
COMPOSE_FILE   = projects/sealog/sealog.compose.yml
COMPOSE        = docker compose -f $(COMPOSE_FILE)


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

## ------------- 자동 테스트 생성 ------------- ##

SEALOG_DIR     = projects/sealog/scripts/config
SWAGGER_OUT    = $(SEALOG_DIR)/sealog.swagger.json

SCRIPTS_DIR    = projects/sealog/scripts
AUTO_DIR       = $(SCRIPTS_DIR)/auto

## Swagger JSON 가져오기 (서버가 실행 중이어야 함)
fetch-swagger:
	@echo "Swagger 가져오는 중: $(SWAGGER_URL)"
	curl -sf -o $(SWAGGER_OUT) $(SWAGGER_URL)
	@echo "저장 완료: $(SWAGGER_OUT)"

## Swagger → k6 테스트 파일 자동 생성 (서버가 실행 중이어야 함)
auto-generate: fetch-swagger
	node $(SEALOG_DIR)/auto-generate.js $(HOST_URL) $(AUTO_DIR)

## 자동 생성된 테스트 단건 실행
## 사용법: make sealog-auto-test FILE=users/my-post/createPost.test.js [MODE=default|load|stress] [LABEL=xxx]
auto-test:
ifndef FILE
	$(error 사용법: make sealog-auto-test FILE=operationId.test.js [MODE=default|load|stress])
endif
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		-e TEST_NAME=$(patsubst %.test.js,%,$(notdir $(FILE))) \
		-e TEST_MODE=$(or $(MODE),default) \
		-e TEST_LABEL=$(or $(LABEL),none) \
		sealog-k6 run \
		--out influxdb=http://sealog-influxdb:8086/k6_sealog \
		/scripts/auto/$(FILE)

## 자동 생성된 테스트 전체 순차 실행
## 사용법: make sealog-auto-test-all [MODE=default|load|stress] [LABEL=xxx]
auto-test-all:
	node $(SEALOG_DIR)/run-all.js $(AUTO_DIR) $(COMPOSE_FILE) $(or $(MODE),default) $(or $(LABEL),none)

## ------------- Refresh Token 테스트 ------------- ##

## Refresh Token 기본 테스트 (부하가 늘어날 때 성능이 어떻게 변하는지)
refresh-token-test:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		-e TEST_NAME=$@ \
		-e TEST_LABEL=$(or $(LABEL),none) \
		-e TEST_MODE=default \
		sealog-k6 run \
		--out influxdb=http://sealog-influxdb:8086/k6_sealog \
		/scripts/manual/refresh-token.test.js

## Refresh Token 부하 테스트 (부하를 오래 버틸 수 있는지)
refresh-token-test-load:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		-e TEST_NAME=$@ \
		-e TEST_LABEL=$(or $(LABEL),none) \
		-e TEST_MODE=load \
		sealog-k6 run \
		--out influxdb=http://sealog-influxdb:8086/k6_sealog \
		/scripts/manual/refresh-token.test.js

## Refresh Token 스트레스 테스트 (한계점이 어디인지)
refresh-token-test-stress:
	$(COMPOSE) run --rm \
		-e BASE_URL=$(BASE_URL) \
		-e TEST_EMAIL=$(TEST_EMAIL) \
		-e TEST_PASSWORD=$(TEST_PASSWORD) \
		-e TEST_NAME=$@ \
		-e TEST_LABEL=$(or $(LABEL),none) \
		-e TEST_MODE=stress \
		sealog-k6 run \
		--out influxdb=http://sealog-influxdb:8086/k6_sealog \
		/scripts/manual/refresh-token.test.js

## 파일이 아닌 명령어라고 명시적으로 등록
.PHONY: up down clean logs \
        fetch-swagger auto-generate auto-test auto-test-all \
        refresh-token-test refresh-token-test-load refresh-token-test-stress \
				