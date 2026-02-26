import xlsx from 'xlsx';
import * as fm from './file-manager.js';
import * as utils from '../public/js/utils.js';
import * as cst from './const.js';
import * as em from './email-manager.js'
import { log } from './log-manager.js';
let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

// Annonce du chargement
if (debug) console.info("Chargement du script server-utils...");

/** Nettoyer une entrée utilisateur des caractères dangeureux
 *
 * @param {string} input string à nettoyer
 * @returns une string nettoyée si l'opération réussit, null si non
 */
export function sanitizeString(input) {
  if (typeof input !== 'string')
    return null;

  // Liste des caractères à supprimer (XSS, SQL, shell injection, etc.)
  const dangerousChars = /[<>"'`&;|$%*#(){}\[\]=^~?!:+,]/g;

  // Supprime les caractères dangereux
  const sanitized = input.replace(dangerousChars, '');

  // Limite à 100 caractères
  return sanitized.slice(0, 100);
}
/** Générer un json des réservations résidentes d'un site
 * @param {[]} jsonData données des réservations résidentes d'un seul site (extraites de tenant-booking.json)
 * @returns récapitulatif des réservations, formaté pour xlsx
 */
export function tenantForXlsx(jsonData) {
  let bookingTab = [];
  const date = new Date();
  let day;
  if (date.getDay() === 0)
    day = 6;
  else
    day = date.getDay() - 1;

  for (const booking of jsonData) {
    let lunch = "";
    let dinner = "";
    if (booking.Repas[day][0] !== "")
      lunch = booking.Repas[day][0];
    if (booking.Repas[day][1] !== "")
      dinner = booking.Repas[day][1];

    bookingTab.push({
      "Nom": booking.Nom,
      "Prenom": booking.Prenom,
      "Midi": lunch,
      "Soir": dinner
    })
  }
  return bookingTab;
}
/** Générer un json qui fait un résumé des réservations résidentes et salariés/externes
 * @param {[]} tbfile données extraites de tenant-booking.json
 * @param {[]} bofile données extraites de booking.json
 * @returns récapitulatif de toutes les réservations, formaté pour xlsx (tableau avec 1 objet)
 */
export function summaryAllBookingForXlsx(tbfile, bofile) {
  let bookingInfos = [{
    "Residents uniques": 0,
    "Externes uniques": 0,
    "Midi": 0,
    "Soir": 0,
    "Plat A": 0,
    "Plat B": 0
  }];
  const date = new Date();
  let day;
  if (date.getDay() === 0)
    day = 6;
  else
    day = date.getDay() - 1;

  bookingInfos[0]["Plat A"] = countBookingForMenu(bofile, tbfile, "A", day)
  bookingInfos[0]["Plat B"] = countBookingForMenu(bofile, tbfile, "B", day)

  const filetab = [tbfile, bofile]
  const namesTab = ["Residents uniques", "Externes uniques"]
  for (let i = 0; i < 2; i++) {
    for (const booking of filetab[i]) {
      if (booking.Repas[day][0] || booking.Repas[day][1])
        bookingInfos[0][namesTab[i]]++;
      if (booking.Repas[day][0])
        bookingInfos[0]["Midi"]++;
      if (booking.Repas[day][1])
        bookingInfos[0]["Soir"]++;
    }
  }
  return bookingInfos;
}
/** Créer tableau d'objets json des réservations résidentes, il est formatté pour xlsx 
 * @param {[]} tbfile données extraites de tenant-booking.json
 */
export async function getAllTenantBookingForXlsx(tbfile) {
  let siteTenantTab = [];
  for (const siteKey of cst.siteKeys) {
    siteTenantTab.push(await getTenantBookingForSite(tbfile, siteKey));
  }

  let xlsxAttachmentTab = [];
  for (const siteTenantJson of siteTenantTab) {
    const formattedJsonForXlsx = tenantForXlsx(siteTenantJson);
    xlsxAttachmentTab.push(jsonToXlsx(formattedJsonForXlsx));
  }
  return xlsxAttachmentTab;
}
/** Convertir un tableau en workbook xlsx
 * @param {[]} data tableau à convertir
 * @returns données après conversion en workbook xlsx
 */
export function jsonToXlsx(data) {

  // 1. Convertir le JSON en une feuille Excel
  const worksheet = xlsx.utils.json_to_sheet(data);

  // 2. Créer un nouveau classeur (workbook)
  const workbook = xlsx.utils.book_new();

  // 3. Ajouter la feuille (worksheet) au classeur
  xlsx.utils.book_append_sheet(workbook, worksheet, "Page 1");
  return workbook;
}
/** Convertir un tableau en workbook xlsx
 * @param {[]} data tableau à convertir
 * @returns {[] | null} données après conversion en workbook xlsx (null si conversion échoue)
 */
export function xlsxToJson(data) {
  try {
    // Lire le fichier Excel depuis le buffer en utilisant xlsx
    const workbook = xlsx.read(data, { type: 'buffer' })

    // Accéder à la première feuille du fichier
    const sheetName = workbook.SheetNames[0]
    const sheet = workbook.Sheets[sheetName]

    // Convertir la feuille Excel en JSON
    const jsonData = xlsx.utils.sheet_to_json(sheet)

    log.info("Données extraites d'un fichier Excel.")
    return jsonData;
  } catch (error) {
    log.error("Erreur lors du traitement d'un fichier Excel", error)
    return null
  }
}
/** Vérifier la variable contenant les données extraites de menu-list.json
 * @param {[]} mlfile données extraites de menu-list.json
 * @returns true si la structure est correcte, false si non
 */
export function integrityOfMenuList(mlfile) {
  if (!mlfile) {
    log.error('Le fichier menu-list.json est falsy', mlfile)
    return false
  }
  if (!mlfile[0]) {
    log.error('Le fichier menu-list.json ne contient pas les informations générales', mlfile[0])
    return false
  }
  if (!mlfile[0]["actual-menu"] || !mlfile[0]["cycles"] ||
    (!mlfile[0]["actual-cycle"] && mlfile[0]["actual-cycle"] !== 0)) {
    log.error(
      'Le fichier menu-list.json ne contient pas une ou plusieurs informations générales',
      "actual-menu :" + mlfile[0]["actual-menu"] +
      "actual-cycle :" + mlfile[0]["actual-cycle"] +
      "cycles :" + mlfile[0]["cycles"])
    return false;
  }
  return true;
}
/** Lecture des données du fichier planning.xlsx stockées pour transposer les infos d'un menu dans menu-list.json
 * @param {[]} mlfile données extraites de menu-list.json
 * @param {number} menuId id de la feuille du menu dans planning.xlsx
 * @returns {Promise<boolean>} true si l'opération réussit, false si non
 */
export async function menuXlsxToMenuList(mlfile, menuId) {
  // Lire le fichier Excel
  const workbook = xlsx.readFile(cst.menuPlanning)
  // Obtenir le nom de la "menuId" feuille
  const firstSheetName = workbook.SheetNames[menuId]
  // Récupérer la feuille
  const worksheet = workbook.Sheets[firstSheetName]
  // Convertir la feuille en JSON
  const data = xlsx.utils.sheet_to_json(worksheet, {
    //header: 1,      // Si tu veux un tableau brut (sans objets) → [["Nom", "Âge", ...], ["Alice", 25, ...]]
    //defval: "",     // Valeur par défaut si une cellule est vide
    range: 6        // Commence à la ligne x+1
  });

  let starterA = [];
  let mainA = [];
  let dessertA = [];
  //Vérifications
  if (!data[2]) {
    log.error("Données extraites du worksheet en json non utilisables", data)
    return false
  }
  if (!(typeof data[2] === "object")) {
    log.error("Données extraites du worksheet en json pas du bon type", typeof data[2])
    return false;
  }
  if (!Object.entries(data[2])[1][0] || !Object.entries(data[2])[1][1] || !Object.entries(data[5])[1][1]
    || !Object.entries(data[1])[0][1] || !Object.entries(data[4])[0][1] || !Object.entries(data[7])[0][1]) {
    log.error("Planning.xlsx convertit en json ne contient pas toutes les données nécessaires")
    return false;
  }

  for (let i = 1; i < 8; i++) {
    starterA.push(Object.entries(data[2])[i][0]);
    mainA.push(Object.entries(data[2])[i][1]);
    dessertA.push(Object.entries(data[5])[i][1]);
  }
  //console.log(starterA, mainA, dessertA);
  let starterB = [];
  let mainB = [];
  let dessertB = [];
  for (let i = 0; i < 7; i++) {
    starterB.push(Object.entries(data[1])[i][1]);
    mainB.push(Object.entries(data[4])[i][1]);
    dessertB.push(Object.entries(data[7])[i][1]);
  }
  //console.log(starterB, mainB, dessertB);
  const date = new Date();
  if (date.getDay() === 0)
    date.setDate(date.getDate() - 7);
  else
    date.setDate(date.getDate() - date.getDay() + 1);

  date.setDate(date.getDate() + 7 * menuId)

  let menu = { "Start": `${utils.dateToString(date)}` };
  for (let day = 0; day < 7; day++) {
    const menuA = {
      "starter": starterA[day],
      "main": mainA[day],
      "dessert": dessertA[day]
    }
    menu[`A${day}`] = menuA;
    const menuB = {
      "starter": starterB[day],
      "main": mainB[day],
      "dessert": dessertB[day]
    }
    menu[`B${day}`] = menuB;
  }
  //console.log(menu)
  mlfile[menuId + 1] = menu;
  await fm.writeInFile(cst.menuListFile, mlfile);
  return true;
}
/** Récupérer l'index d'un site d'hébergement à partir de la clé associée
 * @param {string} siteKey clé du site dans servers-info.json
 * @returns {number | null} index du site ou null si la clé donnée n'existe pas
 */
export function getSiteIndexById(siteKey) {
  for (let i = 0; i < cst.siteKeys.length; i++) {
    if (cst.siteKeys[i] === siteKey)
      return i
  }
  log.warn("Aucun site trouvé avec cette clé de site", siteKey)
  return null
}
/** Récupérer les réservations résidentes d'un site d'hébergement à partir de sa clé
 * @param {[]} tbfile données extraites de tenant-booking.json
 * @param {string} siteKey clé du site dans servers-info.json
 * @returns {Promise<[]>} tableau des réservations d'un site
 */
export async function getTenantBookingForSite(tbfile, siteKey) {
  const siteIndex = getSiteIndexById(siteKey);
  let bookingSite = [];
  for (const booking of tbfile) {
    if (booking.Site === siteIndex) {
      bookingSite.push(booking);
    }
  }
  return bookingSite;
}
/** Remettre le fichier menu-list.json à son état initial et mettre le premier menu (date réinitialisée) comme l'actuel
 * @param {[]} mlfile données extraites de menu-list.json
 * @returns true si l'opération réussie, false si non
 */
export async function resetMenuList(mlfile) {
  if (!integrityOfMenuList(mlfile)) {
    log.error('Problème avec la structure du fichier menu-list.json')
    return false;
  }

  mlfile[0]["actual-menu"] = 1;
  mlfile[0]["actual-cycle"] = 0;
  const date = utils.stringToDate(mlfile[0]["Beginning"]);
  for (let i = 1; i < mlfile.length; i++) {
    mlfile[i]["Start"] = utils.dateToString(date);
    date.setDate(date.getDate() + 7);
  }

  await fm.writeInFile(cst.menuFile, mlfile[1]);
  await fm.writeInFile(cst.menuListFile, mlfile);
  return true;
}
/** Mettre le menu (à partir d'actual-menu de menu-list.json) comme l'actuel
 * @param {[]} mlfile données extraites de menu-list.json
 * @returns true si l'opération réussie, false si non
 */
export async function refreshActualMenu(mlfile) {
  if (!integrityOfMenuList(mlfile)) {
    log.error('Problème avec la structure du fichier menu-list.json')
    return false;
  }

  let actualMenuId = mlfile[0]["actual-menu"];
  await fm.writeInFile(cst.menuFile, mlfile[actualMenuId]);
  return true;
}
/** Créer un jeton mail dans le fichier billing.json
 * @param {{}} bifile données extraites de billing.json
 * @param {string} token jeton personne à créer
 */
export async function createABilling(bifile, token) {
  if (!bifile) {
    log.warn('Le fichier billing est falsy, initilisation avec la valeur par défaut', bifile);
    await fm.initBillingFile();
  }
  if (!token) {
    log.error('Le jeton (SiteID+"Nom"+"Prenom" ou mail) envoyé est falsy', token);
    return;
  }

  bifile[token] = 0;
  await fm.writeInFile(cst.billingFile, bifile);
}
/** Ajouter un nombre de réservations prises à billing.json
 * @param {{}} bifile données extraites de billing.json
 * @param {string} token jeton de la personne à trouver
 * @param {number} number nombre de réservations à ajouter
 */
export async function addToBilling(bifile, token, number) {
  if (!bifile) {
    log.warn('Le fichier billing est falsy, initilisation avec la valeur par défaut', bifile);
    await fm.initBillingFile();
  }
  if (!token) {
    log.error('Le jeton (SiteID+"Nom"+"Prenom" ou mail) envoyé est falsy', token);
    return;
  }
  if (!(token in bifile)) {
    log.warn('Le fichier billing ne contient pas le jeton (SiteID+"Nom"+"Prenom" ou mail) demandé, création du nouveau jeton.', token);
    await createABilling(bifile, token);
  }
  if (!Number.isInteger(number)) {
    log.error(`Le paramètre number ne correspond pas au type Integer primitif`, typeof number);
    return;
  }
  if (number == 0) {
    log.warn(`Le paramètre number est considéré comme égal à 0 (aucune incrémentation du billing)`, number);
    return;
  }
  bifile[token] += number;
  await fm.writeInFile(cst.billingFile, bifile);
}
/** Passer au menu suivant de menu-list.json dans menu.json
 * @param {[]} mlfile données extraites de menu-list.json
 * @returns true si l'opération réussie, false si non
 */
export async function nextMenuInList(mlfile) {
  if (!integrityOfMenuList(mlfile)) {
    log.error('Problème avec la structure du fichier menu-list.json')
    return false;
  }

  let actualMenuId = mlfile[0]["actual-menu"];
  let date = utils.stringToDate(mlfile[actualMenuId]["Start"]);
  date.setDate(date.getDate() + 21);
  mlfile[actualMenuId]["Start"] = utils.dateToString(date);

  actualMenuId++;
  if (actualMenuId > 3) {
    actualMenuId = 1;
    mlfile[0]["actual-cycle"]++;
  }
  mlfile[0]["actual-menu"] = actualMenuId;

  await fm.writeInFile(cst.menuFile, mlfile[actualMenuId]);
  await fm.writeInFile(cst.menuListFile, mlfile);
  return true;
}
/** Compter le nombre de salariés/externes ayant pris au moins une réservation cette semaine
 * @param {[]} bofile données extraites de booking.json
 * @returns nombre de salariés/externes si l'opération réussie, null si l'opération échoue
 */
export function countBooking(bofile) {
  if (!bofile) {
    log.error('Le fichier booking.json est falsy', bofile);
    return null;
  }

  const len = Object.keys(bofile).length;
  if (!Number.isInteger(len)) {
    log.error('Nombre de clés de booking.json incorrect.')
    return null;
  }

  return len;
}
/** Créer un tableau d'attachment contenant des buffer xlsx, pour les envoyer en pièces jointes par mail
 * @param {xlsx.workbook[]} workbookTab tableau de workbook xlsx
 * @returns {{ filename: string; content: buffer; contentType: string;}[]} tableau d'attachment pour node-mailer
 */
export function createXlsxTab(workbookTab) {
  let bufferTab = [];
  for (const oneAttachment of workbookTab) {
    bufferTab.push(xlsx.write(oneAttachment, { type: "buffer", bookType: "xlsx" }));
  }
  let attachmentTab = []
  let index = 0;
  for (const buffer of bufferTab) {
    let fileName;
    if (cst.siteNames[index])
      fileName = cst.siteNames[index] + "_";
    else
      fileName = "";
    const tmp = {
      filename: fileName + "Recap-réservations.xlsx",
      content: buffer,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }
    attachmentTab.push(tmp);
    index++;
  }
  return attachmentTab;
}
/** Obtenir l'index de la réservation dans le tableau des données de booking.json
 * @param {[]} bofile données extraites de booking.json
 * @param {string} userMail mail associé à la réservation voulue
 * @returns {number | null} l'index de l'objet réservation dans booking.json si l'opération réussi , null si non
 */
export function getBookingIndexByEmail(bofile, userMail) {
  if (!bofile) {
    log.error('Erreur le fichier booking.json est falsy', bofile);
    return null;
  }
  for (let i = 1; i < countBooking(bofile); i++) {
    if (bofile[i].Email === userMail) {
      return i;
    }
  }
  log.error('Erreur aucun mail correspondant trouvé dans le fichier booking.json', userMail);
  return null;
}
/** Retourner le tableau de l'historique des scans effectué à l'instant de l'appel
 * @param {[]} bofile données extraites de booking.json
 * @param {[]} sl_file données extraites de scan-logs.json
 * @param {string} email email à trouver dans scan-logs.json
 * @returns {[[]]} une liste de tableau (un tableau de 2 éléments (midi/soir) par jour)
 */
export function getScanLogByEmail(sl_file, email) {
  if (!sl_file) {
    log.error("Le fichier scan-logs.json est falsy", sl_file)
    return 'fileERROR'
  } if (!email) {
    log.error("L'email donné est falsy", email)
    return 'mailERROR'
  }

  for (let obj of sl_file) {
    // Si l'adresse e-mail existe dans l'objet, on retourne le tableau associé
    if (obj[email]) {
      return obj[email];
    }
  }

  log.error("Le mail donné ne possède pas de jeton dans scan-logs.json", email)
  return 'mailNotFoundERROR'
}
/** Compter le nombre de repas réservés dans tenant-booking.json
 * @param {[]} tbfile données extraites de tenant-booking.json
 * @returns {number} nombre de clés dans tenant-booking.json si l'opération réussit, null si non
 */
export function countTenant(tbfile) {
  if (!tbfile) {
    log.error('Le fichier tenant-booking.json est falsy', tbfile);
    return null;
  }
  const len = Object.keys(tbfile).length;
  if (!Number.isInteger(len)) {
    log.error('Nombre de clés de tenant-booking.json incorrect', len)
    return null;
  }
  return len;
}
/** Obtenir le plat principal d'un menu spécifique (ex "A2" avec mealType = "A" et mealDay = 2) dans le fichier menu.json
 * @param {[]} m_file données extraites de menu.json
 * @param {string} mealType type du menu à rechercher (Menu "A" ou Menu "B")
 * @param {number} mealDay jour du menu à rechercher (de 0 à 6)
 * @returns {string | null} description de plat principal si l'opération réussit, null si non
 */
export function getTypeOfMenu(m_file, mealType, mealDay) {
  if (!(typeof mealType === 'string')) {
    log.error(`Le paramètre de la fonction n'est pas de type string primitive`, mealType)
    return null;
  }
  if (!Number.isInteger(mealDay)) {
    log.error(`Le paramètre de la fonction n'est pas de type integer primitif`, mealDay);
    return null;
  }
  if (!m_file) {
    log.error('Le fichier des menus est falsy', m_file);
    return null;
  }

  const main = m_file[`${mealType}${mealDay}`]["main"];
  if (!main) {
    log.error('Erreur lors de la récupération du plat', main);
    return null
  }
  return main;
}
/** Obtenir la première journée de la semaine (par rapport au menu chargé pour celle ci), (optionnel) avec un décalage de dayToAdd jours dans le futur
 * @param {[]} m_file données extraites de menu.json
 * @param {number} dayToAdd jours à ajouter au premier jour de la semaine
 * @returns {Date | null}  objet date fixé au premier jour de la semaine si l'opération réussit, null si non
 */
export function getWeekStart(m_file, dayToAdd = 0) {
  if (!Number.isInteger(dayToAdd)) {
    log.error(`Erreur le paramètre de la fonction n'est pas de type integer`, dayToAdd);
    return null;
  } if (!m_file) {
    log.error('Erreur le fichier des menus est falsy', m_file);
    return null;
  } if (!m_file["Start"]) {
    log.error('Erreur le fichier des menus ne contient pas la date de début', m_file["Start"])
    return null;
  }
  const date = utils.stringToDate(m_file["Start"])
  if (!date) {
    log.error('Erreur le fichier des menus ne contient pas la date au bon format (YYYY/MM/DD)', m_file["Start"])
    return null;
  }

  date.setDate(date.getDate() + dayToAdd);
  return date;
}
/** Obtenir le nombre de réservations pour un repas (ex "A2" avec mealType = "A" et mealDay = 2)
 * @param {[]} bofile données extraites de booking.json
 * @param {[]} tbfile données extraites de tenant-booking.json
 * @param {string} mealType type du menu à rechercher (Menu "A" ou Menu "B")
 * @param {number} mealDay jour du menu à rechercher (de 0 à 6)
 * @param {string} moment "lunch" ou "dinner", soit toute la journée si rien n'est envoyé
 * @returns {number | null} nombre de réservations pour un repas cible si l'opération réussit, null si non
 */
export function countBookingForMenu(bofile, tbfile, mealType, mealDay, moment = "none") {
  if (!bofile) {
    log.error('Le fichier booking.json est falsy', bofile);
    return null;
  } if (!tbfile) {
    log.error('Le fichier tenant-booking.json est falsy', tbfile);
    return null;
  } if (!(typeof mealType === 'string')) {
    log.error(`Le paramètre de la fonction n'est pas de type string primitive`, mealType);
    return null;
  } if (!Number.isInteger(mealDay)) {
    log.error(`Le paramètre de la fonction n'est pas de type integer primitif`, mealDay);
    return null;
  }

  let startMoment = 0;
  let endMoment = 2;
  if (moment === "lunch") {
    endMoment = 1
  }
  if (moment === "dinner") {
    startMoment = 1;
  }

  const bookingCount = countBooking(bofile);
  let meals = 0;
  for (let i = 0; i < bookingCount; i++) {
    for (let j = startMoment; j < endMoment; j++) {
      if (bofile[i].Repas[mealDay][j] === mealType)
        meals++;
    }
  }
  const tenantCount = countTenant(tbfile);
  for (let i = 0; i < tenantCount; i++) {
    for (let j = startMoment; j < endMoment; j++) {
      if (tbfile[i].Repas[mealDay][j] === mealType)
        meals++;
    }
  }
  return meals;
}
/** Obtenir le nombre de pre-réservations pour un repas (ex "A2" avec mealType = "A" et mealDay = 2)
 * @param {[]} pbfile données extraites de pre-booking.json
 * @param {[]} ptfile données extraites de pre-tenant-booking.json
 * @param {string} mealType type du menu à rechercher (Menu "A" ou Menu "B")
 * @param {number} mealDay jour du menu à rechercher (de 0 à 6)
 * @returns {number | null} nombre de réservations pour un repas cible si l'opération réussit, null si non
 */
export function countPreBookingForMenu(pbfile, ptfile, mealType, mealDay) {
  if (!pbfile) {
    log.error('Le fichier pre-booking.json est falsy', pbfile);
    return null;
  } if (!ptfile) {
    log.error('Le fichier pre-tenant-booking.json est falsy', ptfile);
    return null;
  } if (!(typeof mealType === 'string')) {
    log.error(`Le paramètre de la fonction n'est pas de type string primitive`, mealType);
    return null;
  } if (!Number.isInteger(mealDay)) {
    log.error(`Le paramètre de la fonction n'est pas de type integer primitif`, mealDay);
    return null;
  }

  const bookingCount = pbfile.length;
  let meals = 0;
  for (let i = 0; i < bookingCount; i++) {
    for (let j = 0; j < 2; j++) {
      if (pbfile[i].Repas[mealDay][j] === mealType)
        meals++;
    }
  }
  const tenantCount = ptfile.length;
  for (let i = 0; i < tenantCount; i++) {
    for (let j = 0; j < 2; j++) {
      if (ptfile[i].Repas[mealDay][j] === mealType)
        meals++;
    }
  }
  return meals;
}
/** Obtenir les informations sur le cycle sous forme de liste
 * @param {[]} mlfile données extraites de menu-list.json
 * @returns {[number, number, number] | null} liste des 3 propriétés (actual-menu, actual-cycle, cycles) si l'opération réussit, null si non
 */
export function getMenusCycles(mlfile) {
  if (!integrityOfMenuList(mlfile)) {
    log.error('Problème avec la structure du fichier menu-list.json')
    return null;
  }

  const actualMenu = mlfile[0]["actual-menu"];
  const actualCycles = mlfile[0]["actual-cycle"];
  const maxCycles = mlfile[0]["cycles"];

  return [actualMenu, actualCycles, maxCycles];
}
/** Obtenir l'index d'une réservation/pré-réservation dans booking.json/pre-booking.json grâce à son identifiant
 * @param {[]} file données extraites de booking.json/pre-booking.json
 * @param {string} bookingId identifiant unique de la réservation ("Id")
 * @returns {number | null} index de la réservation avec l'identifiant correspondant si l'opération réussit, null si non
 */
export function getBookingIndexById(file, bookingId) {
  if (!file) {
    console.warn('Le fichier booking.json ou pre-booking.json est falsy', file);
    return null;
  }
  for (let i = 1; i < file.length; i++) {
    if (file[i].Id === bookingId) {
      return i;
    }
  }

  log.warn('Aucun id correspondant trouvé dans le fichier envoyé (booking.json OU pre-booking.json)', bookingId);
  return null;
}
/** Obtenir les informations d'une réservation grace à son identifiant
 * @param {[]} bofile données extraites de booking.json
 * @param {string} bookingId identifiant unique de la réservation ("Id")
 * @returns {{}} objet contanant les informations de la réservation ("Email", "Id", "Repas") si l'opération réussit, null si non
 */
export function getBookingById(bofile, bookingId) {
  if (!bofile) {
    log.warn("le fichier booking.json est falsy", bofile);
    return null;
  }
  const result = bofile.find(item => item.Id === bookingId);
  if (!result) {
    log.warn("Cet identifiant de réservation est introuvable", bookingId);
    return null;
  }
  return result;
}
/** Obtenir les informations d'une pré-réservation grace à son identifiant
 * @param {[]} pbfile données extraites de pre-booking.json
 * @param {string} bookingId identifiant unique de la pré-réservation ("Id")
 * @returns {{}} objet contanant les informations de la réservation ("Email", "Id", "Repas") si l'opération réussit, null si non
 */
export function getPreBookingById(pbfile, bookingId) {
  if (!pbfile) {
    log.error("le fichier des pre-réservations est falsy", pbfile);
    return null;
  }
  const result = pbfile.find(item => item.Id === bookingId);
  if (!result) {
    log.error("Cet identifiant de pre-réservation est introuvable", bookingId);
    return null;
  }
  return result;
}
/** Vérifier si les choix envoyés par l'utilisateur sont à prendre en compte
 * @param {[[]]} menu_choices choix envoyés par l'utilisateur
 * @returns {boolean} true si au moins un des choix de l'utilisateur est cohérent, false si non
 */
export function isChoicesNull(menu_choices) {
  for (let i = 0; i < menu_choices.length; i++) {
    for (let j = 0; j < 2; j++) {
      if (menu_choices[i][j] !== "" && menu_choices[i][j] !== "0")
        return true;
    }
  }
  log.error("Les choix de menus utilisateurs sont null", menu_choices)
  return false;
}
/** Obtenir l'index du jour de la semaine pour un tableau (0 : lundi, 6 : dimanche)
 * @param {Date | null} [dateObj=null] 
 */
export function getDay(date = null) {
  if (!date)
    date = new Date();

  let day;
  if (date.getDay() === 0)
    day = 6;
  else
    day = date.getDay() - 1;

  return day;
}
/** Vérifier si le format de la clé est correct
 * 
 * @param {string} oldkey clé avant nettoyage
 * @param {string} nkey clé finale
 * @returns {string | null} null si la clé est correcte, un message d'erreur si non
 */
export function keyFormatOk(oldkey, nkey) {
  if (oldkey !== nkey) {
    log.error("La nouvelle clé proposée est invalide. Il ne faut pas inclure de caractères spéciaux", oldkey)
    return "La nouvelle clé proposée est invalide.\nIl ne faut pas inclure de caractères spéciaux."
  }
  if (nkey.length < 10 || nkey.length > 50) {
    log.error("La nouvelle clé proposée est invalide. Il faut une clé comprise entre 10 et 50 caractères", nkey.length)
    return "La nouvelle clé proposée est invalide.\nIl faut une clé comprise entre 10 et 50 caractères."
  }
  if (cst.siteKeys.includes(nkey) || cst.adminKey === nkey || cst.kitchenKey === nkey) {
    log.error("La nouvelle clé proposée est invalide. Il faut qu'elle soit différente des clés déjà existantes")
    return "La nouvelle clé proposée est invalide.\nIl faut qu'elle soit différente des clés déjà existantes."
  }

  return null
}
/** Supprimer les réservations résidentes d'un site
 * @param {number} siteID id du site stocké dans booking.Site
 */
export async function removeTenantBooking(siteID) {
  let tbfile = await fm.getFileJson(cst.tenantFile)
  let ptfile = await fm.getFileJson(cst.preTenantFile)

  let result = []
  for (const booking of tbfile) {
    if (!(booking.Site === siteID)) {
      result.push(booking)
    }
  }
  let preResult = []
  for (const booking of ptfile) {
    if (!(booking.Site === siteID)) {
      preResult.push(booking)
    }
  }

  await fm.writeInFile(cst.tenantFile, result)
  await fm.writeInFile(cst.preTenantFile, preResult)
}
/** Changement des pre-réservations en réservations */
export async function changePreBooking() {
  let pbfile = await fm.getFileJson(cst.preBookingFile)
  let ptfile = await fm.getFileJson(cst.preTenantFile)
  await fm.writeInFile(cst.bookingFile, pbfile)
  await fm.writeInFile(cst.tenantFile, ptfile)

  await fm.clearFile(cst.preBookingFile)
  await fm.clearFile(cst.preTenantFile)
  await fm.initPreBookingFile()
  await fm.initPreTenantBookingFile()

  //MAJ du fichier scan-logs.json
  let sl_file = await fm.getFileJson(cst.scanLog);
  pbfile.shift()
  for (const booking of pbfile) {
    const email = booking.Email
    const meal = booking.Repas

    let new_scan = {};
    new_scan[email] = []
    for (let i = 0; i < 7; i++) {
      new_scan[email].push([-1, -1])
    }
    // Interprétation des choix
    for (let i = 0; i < meal.length; i++) {
      for (let j = 0; j < 2; j++) {
        if (!meal[i][j] || meal[i][j] === "0") {
          continue;
        }
        new_scan[email][i][j] = 0;
      }
    }
    sl_file.push(new_scan)
  }
  await fm.writeInFile(cst.scanLog, sl_file);
}
/** Obtenir la différence en semaine entre la semaine d'une date et la semaine actuelle
 * 
 * @param {[]} m_file données extraites de menu.json
 * @param {Date} date2 objet Date de la semaine ciblée
 * @returns 
 */
export function diffInWeek(m_file, date2) {

  const weekStart = getWeekStart(m_file)
  date2.setDate(date2.getDate() - date2.getDay() + 1)
  const weekStart2 = new Date(weekStart)
  weekStart2.setDate(weekStart2.getDate() - getDay(weekStart2) + 1)
  const diffms = date2 - weekStart2
  let diffWeek = diffms / (1000 * 3600 * 24 * 7)
  diffWeek = Math.floor(diffWeek)
  let diffActualMenu = diffWeek % 3
  return diffActualMenu
}
/** Obtenir l'ID du menu actif à une date
 * 
 * @param {[]} mlfile données extraites de menu-list.json
 * @param {[]} m_file données extraites de menu.json
 * @param {Date} date objet Date où obtenir l'ID
 * @returns 
 */
export function menuIDAtDate(mlfile, m_file, date) {

  const diffActualMenu = diffInWeek(m_file, date)
  let menuID = getMenusCycles(mlfile)[0] + diffActualMenu
  if (menuID === 4 || menuID === -2)
    menuID = 1
  if (menuID === 5 || menuID === -1)
    menuID = 2
  if (menuID === 6 || menuID === 0)
    menuID = 3
  menuID--

  return menuID
}

export async function sendQrcode(bill = true) {
  let bofile = await fm.getFileJson(cst.bookingFile);
  let bifile = await fm.getFileJson(cst.billingFile);
  const bookingCount = countBooking(bofile);
  let today = new Date().getDay();
  if (today === 0)
    today = 6;
  else
    today--;

  for (let i = 1; i < bookingCount; i++) {
    if (bofile[i].Repas[today][0] !== "" && bofile[i].Repas[today][1] !== "") {
      await em.sendBookingMail(bofile[i].Email, bofile[i].Id);
      if (bill)
        await addToBilling(bifile, bofile[i].Email, 2);
      continue
    }
    if (bofile[i].Repas[today][0] !== "" || bofile[i].Repas[today][1] !== "") {
      await em.sendBookingMail(bofile[i].Email, bofile[i].Id);
      if (bill)
        await addToBilling(bifile, bofile[i].Email, 1);
    }
  }
}

export function getScanIndex(sl_file, email) {
  for (let i = 1; i < sl_file.length; i++) {
    if (!sl_file[i][email])
      continue

    return i
  }
  log.warn("Aucun scan-log ne correspond à cet email", email)
  return -1
}

// Annonce du chargement
if (debug) console.info("Script server-utils chargé.");