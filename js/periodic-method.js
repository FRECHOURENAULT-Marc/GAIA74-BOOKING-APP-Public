import cron from 'node-cron';
import * as cst from './const.js';
import * as sutils from './server-utils.js';
import * as fm from './file-manager.js';
import * as em from './email-manager.js';
import * as stats from './stats-utils.js'
import { log } from './log-manager.js';
let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

if(debug)console.info("Chargement du script periodic-method...")

/* ---------------------------
// Fonctions périodiques
--------------------------- */

// '30 22 1 * *'
// Tous les 1er du mois envoi du récap billing par mail et reset du billing
cron.schedule('30 22 1 * *', async () => {
  const file = await fm.getFileJson(cst.billingFile);
  const objs = Object.entries(file);
  const siteNames = cst.siteNames;

  //Init du json pour xlsx
  let data = [];
  let firstLine = {}
  firstLine["Repas"] = undefined
  firstLine["Mail"] = undefined
  for (let i = 0; i < siteNames.length; i++) {
    firstLine[siteNames[i]] = undefined
  }
  data.push(firstLine);
  //Insertion des données dans le json
  for (let i = 0; i < Object.keys(file).length; i++) {
    const obj = objs[i]
    const siteIndex = Number(obj[0][0]);
    if (Number.isInteger(siteIndex)) {
      data.push({ [siteNames[siteIndex]]: obj[0].slice(1), "Repas": obj[1] });
      continue;
    }
    data.push({ "Mail": obj[0], "Repas": obj[1] });
  }

  //Envoi à l'administrateur
  em.sendBillingsMail(data);
  await fm.initBillingFile();
  log.info('Tous les 1er du mois envoi du billing.');
});
// '30 23 * * 0'
// Toutes les semaines changement de menu (parmi la menu-list), ajout du billing pour résidents et reset de booking/tenant-booking/tmp-mails/scan-log
// Passage des pré-réservations en réservations
cron.schedule('30 23 * * 0', async () => {
  let mlfile = await fm.getFileJson(cst.menuListFile);
  if (!sutils.integrityOfMenuList(mlfile)) {
    log.error(`Menu-list.json inexploitable.`);
    return;
  }
  //Passage au menu de la semaine suivante
  if (!await sutils.nextMenuInList(mlfile)) {
    log.error(`Le menu suivant n'a pas été séléctionné suite à une erreur interne.`);
    return;
  }
  //Ajout des réservations résidentes à billing
  const tbfile = await fm.getFileJson(cst.tenantFile);
  const bifile = await fm.getFileJson(cst.billingFile);
  for (let i = 1; i < tbfile.length; i++) {
    const booking = tbfile[i];
    let bookingNb = 0;
    const name = booking.Site + booking.Nom + " " + booking.Prenom;
    for (const oneDay of booking.Repas) {
      if (oneDay[0]) bookingNb++;
      if (oneDay[1]) bookingNb++;
    }
    await sutils.addToBilling(bifile, name, bookingNb);
  }

  //Lissage de la moyenne (statistiques)
  const sbfile = await fm.getFileJson(cst.statsBookingPerMenu)
  const safile = await fm.getFileJson(cst.statsBookingAverage)
  await stats.smoothAverage(sbfile, safile)
  
  //MAJ des fichiers
  await fm.clearFile(cst.bookingFile);
  await fm.clearFile(cst.tenantFile);
  await fm.clearFile(cst.tmpMailsFile);
  await fm.clearFile(cst.scanLog)
  await fm.initBookingFile();
  await fm.initTenantBookingFile();
  await fm.initTmpMails();
  await fm.initScanLog()

  //Passage des pré-réservations en réservations
  await sutils.changePreBooking()

  log.info(
    `Toutes les semaines le dimanche à 23h30.
Ajout billing résidents, changement de menu et reset de booking/tenant-booking/tmp-mails/scan-logs.
Transfert des pré-booking aux booking`);
});
// Tous les jours envoyer les qrcodes pour les repas du jour et ajout au billing pour les salariés/externes
cron.schedule(`5 ${cst.limitHourBooking} * * *`, async () => {
  await sutils.sendQrcode()
  log.info(`Tous les jours à ${cst.limitHourBooking}h05, envoi des QrCodes.`);
});
// Tous les jours Envoyer : le récap global et les réservations résidentes en fct de leur hébergement
// Stocker les statistiques de réservations
cron.schedule(`10 ${cst.limitHourBooking} * * *`, async () => {
  const bo_file = await fm.getFileJson(cst.bookingFile);
  const tbfile = await fm.getFileJson(cst.tenantFile);
  const xlsxAttachmentTab = await sutils.getAllTenantBookingForXlsx(tbfile);
  xlsxAttachmentTab.push(sutils.jsonToXlsx(sutils.summaryAllBookingForXlsx(tbfile, bo_file)));

  //Statistiques
  let sbfile = await fm.getFileJson(cst.statsBookingPerMenu)
  if (!sbfile) {
    await fm.initStatsBookingPerMenu()
    sbfile = []
  }
  const today = sutils.getDay()
  const mealType = ["A", "B"]
  let lunchCount = [0, 0]
  let dinnerCount = [0, 0]
  for (let i = 0; i < mealType.length; i++) {
    lunchCount[i] = sutils.countBookingForMenu(bo_file, tbfile, mealType[i], today, "lunch")
    dinnerCount[i] = sutils.countBookingForMenu(bo_file, tbfile, mealType[i], today, "dinner")
  }

  const menuID = sutils.getMenusCycles(await fm.getFileJson(cst.menuListFile))[0] - 1
  if (!sbfile[menuID])
    sbfile[menuID] = []
  if (!sbfile[menuID][today])
    sbfile[menuID][today] = [[0, 0], [0, 0]]

  //[Matin A, Soir A], [Matin B, Soir B]
  sbfile[menuID][today][0][0] = lunchCount[0]
  sbfile[menuID][today][0][1] = dinnerCount[0]
  sbfile[menuID][today][1][0] = lunchCount[1]
  sbfile[menuID][today][1][1] = dinnerCount[1]

  await fm.writeInFile(cst.statsBookingPerMenu, sbfile)
  //Fin statistiques

  em.sendEmail(cst.kitchenReceiver,
    "Récapitulatif des réservation",
    `<p>Vous trouverez en pièces jointes les différents récapitulatifs de réservations du jour.</p>
    <p>Dans l'ordre : les réservations des résidents (un document par hébergement) puis la synthèse globale.</p>
    <p>Vous pouvez toujours consulter les réservations totales en direct sur votre Accès administrateur.</p>`,
    xlsxAttachmentTab,
    "xlsxTab");

  log.info(`Tous les jours à ${cst.limitHourBooking}h10, envoi des récaps réservations.`);
});
// Tous les jours stockage des statistiques (% utilisation) des réservations externes
cron.schedule(`30 22 * * *`, async () => {
  const sl_file = await fm.getFileJson(cst.scanLog)
  let sufile = await fm.getFileJson(cst.statsUsagePerMenu)
  const menuID = await sutils.getMenusCycles(await fm.getFileJson(cst.menuListFile))[0] - 1

  const today = sutils.getDay()
  let total = [0, 0]
  let used = [0, 0]

  for (let i = 1; i < sl_file.length; i++) {
    const obj = sl_file[i]
    const key = Object.keys(sl_file[i])[0]
    const weekScans = obj[key]
    const dayScans = weekScans[today]
    for (let j = 0; j < 2; j++) {
      if (dayScans[j] === -1)
        continue
      if (dayScans[j] === 0)
        total[j]++
      if (dayScans[j] === 1) {
        total[j]++
        used[j]++
      }
    }

  }

  //Initialisation du fichier statistiques si incomplet
  if (!sufile) {
    await fm.initStatsUsagePerMenu()
    sufile = await fm.getFileJson(cst.statsUsagePerMenu)
  }
  if (!sufile[menuID])
    sufile[menuID] = []

  const usagePercent = [stats.round(used[0] * 100 / total[0]), stats.round(used[1] * 100 / total[1])]
  sufile[menuID][today] = usagePercent
  await fm.writeInFile(cst.statsUsagePerMenu, sufile)

  log.info(`Tous les jours à 22h30, stockage des statistiques d'usage des réservations externes.`);
});



if(debug)console.info("Script periodic-method chargé.")
