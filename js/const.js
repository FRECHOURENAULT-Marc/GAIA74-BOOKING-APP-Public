import { fileURLToPath } from "url";
import path from "path";
import mailer from "nodemailer";
//Definir le mode de fonctionnement (.vscode/launch.json)
export let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

// Annonce de chargement
if(debug)console.info('Importation des constantes...');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
//
export const completePath = path.dirname(__dirname) + '/';
export const bookingFile = completePath + 'json/booking.json';
export const preBookingFile = completePath + "json/pre-booking.json"
export const menuFile = completePath + 'json/menu.json';
export const tmpMailsFile = completePath + 'json/tmp-mails.json';
export const mailsFile = completePath + 'json/mails.json';
export const menuListFile = completePath + 'json/menu-list.json';
export const serverInfosFile = completePath + 'json/server-infos.json';
export const billingFile = completePath + 'json/billing.json';
export const tenantFile = completePath + 'json/tenant-booking.json';
export const preTenantFile = completePath + 'json/pre-tenant-booking.json';
export const scanLog = completePath + 'json/scan-logs.json';
export const logFile = completePath + 'data/logs.txt';
export const statsBookingPerMenu = completePath + "stats/booking-per-menu.json"
export const statsUsagePerMenu = completePath + "stats/booking-usage-per-menu.json"
export const statsBookingAverage = completePath + "stats/booking-per-menu-average.json"
export const planningBackup = completePath + 'data/backup-planning.xlsx';
export const tenantBackup = completePath + 'data/backup-tenant.xlsx';
export const menuPlanning = completePath + 'data/planning.xlsx';
//
export const prv_fileManagerJs = completePath + 'js/file-manager.js';
export const prv_launchSettingsJs = completePath + 'js/launch-settings.js';
export const prv_emailManagerJs = completePath + 'js/email-manager.js';
//
export const utilsJs = completePath + 'public/js/utils.js';
export const indexJs = completePath + 'public/js/index.js';
export const manageJs = completePath + 'public/js/manage.js';
export const tenantPage = completePath + 'public/pages/manage-tenant.html';
export const editJs = completePath + 'public/js/edit.js';
export const indexPage = completePath + 'public/pages/index.html';
export const manageBookingPage = completePath + 'public/pages/manage-booking.html';
export const editBookingPage = completePath + 'public/pages/edit-booking.html';
export const adminPage = completePath + 'public/pages/admin.html';
export const testPage = completePath + 'public/pages/test.html';
export const MENUS_PAGE = completePath + "public/pages/menus.html"
export const INTERFACES_PAGE = completePath + "public/pages/interfaces.html"
export const notFoundPage = completePath + 'public/pages/404.html';
//
import * as fm from './file-manager.js';
//
const srvFile = await fm.getFileJson(serverInfosFile)
export const mailSender = srvFile["mailSender"];
export const mailPass = srvFile["mailPass"];
export let billingReceiver = srvFile["billingReceiver"];
export let kitchenReceiver = srvFile["kitchenReceiver"];
export const serverPort = srvFile["serverPort"];
export const serverIP = srvFile["serverIP"]; //192.168.50.75
export const serverURL = srvFile["serverPublicURL"];
export let adminKey = srvFile["admin"];
export let kitchenKey = srvFile["kitchen"];
export let removeSites = srvFile["sitesToRemove"];
export let siteKeys = []
export let siteNames = []
await setupSites()
//
export const limitHourBooking = 9; //9
export const limitPassHours = [11, 13, 19, 21]; //11 13 19 21
export const transporter = mailer.createTransport({
  service: 'gmail',
  auth: {
    user: mailSender,
    pass: mailPass
  }
});
export const scanRequest = `${serverURL}/remove-one-booking?ID=`;
export const NotLoginMsg = `Vous n'êtes pas connecté.\nConnectez-vous à l'aide de la clé.`;

/**
 * Initialiser les tableaux des variables relatives aux sites d'hébergement (siteKeys et siteNames)
 */
async function initSites() {
  //Suppression des tableaux si déjà existant
  if (siteNames.length > 0) {
    siteNames = []
    siteKeys = []
  }
  //Remplissage des tableaux
  let i = 0;
  for (const key in srvFile) {
    if (key.includes("site" + i + "Key")) {
      siteKeys.push(srvFile[key])
    }
    if (key.includes("site" + i + "Name")) {
      siteNames.push(srvFile[key])
      i++
    }
  }
}
/**
 * Retirer les sites placés dans la liste de suppression (sifile["sitesToRemove"])
 */
async function RemoveSites() {
  const sifile = await fm.getFileJson(serverInfosFile)
  let toDelete = []
  //Définition des clés à supprimer
  for (let i = 0; i < removeSites.length; i++) {
    toDelete.push("site" + removeSites[i] + "Key")
    toDelete.push("site" + removeSites[i] + "Name")
    sifile["sitesToRemove"].shift()
  }
  //Suppression des clés
  for (const key of toDelete) {
    delete sifile[key];
  }

  let tmpKey = []
  let tmpName = []
  //Réécriture des clés pour des noms cohérents
  //Suppression dans l'ancien objet et sauvegardes des éléments
  for (const key in sifile) {
    if (key.includes("site") && key.includes("Key")) {
      tmpKey.push(sifile[key])
      delete sifile[key]
    }
    if (key.includes("site") && key.includes("Name")) {
      tmpName.push(sifile[key])
      delete sifile[key]
    }
  }
  let result = {}
  //Transfert des éléments vers un nouvel objet résultat réorganisé
  for (const key in sifile) {
    result[key] = sifile[key]
    if (key === "kitchen") {
      for (let i = 0; i < tmpName.length; i++) {
        result["site" + i + "Key"] = tmpKey[i]
        result["site" + i + "Name"] = tmpName[i]
      }
    }
  }
  //Écriture dans le fichier avant le setup
  await fm.writeInFile(serverInfosFile, result)
}
/**
 * Nettoyer et Initialiser les valeurs des tableaux relatifs aux sites d'hébergement (siteKeys et siteNames)
 */
export async function setupSites() {
  await RemoveSites()
  await initSites()
}
/**
 * Changer la valeur d'une variable (cst.) en mémoire et dans le fichier server-infos.json
 * @param {string} name nom de la variable permettant de l'identifier
 * @param {string | number | [] | {}} value nouvelle valeur de la variable à mettre en mémoire et écrire dans server-infos.json
 */
export function changeVar(name, value) {
  switch (name) {
    case "adminKey":
      adminKey = value
      break;
    case "kitchenKey":
      kitchenKey = value
      break;
    case "kitchenReceiver":
      kitchenReceiver = value
      break;
    case "billingRecveiver":
      billingReceiver = value
      break;
    default:
      console.error("Aucune variable trouvée avec le nom: " + name)
      break;
  }
}

// Annonce de chargement
if(debug)console.info('Constantes importées.')

