import express from 'express';
import path from 'path';
import cors from 'cors'
import * as cst from './const.js';
import * as fm from './file-manager.js';
import { log } from './log-manager.js';
let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

// Annonce du chargement
if(debug)console.info("Chargement du script launch-settings...");

/**
 * Définir les paramètres d'Express et les pages à servir
 * @returns L'application express configurée
 */
export async function launchServer() {

    /* ---------------------------
    // Fonctions de lancement et de service
    ---------------------------*/
    const app = express();
    // Pour analyser les données JSON envoyées par le client
    app.use(express.json());
    //
    app.use(cors({ origin: 'https://marcgaia74.github.io' }));
    // Pour servir des fichiers statiques comme le HTML, CSS, JS
    app.use((req, res, next) => {
        app.use(express.static(path.join('./public')));
        res.setHeader("X-Content-Type-Options", "nosniff");
        next();
    });
    // Pour permettre aux navigateur de reconnaitre les entêtes
    app.use((req, res, next) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        next();
    });
    // Route pour servir le fichier index.html
    app.get('/', (req, res) => {
        res.sendFile(cst.indexPage);  // Sert le fichier index.html
    });
    // Route pour servir le fichier manage-booking.html
    app.get(/^\/(manage-booking|manage-booking.html)$/, (req, res) => {
        res.sendFile(cst.manageBookingPage);  // Sert le fichier manage-booking.html
    });
    // Route pour servir le fichier edit-booking.html
    app.get(/^\/(edit-booking|edit-booking.html)$/, (req, res) => {
        res.sendFile(cst.editBookingPage);  // Sert le fichier canel-booking.html
    });
    // Route pour servir le fichier manage-tenant.html
    app.get(/^\/(manage-tenant|manage-tenant.html)$/, (req, res) => {
        res.sendFile(cst.tenantPage);  // Sert le fichier canel-booking.html
    });
    // Route pour servir le fichier admin.html
    app.get(/^\/(admin|admin.html)$/, (req, res) => {
        res.sendFile(cst.adminPage);  // Sert le fichier canel-booking.html
    });
    // Route pour servir le fichier 404.html
    app.get('/menus.html', (req, res) => {
        res.sendFile(path.join(cst.MENUS_PAGE));  // Sert le fichier canel-booking.html
    });
    // Route pour servir le fichier 404.html
    app.get('/interfaces.html', (req, res) => {
        res.sendFile(path.join(cst.INTERFACES_PAGE));  // Sert le fichier canel-booking.html
    });
    // Route pour servir le fichier 404.html
    app.get('/404.html', (req, res) => {
        res.sendFile(path.join(cst.notFoundPage));  // Sert le fichier canel-booking.html
    });

    // Démarrer le serveur
    app.listen(cst.serverPort, '0.0.0.0', () => {
        log.info(`Le serveur écoute sur http://${cst.serverIP}:${cst.serverPort}`);
        // Annonce de lancement (logs serveur)
        fm.writeInLogs('Lancement du serveur...');
    });

    return app;
}



// Annonce du chargement
if(debug)console.info("Script launch-settings chargé.");