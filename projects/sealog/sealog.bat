@echo off
:: Sealog 부하테스트 Windows 스크립트
:: 루트에서: bench.bat sealog-<action>
:: 직접 실행: cd projects\sealog && sealog.bat <action>

set ACTION=%1
set COMPOSE=docker compose -f projects/sealog/sealog.compose.yml
set ENV=
if exist projects\sealog\.env set ENV=--env-file projects/sealog/.env

if "%ACTION%"=="" (
    echo 사용법: bench.bat sealog-^<action^>
    echo.
    echo [Sealog 명령어]
    echo   sealog-up              - 인프라 시작
    echo   sealog-down            - 인프라 종료
    echo   sealog-clean           - 인프라 종료 + 데이터 초기화
    echo   sealog-logs            - 로그 확인
    echo   sealog-test-login      - 로그인 부하테스트
    echo   sealog-test-login-save - 결과 저장하며 테스트
    goto end
)

if "%ACTION%"=="up" (
    %COMPOSE% up -d influxdb grafana
    echo.
    echo ========= Sealog Grafana : http://localhost:3001 ===========
    echo ========= 대시보드 임포트 ID: 2587 =========
    goto end
)

if "%ACTION%"=="down" (
    %COMPOSE% down
    goto end
)

if "%ACTION%"=="clean" (
    %COMPOSE% down -v
    goto end
)

if "%ACTION%"=="logs" (
    %COMPOSE% logs -f
    goto end
)

if "%ACTION%"=="test-login" (
    %COMPOSE% %ENV% run --rm sealog-k6 run /scripts/login.js
    goto end
)

if "%ACTION%"=="test-login-save" (
    for /f "tokens=2 delims==" %%a in ('wmic OS Get localdatetime /value') do set DT=%%a
    set TIMESTAMP=%DT:~0,8%-%DT:~8,6%
    %COMPOSE% %ENV% run --rm sealog-k6 run ^
        --out json=/results/login-%TIMESTAMP%.json ^
        /scripts/login.js
    goto end
)

echo 알 수 없는 action: %ACTION%
echo bench.bat sealog 를 실행하면 사용 가능한 명령어를 확인할 수 있습니다.

:end