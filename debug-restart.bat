@echo off
title Restart Node.js

echo Envoi de la requete...

curl -X POST http://localhost:4000/restart-server

echo Requete envoyee.

timeout /t 20 >nul