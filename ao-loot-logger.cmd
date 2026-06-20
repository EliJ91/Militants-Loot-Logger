@echo off
set PACKAGE=%~dp0_
cd /d "%~dp0"
if exist "%~dp0ao-loot-logger.env" (
  for /f "usebackq eol=# tokens=1,* delims==" %%A in ("%~dp0ao-loot-logger.env") do (
    if not "%%A"=="" set "%%A=%%B"
  )
)
"%PACKAGE%/node_modules/.bin/node" "%PACKAGE%/build/index.mjs" %*
