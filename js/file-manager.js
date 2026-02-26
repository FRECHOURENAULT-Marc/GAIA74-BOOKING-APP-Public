import fs from 'fs';
import fsp from 'fs/promises';
import multer from 'multer';
import * as sutils from './server-utils.js';
import * as utils from '../public/js/utils.js';
import { log } from './log-manager.js';
import { checkKitchenKey, checkTenantKey } from './server.js';
import * as cst from './const.js';
import * as rw from './read-write.js'
let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

// Annonce du chargement côté serveur
if(debug)console.info("Chargement du script file-manager...");

/* ---------------------------
// Fonctions serveur relatives aux fichiers
--------------------------- */

/**
 * Réécrire le contenu d'un fichier à partir d'un objet Json
 * @param {string} path chemin vers le fichier à réécrire
 * @param {[] | {}} data données json à écrire
 * @returns {Promise<boolean>} true si l'opération réussi false si non
 */
export async function writeInFile(path, data) {
  const result = await rw.writeInFile(path, data)
  return result
}
/**
 * Récupérer le contenu d'un fichier (formaté en json) et retourner un objet json
 * @param {string} pathToFile chemin vers le fichier à lire
 * @returns {Promise<[]> | Promise<null>} un objet json parsé si l'opération réussi, null si non
 */
export async function getFileJson(pathToFile) {
  const file = await rw.getFileJson(pathToFile)
  return file
}
/**
 * Récupérer le contenu d'un fichier et retourner ses données dans un buffer binaire
 * @param {string} pathToFile chemin vers le fichier à lire
 * @returns {Promise<buffer> | Promise<null>} un buffer si l'opération réussi, null si non
 */
export async function getFileBuffer(pathToFile) {
  const data = await rw.getFileBuffer(pathToFile)
  return data;
}
/**
 * Effacer le contenu d'un fichier en écrasant les données à une taille 0
 * @param {string} pathToFile chemin vers le fichier à lire
 */
export async function clearFile(pathToFile) {
  await fsp.truncate(pathToFile, 0, (err) => {
    if (err) {
      log.error("Problème lors de l'effacement du contenu", err);
    }
  });
}
/**
 * Supprimer un fichier
 * @param {string} pathToFile chemin vers le fichier à supprimer
 */
export function deleteFile(pathToFile) {
  fs.unlink(pathToFile, (err) => {
    if (err) {
      log.error('Problème lors de la suppression du fichier', err);
    }
  });
}
/**
 * Effacer les réservations du fichier tenant-booking.json sans supprimer la structure et les résidents
 */
export async function clearTenant() {
  let tbfile = await getFileJson(cst.tenantFile);
  for (let i = 1; i < tbfile.length; i++) {
    let booking = tbfile[i];
    for (let oneDay of booking.Repas) {
      oneDay[0] = "";
      oneDay[1] = "";
    }
  }
  await writeInFile(cst.tenantFile, tbfile)
}
/**
 * Écrire du texte supplémentaire dans le fichier logs.txt
 * @param {string} content string à écrire dans les logs
 */
export function writeInLogs(content) {
  const result = rw.writeInLogs(content)
  return result
}
/**
 * Initialiser les fichiers de réservations vides pour éviter des erreurs de lecture
 */
export async function initAllBookingJson() {
  if (!await getFileJson(cst.bookingFile))
    await initBookingFile()
  if (!await getFileJson(cst.tenantFile))
    await initTenantBookingFile()
}
/**
 * Initialiser le fichier tmp-mails.json (pour permettre sa lecture et utilisation en json)
 */
export async function initTmpMails() {
  log.info("Initialisation du fichier tmp-mails.json avec les valeurs par défaut...");
  const firstBookingTmp = [
    { "Email": "first@setup", "Id": "00000000000000000000" }
  ];
  await writeInFile(cst.tmpMailsFile, firstBookingTmp);
}
/**
 * Initialiser le fichier booking.json (pour permettre sa lecture et utilisation en json)
 */
