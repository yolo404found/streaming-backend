@echo off
echo 🚀 Starting Pikmi Backend Server...
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js is not installed. Please install Node.js 18+ first.
    pause
    exit /b 1
)

REM Check if dependencies are installed
if not exist "node_modules" (
    echo 📦 Installing dependencies...
    npm install
    if %errorlevel% neq 0 (
        echo ❌ Failed to install dependencies.
        pause
        exit /b 1
    )
)

REM Check if .env file exists
if not exist ".env" (
    echo ⚠️  .env file not found. Creating from template...
    copy "env.example" ".env"
    echo 📝 Please edit .env file with your configuration before starting.
    echo.
    pause
)

REM Build TypeScript
echo 🔨 Building TypeScript...
npm run build
if %errorlevel% neq 0 (
    echo ❌ Build failed.
    pause
    exit /b 1
)

echo.
echo ✅ Build successful! Starting server...
echo 🌐 Server will be available at: http://localhost:3000
echo 📊 Health check: http://localhost:3000/health
echo.
echo Press Ctrl+C to stop the server
echo.

REM Start the server
npm start

pause
