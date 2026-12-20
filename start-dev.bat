@echo off
echo Starting Vue-School Elementary Teacher System (Multi-Teacher + LAN Mode)...
start "Vue-School Backend (Port 3333)" cmd /k "cd /d %~dp0backend && npm.cmd start"
start "Vue-School Frontend (Port 5179)" cmd /k "cd /d %~dp0frontend && npm.cmd run dev"
echo Backend: http://localhost:3333
echo Frontend (This PC): http://localhost:5179
echo Frontend (Wi-Fi / LAN): Check the Network URL in theFrontend console or Teachers menu!