export async function initBookingFile() {
  log.info("Initialisation du fichier booking.json avec les valeurs par défaut...");
  const firstBooking = [
    { "Email": "first@setup", "Id": "00000000000000000000", "Repas": [["", ""], ["", ""], ["", ""], ["", ""], ["", ""], ["", ""], ["", ""]] }
  ];
  await writeInFile(cst.bookingFile, firstBooking);
}
/**
 * Initialiser le fichier pre-booking.json (pour permettre sa lecture et utilisation en json)
 */
export async function initPreBookingFile() {
  log.info("Initialisation du fichier pre-booking.json avec les valeurs par défaut...");
  const firstBooking = [
    { "Email": "first@setup", "Id": "00000000000000000000", "Repas": [["", ""], ["", ""], ["", ""], ["", ""], ["", ""], ["", ""], ["", ""]] }
  ];
  await writeInFile(cst.preBookingFile, firstBooking);
}
/**
 * Initialiser le fichier tenant-booking.json (pour permettre sa lecture et utilisation en json)
 */
export async function initTenantBookingFile() {
  log.info("Initialisation du fichier tenant-booking avec les valeurs par défaut...");
  const firstBooking = [
    {
      "Nom": "first",
      "Prenom": "setup",
      "Site": -1,
      "Repas": [
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ]
      ]
    }
  ]
  await writeInFile(cst.tenantFile, firstBooking);
}
/**
 * Initialiser le fichier pre-tenant-booking.json (pour permettre sa lecture et utilisation en json)
 */
export async function initPreTenantBookingFile() {
  log.info("Initialisation du fichier pre-tenant-booking.json avec les valeurs par défaut...");
  const firstBooking = [
    {
      "Nom": "first",
      "Prenom": "setup",
      "Site": -1,
      "Repas": [
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ],
        [
          "",
          ""
        ]
      ]
    }
  ]
  await writeInFile(cst.preTenantFile, firstBooking);
}
/**
 * Initialiser le fichier billing.json (pour permettre sa lecture et utilisation en json)
 */
export async function initBillingFile() {
  log.info("Initialisation du fichier billing.json avec les valeurs par défaut...");
  const data = {
    "first@setup": 0
  }
  await writeInFile(cst.billingFile, data);
}
/**
 * Initialiser le fichier menu-list.json à partir des infos stockées dans planning.xlsx (pour permettre sa lecture et utilisation en json)
 * @param {number} cycles nombre de cycles à effectuer
 * @returns {Promise<boolean>} true si l'opération réussit, false si non
 */
export async function initMenuList(cycles) {
  log.info("Initialisation du fichier menu-list.json avec les valeurs par défaut...");
  let file = await getFileJson(cst.menuListFile);
  file[0] = {
    "Beginning": "",
    "actual-menu": 1,
    "actual-cycle": 0,
    "cycles": cycles
  }
  const date = new Date();
  if (date.getDay() === 0)
    date.setDate(date.getDate() - 7);
  else
    date.setDate(date.getDate() - date.getDay() + 1);

  file[0]["Beginning"] = utils.dateToString(date);
  await writeInFile(cst.menuListFile, file);

  log.info("Transfert des données de planning.xlsx vers menu-list.json...");
  for (let i = 0; i < 3; i++) {
    if (!await sutils.menuXlsxToMenuList(file, i)) {
      log.warn("Structure du fichier excel invalide.")
      return false;
    }

  }
  sutils.refreshActualMenu(file);
  return true;
}
/**
 * Initialiser le fichier scan-logs.json (pour permettre sa lecture et utilisation en json)
 */
export async function initScanLog() {
  log.info("Initialisation du fichier scan-logs.json avec les valeurs par défaut...");
  const first = [{
    "first@setup": []
  }]
  await writeInFile(cst.scanLog, first);
}
/**
 * Initialiser le fichier booking-per-menu.json (pour permettre sa lecture et utilisation en json)
 */
