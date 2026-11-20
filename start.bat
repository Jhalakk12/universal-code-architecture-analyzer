@echo off
title Polycode Platform Launcher
cd /d "%~dp0"

if exist .env (
    for /f "usebackq tokens=1,* delims==" %%i in (".env") do (
        if not "%%i"=="" set "%%i=%%j"
    )
)

echo ===================================================
echo           Starting Polycode Platform
echo ===================================================

echo [1/4] Starting Module 1 Parser Server (gRPC :50051)...
start "Polycode - 1. Parser Server" powershell -NoExit -Command "$env:SSLKEYLOGFILE=''; python test_integration_v3.py"

timeout /t 3 >nul

echo [2/4] Starting API Server (Rust Backend :3000)...
start "Polycode - 2. API Server" powershell -NoExit -Command "$env:GROQ_API_KEY='%GROQ_API_KEY%'; cargo run -p api_server"

timeout /t 2 >nul

echo [3/4] Starting GraphRAG Chatbot Server (FastAPI :8080)...
start "Polycode - 3. GraphRAG Chatbot" powershell -NoExit -Command "$env:GROQ_API_KEY='%GROQ_API_KEY%'; cd chatbot; python -m uvicorn main:app --port 8080 --reload"

timeout /t 2 >nul

echo [4/4] Starting React UI Web App (:5173)...
start "Polycode - 4. React UI" powershell -NoExit -Command "cd ui; npm run dev"

timeout /t 3 >nul

echo Opening browser at http://localhost:5173 ...
start http://localhost:5173

echo ===================================================
echo   Polycode is running! Close the terminal windows to stop.
echo ===================================================