import chalk from 'chalk';
import * as fm from './file-manager.js';
let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

// Annonce du chargement
if(debug)console.info("Chargement du script log-manager...");

/**
 * Constante faisant office d'objet avec des fonctions de log stylisées
 */
export const log = {
    /**
     * Permet de vider le contenu de la plupart des consoles
     * @returns {boolean}
     */
    clear: () => process.stdout.write("\x1Bc"),
    /**
     * Afficher un objet ou tableau (affiche jusqu'à 2 niveaux).
     * Il est préférable d'utiliser console.log() dans cette situation
     * @param {[] | {}} msg Objet ou tableau à afficher 
     */
    obj: (msg) => console.log(msg),
    /**
     * Afficher un message à titre informatif
     * @param {string} msg message à afficher
     */
    info: (msg) => { console.info(chalk.blue('[INFO]'), msg); fm.writeInLogs(msg) },
    /**
     * Afficher un message lors de la réussite d'une opération
     * @param {string} msg message à afficher
     * @param {string | any} data données à afficher
     */
    success: (msg, data) => {
        // Si 'data' est défini, affiche le message + les données
        if (data !== undefined) {
            console.info(chalk.green('[SUCCES]'), msg + ":\n", chalk.white(data));
            fm.writeInLogs(msg);
            fm.writeInLogs(data);
        } else {
            // Sinon, affiche simplement le message
            console.info(chalk.green('[SUCCES]'), msg);
            fm.writeInLogs(msg);
        }
    },
    /**
     * Afficher un message d'avertissement
     * @param {string} msg message à afficher
     */
    warn: (msg, data) => {
        if (data !== undefined) {
            console.warn(chalk.yellow('[AVERTISSEMENT]'), msg + ":\n", chalk.white(data));
            fm.writeInLogs(msg)
            fm.writeInLogs(data)
        } else {
            console.warn(chalk.yellow('[AVERTISSEMENT]'), msg);
            fm.writeInLogs(msg)
        }
    },
    /**
     * Afficher un message lors de l'échec d'une opération importante
     * @param {string} msg message à afficher
     * @param {string | any} error message d'erreur spécifique ou données à afficher
     */
    error: (msg, error) => {
        // Si 'error' est défini, affiche le message + les données
        if (error !== undefined) {
            console.error(chalk.red('[ERREUR]'), msg + ":\n", chalk.yellow(error));
            fm.writeInLogs(msg);
            fm.writeInLogs(error);
        } else {
            // Sinon, affiche simplement le message
            console.error(chalk.red('[ERREUR]'), msg);
            fm.writeInLogs(msg);
        }
    },
    b: (msg) => { console.info(chalk.blue(msg)); fm.writeInLogs(msg) },
    g: (msg) => { console.info(chalk.green(msg)); fm.writeInLogs(msg) },
    y: (msg) => { console.warn(chalk.yellow(msg)); fm.writeInLogs(msg) },
    r: (msg) => { console.error(chalk.red(msg)); fm.writeInLogs(msg) },
    w: (msg) => { console.info(chalk.white(msg)); fm.writeInLogs(msg) },
    raw: chalk, // au cas où tu veux accéder à chalk directement
};



// Annonce du chargement
if(debug)console.info("Script log-manager chargé.");