export async function initStatsBookingPerMenu() {
  log.info("Initialisation du fichier booking-per-menu.json avec les valeurs par défaut...");
  const first = []
  await writeInFile(cst.statsBookingPerMenu, first);
}
/**
 * Initialiser le fichier booking-per-menu.json (pour permettre sa lecture et utilisation en json)
 */
export async function initStatsBookingAverage() {
  log.info("Initialisation du fichier booking-per-menu-average.json avec les valeurs par défaut...");
  const first = []
  await writeInFile(cst.statsBookingAverage, first);
}
/**
 * Initialiser le fichier booking-usage-per-menu.json (pour permettre sa lecture et utilisation en json)
 */
export async function initStatsUsagePerMenu() {
  log.info("Initialisation du fichier booking-usage-per-menu.json avec les valeurs par défaut...");
  const first = []
  await writeInFile(cst.statsUsagePerMenu, first);
}
/**
 * Vérifier si booking-per-menu.json est vide pour un certain menu à un certain jour
 * @param {[]} sbfile données extraites de booking-per-menu.json
 * @param {number} menuID id du menu à cibler (de 0 à 2)
 * @param {number} day journée du menu à cibler (de 0 à 6)
 * @returns true si 
 */
// export function statsBookingIsEmpty(sbfile, menuID = null, day = null) {
//   if (typeof menuID === "number") {
//     if (Array.isArray(sbfile[menuID])) {

//       if(typeof day === "number") {
//         const dayStats = sbfile[menuID][day]
//         if (!dayStats || ((!dayStats[0]) && (!dayStats[1])))
//           return false
//         return true
//       }

//       for (let j = 0; j < 7; j++) {
//         const dayStats = sbfile[menuID][j]
//         if (!dayStats)
//           continue
//         if ((!dayStats[0]) && (!dayStats[1]))
//           continue
//         return true
//       }
//       return false
//     }
//   }


//   for (let i = 0; i < 3; i++) {
//     const menuStats = sbfile[i]
//     if (!menuStats)
//       continue
//     for (let j = 0; j < 7; j++) {
//       const dayStats = menuStats[j]
//       if (!dayStats)
//         continue
//       if ((!dayStats[0]) && (!dayStats[1]))
//         continue
//       return true
//     }
//   }
//   return false
// }
/* ---------------------------
// Paramètres pour l'upload et le download de fichiers
--------------------------- */
// Configurer les options de multer
const uploadDir = 'data/';
const menuListName = 'planning.xlsx';
// Paramètres de download de fichier xlsx
const planningStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, menuListName);
  }
});
const tenantBookingStorage = multer.memoryStorage();
// Paramètres d'upload de fichier xlsx
export const uploadPlanning = multer({
  storage: planningStorage,
  fileFilter: (req, file, cb) => {
    if (!file.originalname.endsWith('.xlsx')) {
      cb(new Error('Seul les fichiers .xlsx sont autorisés.'), false);
    }
    let clientKey = req.query.key;
    clientKey = sutils.sanitizeString(clientKey)
    if (!checkKitchenKey(clientKey)) {
      cb(new Error(cst.NotLoginMsg), false);
    }
    cb(null, true);
  }
});
export const uploadTenant = multer({
  storage: tenantBookingStorage,
  fileFilter: (req, file, cb) => {
    if (!file.originalname.endsWith('.xlsx')) {
      cb(new Error('Seul les fichiers .xlsx sont autorisés.'), false);
    }
    let clientKey = req.query.key;
    clientKey = sutils.sanitizeString(clientKey)
    if (!checkTenantKey(clientKey)) {
      cb(new Error(cst.NotLoginMsg), false);
    }
    cb(null, true)
  }
});


// Annonce du chargement côté serveur
if(debug)console.info("Script file-manager chargé.");
