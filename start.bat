@echo off
title controller Node.js
cd /d "%~dp0"

echo Lancement de ngrok...

:: Demarre le tunnel ngrok dans un cmd indépendant
start "NGROK Tunnel" cmd /k ngrok http --url=lamprey-emerging-mink.ngrok-free.app 192.168.50.75:3000

echo Lancement du controleur...

:: Lance le controleur avec Node.js
node controller\main-controller.js

echo Le controleur s est arrete.
pause
