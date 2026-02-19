@echo off
:: sealab-bench Windows 실행 스크립트
:: 사용법: make.bat {project}-{action}
:: 예시:   make.bat sealog-up / make.bat sealog-test-login

set COMMAND=%1

if "%COMMAND%"=="" (
    echo 사용법: make.bat 프로젝트-액션
    echo.
    echo [예시]
    echo  make.bat sealab-up
    echo.
    echo 각 프로젝트의 action 목록은 해당 프로젝트 bat 파일을 참고하세요.
    echo projects\sealab\sealab.bat
    goto end
)

:: SEALOG
if "%COMMAND:~0,6%"=="sealog" (
    call projects\sealog\sealog.bat %COMMAND:~7%
    goto end
)

:: ══════════════════════════════════════════════
:: 새 프로젝트 추가 시 아래처럼 추가
:: if "%COMMAND:~0,7%"=="seachat" (
::     call projects\seachat\seachat.bat %COMMAND:~8%
::     goto end
:: )
:: ══════════════════════════════════════════════

echo 알 수 없는 명령어: %COMMAND%
echo make.bat 를 인자 없이 실행하면 도움말을 확인할 수 있습니다.

:end