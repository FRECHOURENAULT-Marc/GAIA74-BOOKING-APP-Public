import cron from 'node-cron';
import crypto from 'crypto';
import * as cst from './const.js';
import * as utils from '../public/js/utils.js';
import * as sutils from './server-utils.js';
import * as fm from './file-manager.js';
import * as em from './email-manager.js';
import * as stats from './stats-utils.js'
import { launchServer } from './launch-settings.js';
import { log } from './log-manager.js';
import './periodic-method.js';
let DEBUG; if (process.env.DEBUG === "true") { DEBUG = true } else { DEBUG = false }

// Annonce de chargement
log.success('Fichiers sources locaux importés.');

/* ---------------------------
// Fonctions de lancement et de service
---------------------------*/
const app = await launchServer();
await fm.initAllBookingJson();

/* ---------------------------
// Fonctions relatives aux clés
--------------------------- */
// Clés cuisines temporaires
let KITCHEN_KEY_LIST = [];
// Clés gestionnaires résidents temporaires
let TENANT_KEY_LIST = [];
// Clés Administrateurs résidents temporaires
let ADMIN_KEY_LIST = [];
// Vide la liste de clientKeys toutes les heures
cron.schedule('0 * * * *', () => {
  KITCHEN_KEY_LIST = [];
  TENANT_KEY_LIST = [];
  ADMIN_KEY_LIST = [];
  if(DEBUG)log.info('Toutes les heures, clés clients supprimées.');
});
// Génére une key aléatoire de len caractères (multiple de 2)
function generateRandomString(len = 20) {
  return crypto.randomBytes(len).toString('hex').slice(0, len);
}
// Vérifie si une key est valide
export function checkKitchenKey(key) {
  key = sutils.sanitizeString(key);
  return KITCHEN_KEY_LIST.includes(key) !== false;
}
//
export function checkTenantKey(key) {
  key = sutils.sanitizeString(key);
  return TENANT_KEY_LIST.includes(key) !== false;
}
//
export function checkAdminKey(key) {
  key = sutils.sanitizeString(key);
  return ADMIN_KEY_LIST.includes(key) !== false;
}

/* ---------------------------
// Fonctions utilitaires côté serveur uniquement
--------------------------- */

/* ---------------------------
// Fonctions logiques de réservation
--------------------------- */
// Modifie la réservation dans booking.json à booking_index avec menu_choices
async function editABooking(booking_index, menu_choices, pre = false) {
  const string = ["réservation", "pré-réservation"]
  let str_id = 1
  if (!pre)
    str_id = 0

  let file;
  let sl_file = null
  if (!pre) {
    file = await fm.getFileJson(cst.bookingFile);
    if (!file) {
      return "Le fichier stockant les réservations a un problème."
    }
    sl_file = await fm.getFileJson(cst.scanLog);
    if (!sl_file) {
      return "Le fichier d'historique des scans a un problème."
    }
  } else {
    file = await fm.getFileJson(cst.preBookingFile);
    if (!file) {
      return "Le fichier stockant les pré-réservations a un problème."
    }
  }
  if (!booking_index || booking_index === -1) {
    if(DEBUG)log.warn("L'ID envoyé ne correpond à aucune réservation")
    return "Votre réservation ne correspond à aucune réservation enregistrée."
  }

  const booking = file[booking_index];
  const meals = booking["Repas"]
  const mail = booking["Email"]
  let scan_index
  let edit_done = false;
  if (!pre) {
    menu_choices = utils.removeInvalideChoices(menu_choices);
    scan_index = sutils.getScanIndex(sl_file, mail)
  }

  for (let i = 0; i < menu_choices.length; i++) {
    for (let j = 0; j < 2; j++) {
      if (menu_choices[i][j] === "0") {
        booking["Repas"][i][j] = "";
        edit_done = true;
        continue;
      }
      else if (meals[i][j] !== menu_choices[i][j]) {
        file[booking_index]["Repas"][i][j] = menu_choices[i][j];
        //Changement du contenu de scan-log
        if (menu_choices[i][j] === "" && !pre)
          sl_file[scan_index][mail][i][j] = -1;
        if ((menu_choices[i][j] === "A" || menu_choices[i][j] === "B") && !pre)
          sl_file[scan_index][mail][i][j] = 0;

        edit_done = true;
      }
    }
  }

  if (!edit_done)
    return `Aucune modification effectuée.\nAucun changement n'a été apporté à vos ${string[str_id]}s.\nLes modifications pour le jour même ne sont plus admises après ${cst.limitHourBooking}h.\n(Il est impossible de modifier une ${string[str_id]} des jours précédents.)`;

  file[booking_index] = booking;
  if (!pre) {
    await fm.writeInFile(cst.bookingFile, file);
    await fm.writeInFile(cst.scanLog, sl_file);
  } else
    await fm.writeInFile(cst.preBookingFile, file)


  em.sendEmail(booking.Email, 'Modification de ' + string[str_id],
    `<p>Bonjour,</p>
    <p>Nous confirmons la modification de votre ${string[str_id]}.</p>
    <p>Vous recevrez un QRCode le jour de vos repas à ${cst.limitHourBooking}h par mail.</p>
    <p>Nous vous conseillons de rester attentif, il se peut que le mail avec le QRCode arrive dans les spams.</p>
    <p>Pour consulter, modifier ou annuler vos ${string[str_id]}s : <a href="${cst.serverURL}/edit-booking.html?ID=${booking["Id"]}">cliquez ici</a></p>
    <p>Coridalement,</p>
    <p>GAIA.</p>
    <p><a style="font-size: 0.65rem;" href="${cst.serverURL}/try-to-delete-profile?ID=${booking["Id"]}">Se désinscrire et annuler toutes mes réservations</a></p>`
  );
  return `Modification effectuée avec succès.\nNous vous avons envoyé un mail de confirmation.\n(Si aucun mail n'apparaît dans votre boîte mail, vérifiez la bonne orthographe de l'adresse mail que vous nous avez donnée et regardez dans vos spams)`;
}
// Crée une nouvelle réservation dans booking.json avec menu_choices
async function takeABooking(email, menu_choices, pre = false) {
  const string = ["réservation", "pré-réservation"]
  let str_id = 1
  if (!pre)
    str_id = 0

  let data;
  let sl_file = null;
  if (!pre) {
    data = await fm.getFileJson(cst.bookingFile);
    if (!data) {
      await fm.initBookingFile();
      data = await fm.getFileJson(cst.bookingFile);
    }
    //Cas où la réservation n'existait pas encore
    sl_file = await fm.getFileJson(cst.scanLog);
    if (!sl_file) {
      await fm.initScanLog();
      sl_file = await fm.getFileJson(cst.scanLog);
    }
  } else {
    data = await fm.getFileJson(cst.preBookingFile);
    if (!data) {
      await fm.initPreBookingFile();
      data = await fm.getFileJson(cst.preBookingFile);
    }
  }

  //Refus si une réservations/pré-réservation existe déjà avec cet email
  const meal_nb = data.length;
  for (let i = 0; i < meal_nb; i++) {
    if (data[i].Email === email) {
      return `Modification de vos ${string[str_id]}s impossible via cette page.\nUtilisez le lien dans le mail de confirmation pour modifier vos réservations de la semaine.`;
    }
  }


  let new_scan = null;
  //Création du jeton scan correspondant à la nouvelle réservation
  if (!pre) {
    new_scan = {};
    new_scan[email] = []
    for (let i = 0; i < 7; i++) {
      new_scan[email].push([-1, -1])
    }
  }

  // Interprétation des choix
  let menus = [];
  for (let i = 0; i < menu_choices.length; i++) {
    menus[i] = [];
    for (let j = 0; j < 2; j++) {
      if (!menu_choices[i][j] || menu_choices[i][j] === "0") {
        menus[i][j] = "";
        continue;
      }
      menus[i][j] = menu_choices[i][j];
      //
      if (!pre)
        new_scan[email][i][j] = 0;
    }
  }

  // Nouvel objet réservation
  const n_id = generateRandomString(20);
  const n_booking = {
    "Email": `${email}`, "Id": n_id, "Repas": menus
  }
  //MAJ des fichiers
  data.push(n_booking);
  if (!pre) {
    sl_file.push(new_scan)
    await fm.writeInFile(cst.scanLog, sl_file);
    await fm.writeInFile(cst.bookingFile, data);
  }
  else
    await fm.writeInFile(cst.preBookingFile, data);

  em.sendEmail(email, 'Confirmation de ' + string[str_id],
    `<p>Bonjour,</p>
      <p>Nous confirmons la prise en compte de votre ${string[str_id]}.</p>
      <p>Vous recevrez un QRCode le jour de vos repas à ${cst.limitHourBooking}h par mail.</p>
      <p>Nous vous conseillons de rester attentif à vos mails, il se peut que le mail avec le QRCode arrive dans les spams.</p>
      <p>Pour consulter, modifier ou annuler vos ${string[str_id]}(s) : <a href="${cst.serverURL}/edit-booking.html?ID=${n_id}">cliquez ici</a></p>
      <p>Coridalement,
      <p>GAIA.
      <p><a style="font-size: 0.65rem;" href="${cst.serverURL}/try-to-delete-profile?ID=${n_id}">Se désinscrire et annuler toutes mes réservations</a></p>`

  );
  return `Nouvelle ${string[str_id]} envoyée avec succès.\nNous vous avons envoyé un mail de confirmation.\n(Si aucun mail n'apparaît dans votre boîte mail, vérifiez la bonne orthographe de l'adresse mail que vous nous avez donnée et regardez dans vos spams)`;

}
//
async function makeTenantBooking(tenant_booking, pre = false) {
  let data
  let string
  if (!pre) {
    data = await fm.getFileJson(cst.tenantFile);
    if (!data) {
      await fm.initTenantBookingFile();
      data = await fm.getFileJson(cst.tenantFile);
    }
    string = "tenant-booking.json"
  } else {
    data = await fm.getFileJson(cst.preTenantFile);
    if (!data) {
      await fm.initPreTenantBookingFile();
      data = await fm.getFileJson(cst.preTenantFile);
    }
    string = "pre-tenant-booking.json"
  }

  for (let booking of tenant_booking) {
    if (!pre)
      booking.Repas = utils.removeInvalideChoices(booking.Repas);
    //Essayer de modifier une réservation sinon la créer
    if (!await tryEditTenantBooking(data, booking, pre))
      await newTenantBooking(data, booking, pre)
  }
  if(DEBUG)log.info("Fichier " + string + " mis à jour.")
}
//
async function tryEditTenantBooking(file, booking, pre = false) {
  for (let saved_booking of file) {
    if (saved_booking.Nom === booking.Nom && saved_booking.Prenom === booking.Prenom && saved_booking.Site === booking.Site) {
      //Applique les changements à l'ancienne réservation (uniquement ceux après 9h du jour même)
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 2; j++) {
          if (booking.Repas[i][j] === "0")
            continue;
          else if (booking.Repas[i][j] !== saved_booking.Repas[i][j])
            saved_booking.Repas[i][j] = booking.Repas[i][j];
        }
      }
      if (!pre)
        await fm.writeInFile(cst.tenantFile, file)
      else
        await fm.writeInFile(cst.preTenantFile, file)
      return true;
    }
  }
  return false;
}
//
async function newTenantBooking(file, booking, pre = false) {
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 2; j++) {
      if (!booking.Repas[i][j] || booking.Repas[i][j] === "0") {
        booking.Repas[i][j] = "";
      }
    }
  }
  file.push(booking);
  if (!pre)
    await fm.writeInFile(cst.tenantFile, file)
  else
    await fm.writeInFile(cst.preTenantFile, file)
}

/* ---------------------------
// Requêtes utilitaires
--------------------------- */
//
app.get('/online', (req, res) => {
  return res.status(200).send();
});
// Route pour vérifier la réservation (et la retirer des réservations si valide)
app.get('/remove-one-booking', async (req, res) => {
  const id_data = req.query.ID;
  const id = sutils.sanitizeString(id_data)
  const bo_file = await fm.getFileJson(cst.bookingFile);
  const booking_index = sutils.getBookingIndexById(bo_file, id);

  //Aucune réservation dans le fichier bokking avec cet id
  if (!booking_index || booking_index === -1) {
    const color = '#FE8383';
    return res.json({
      body: `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vérification réservation</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre réservation est invalide :</h1>
        <p>Identifiant de réservation non trouvé.</p>
      </body>
    </html>
  `});
  }

  const today = new Date();
  let day_index = today.getDay();
  if (day_index === 0)
    day_index = 6;
  else
    day_index--;

  //L'horaire de scan est incorrect
  if (today.getHours() < cst.limitPassHours[0] && today.getHours() >= cst.limitPassHours[3] ||
    (today.getHours() >= cst.limitPassHours[1] && today.getHours() < cst.limitPassHours[2])) {
    const color = '#FE8383';
    return res.json({
      body: `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vérification réservation</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre réservation n'est pas utilisable :</h1>
        <p>Vous ne pouvez pas utiliser votre QrCode en dehors des heures de repas.</p>
      </body>
    </html>
  `});
  }

  //Aucune réservation pour aujourd'hui
  if (bo_file[booking_index]["Repas"][day_index][0] === "" && bo_file[booking_index]["Repas"][day_index][1] === "") {
    const color = '#FE8383';
    return res.json({
      body: `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vérification réservation</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre réservation est invalide :</h1>
        <p>L'Identifiant de réservation correspond à un repas non réservé ou déjà utilisé.</p>
      </body>
    </html>
  `});
  }

  let sl_file = await fm.getFileJson(cst.scanLog)
  const m_file = await fm.getFileJson(cst.menuFile)
  //Réservation pour le midi valide (horaire et réservée)
  if (bo_file[booking_index]["Repas"][day_index][0] !== "" &&
    today.getHours() >= cst.limitPassHours[0] && today.getHours() < cst.limitPassHours[1]) {
    //Invalide la réservation du repas et log du scan
    const mealType = bo_file[booking_index]["Repas"][day_index][0];
    bo_file[booking_index]["Repas"][day_index][0] = "";
    sl_file[booking_index][bo_file[booking_index].Email][day_index][0] = 1;
    await fm.writeInFile(cst.scanLog, sl_file)
    await fm.writeInFile(cst.bookingFile, bo_file);
    const color = '#83FE83';
    return res.json({
      body: `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vérification réservation</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre réservation est valide : elle a été utilisée.</h1>
        <h2>Plat choisit : ${sutils.getTypeOfMenu(m_file, mealType, day_index)}</h2>
        <h3>Adresse mail utilisée : ${bo_file[booking_index].Email}</h3>
      </body>
    </html>
    `});
  }

  //Réservation pour le soir valide (horaire et réservée)
  if (bo_file[booking_index]["Repas"][day_index][1] !== "" &&
    today.getHours() >= cst.limitPassHours[2] && today.getHours() < cst.limitPassHours[3]) {
    //Invalide la réservation du repas et log du scan
    const mealType = bo_file[booking_index]["Repas"][day_index][0];
    bo_file[booking_index]["Repas"][day_index][1] = "";
    sl_file[booking_index][bo_file[booking_index].Email][day_index][1] = 1;
    await fm.writeInFile(cst.scanLog, sl_file)
    await fm.writeInFile(cst.bookingFile, bo_file);
    const color = '#83FE83';
    return res.json({
      body: `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vérification réservation</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre réservation est valide : elle a été utilisée.</h1>
        <h2>Plat choisit : ${sutils.getTypeOfMenu(m_file, mealType, day_index)}</h2>
        <h3>Adresse mail utilisée : ${bo_file[booking_index].Email}</h3>
      </body>
    </html>
    `});
  }

  //Renvoie un message lorsque réservation sur un des 2 repas mais pas au bon moment
  const color = '#FE8383';
  return res.json({
    body: `
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vérification réservation</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Réservation non utilisable</h1>
        <p>Vous avez une réservation non utilisée pour ajourd'hui.</p>
        <p>Mais vous utilisez votre réservation au mauvais moment de la journée.</p>
        <p>Midi : ${cst.limitPassHours[0]}h-${cst.limitPassHours[1]}h et Soir : ${cst.limitPassHours[2]}h-${cst.limitPassHours[3]}h.</p>
        <p>(Si vous manquez le crénau de votre réservation, vous ne pourrez plus l'utiliser.)</p>
      </body>
    </html>
  `});
})
// Route pour récupérer la date d'un menu
app.get('/get-menu-date', async (req, res) => {
  const data_day = req.query.menu;
  const day = sutils.sanitizeString(data_day)
  if (!day) {
    return res.json({ message: `Le paramètre de la requête (${day}) est null ou incorrect (ex "2").` });
  }
  const file = await fm.getFileJson(cst.menuFile);
  if (!file) {
    return res.json({
      message:
        `Problème lors de la récupération du fichier contenant le menu de la semaine.
      Si le problème persiste, demander une actualisation du menu à un administrateur.` });
  }

  const date = sutils.getWeekStart(file, Number(day));
  const dateToShow = utils.dateToString(date);
  if (!date || !dateToShow) {
    if(DEBUG)log.error("Lors de la récupération d'une date d'un menu :\nObjet Date: " + date + "\nString: " + dateToShow);
    return res.json({
      message:
        `Problème lors de la récupération de la date du menu au jour ${day}.
      Si le problème persiste, demander un changement de date de début à un administrateur.` });
  }

  return res.json({ body: dateToShow });
});
// Route pour récupérer les données des menus
app.get('/get-menus-string', async (req, res) => {
  const data_nextWeek = req.query.next;
  const nextWeek = sutils.sanitizeString(data_nextWeek)
  if (nextWeek) {
    const mlfile = await fm.getFileJson(cst.menuListFile);
    let weekId = sutils.getMenusCycles(mlfile)[0]
    if (weekId === 3) weekId = 1;
    else weekId++
    return res.json({ body: mlfile[weekId] });
  }

  const menu = await fm.getFileJson(cst.menuFile);
  if (!menu) {
    console.error('Erreur le fichier des menu est falsy.')
    return res.json({
      message:
        `Problème lors de la récupération du fichier contenant les menus.
      Si le problème persiste, demander l'envoi d'un nouveau tableau des menus à un administrateur.`});
  }
  return res.json({ body: menu });
});
// Récupère une réservation dans booking.json grace à son id
app.get('/get-one-booking', async (req, res) => {
  const data_id = req.query.ID;
  const id = sutils.sanitizeString(data_id)
  if (!id) {
    return res.json({
      message:
        `Problème lors de la récupération de votre identifiant de réservation.
      Celui-ci est inutilisable.`});
  }
  let bo_file = await fm.getFileJson(cst.bookingFile);
  if (!bo_file) {
    console.error('Erreur le fichier booking.json est falsy.')
    return res.json({
      message:
        `Problème lors de la récupération du fichier contenant les réservations de la semaine.
      Si le problème persiste, demander la remise à 0 des réservations externes à un adminsitrateur.`});
  }
  let pbfile = await fm.getFileJson(cst.preBookingFile);
  if (!pbfile) {
    console.error('Erreur le fichier des pre-réservations est falsy.')
    return res.json({
      message:
        `Problème lors de la récupération du fichier contenant les réservations de la semaine prochaines.
      Si le problème persiste, demander la remise à 0 des pré-réservations externes à un adminsitrateur.`});
  }

  let booking = sutils.getBookingById(bo_file, id);
  let pre = false;
  if (!booking) {
    booking = sutils.getPreBookingById(pbfile, id);
    pre = true
  }
  if (!booking) {
    if(DEBUG)log.error('Aucun identifiant de réservation ou de pre-réservation trouvé.', id)
    return res.json({
      message:
        `Votre identifiant ne correspond à aucune réservation pour cette semaine ou la semaine prochaine.`
    });
  }
  return res.json({ prebooking: pre, body: booking });
});
// Route pour récupérer l'état du cycle des menus
app.get('/get-menus-state', async (req, res) => {
  const file = await fm.getFileJson(cst.menuListFile);
  const menusState = sutils.getMenusCycles(file);
  const actualMenu = menusState[0];
  const actualCycle = menusState[1];
  const maxCycles = menusState[2];

  if (actualCycle >= maxCycles) {
    let msg = "Attention: Le nombre maximum de cycles (des menus) a été dépassé.\n";
    msg += `${actualCycle} de réalisés à la place des ${maxCycles} prévus, menu actuel : ${actualMenu}`;
    return res.json({ message: msg });
  }
  if (actualCycle === maxCycles - 1) {
    let msg = "Attention: Le nombre maximum de cycles (des menus) va bientôt être atteint.\n";
    msg += `${actualCycle} de réalisés sur ${maxCycles} prévus, menu actuel : ${actualMenu}`;
    return res.json({ message: msg });
  }
  let msg = "Aucun problème de cycles.\n";
  msg += `${actualCycle} de réalisés sur ${maxCycles} prévus, menu actuel : ${actualMenu}`;
  return res.json({ message: msg });
});
//
app.get('/get-sites-names', (req, res) => {
  return res.json({ body: cst.siteNames })
})

/* ---------------------------
// Requêtes réservations
--------------------------- */
// Route pour écrire les nouvelle réservations dans booking.json
app.post('/submit-formMenu', async (req, res) => {
  let { email, choice0, choice1, choice2, choice3, choice4, choice5, choice6 } = req.body;  // Récupère les données envoyées
  let preBooking = req.query.prebooking;
  // Nettoyage de chaque champ
  preBooking = sutils.sanitizeString(preBooking)
  email = sutils.sanitizeString(email);
  let menu_choices = [choice0, choice1, choice2, choice3, choice4, choice5, choice6];
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 2; j++) {
      menu_choices[i][j] = sutils.sanitizeString(menu_choices[i][j]);
    }
  }
  //Nettoyage des réservations invalides (jours précédents)
  if (preBooking !== "true")
    menu_choices = utils.removeInvalideChoices(menu_choices);

  //Aucune réservation envoyée
  if (!sutils.isChoicesNull(menu_choices))
    return res.json({ message: 'Aucune réservation saisie.' });
  if (!email)
    return res.json({ message: 'Entrez une adresse mail.' });

  //Email pas register donc création temporaire
  if (!em.checkMails(await fm.getFileJson(cst.mailsFile), email)) {

    const tmpID = generateRandomString(20);
    const newUser = {
      "Email": `${email}`, "tmpId": tmpID, "Repas": menu_choices
    }
    let tmpData = await fm.getFileJson(cst.tmpMailsFile);

    //Suppression des réservations temporaires (non validées) avec le même email
    tmpData = tmpData.filter(item => item.Email !== email);

    tmpData.push(newUser);
    await fm.writeInFile(cst.tmpMailsFile, tmpData);
    if(DEBUG)log.info('ID temporaire: ' + tmpID);
    let params
    if (preBooking !== "true") {
      params = new URLSearchParams({
        mailID: tmpID
      });
    }
    else {
      params = new URLSearchParams({
        mailID: tmpID,
        prebooking: "true"
      });
    }

    em.sendEmail(email, 'Confirmez votre email',
      `<p>Bonjour,</p>
      <p>Pour réserver vos repas, nous devons nous assurer que votre adresse mail fonctionne.</p>
      <p>Pour valider et enregistrer votre email : <a href="${cst.serverURL}/register-mail?${params.toString()}">cliquez ici</a>`);
    return res.json({ message: `Vous sembez être nouveau sur notre service.\nConfirmez votre adresse email en cliquant sur le lien que vous aller recevoir.\n(Si vous ne recevez aucun mail, vérifiez votre dossier spam et l'orthographe de l'adresse mail donnée)` })
  }

  if (preBooking !== "true")
    return res.json({ message: await takeABooking(email, menu_choices) });

  return res.json({ message: await takeABooking(email, menu_choices, true) });
});
// Enregistre une adresse mail de tmp-mails.json à mails.json (et sa réservation/pré-réservation)
app.get('/register-mail', async (req, res) => {
  let mailID = req.query.mailID;
  let preBooking = req.query.prebooking;
  mailID = sutils.sanitizeString(mailID);
  preBooking = sutils.sanitizeString(preBooking);

  let tmpData = await fm.getFileJson(cst.tmpMailsFile);
  const result = tmpData.find(item => item.tmpId === mailID);
  if (!result) {
    const color = '#FE8383';
    return res.send(`
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Validation email</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre validation d'email a achoué :</h1>
        <p>Identifiant de mail non trouvé.</p>
      </body>
    </html>
    `);
  }

  //Cas de register la première fois sans pré-réservation
  if (preBooking !== "true") {
    let mailsBdd = await fm.getFileJson(cst.mailsFile);
    mailsBdd.push(result["Email"]);
    await takeABooking(result["Email"], result["Repas"]);
    const withoutResult = tmpData.filter(item => item.tmpId !== mailID);
    await fm.writeInFile(cst.tmpMailsFile, withoutResult);
    await fm.writeInFile(cst.mailsFile, mailsBdd);
    const color = '#83FE83';
    return res.send(`
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Validation email</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre email a été validé :</h1>
        <p>Votré réservation a été prise en compte (vous allez recevoir un email de confirmation).</p>
        <p>Vous n'aurez plus besoin de revalider votre email les prochaines fois.</p>
      </body>
    </html>
  `);
  }
  //Cas de register la première fois avec pré-réservation
  else {
    let mailsBdd = await fm.getFileJson(cst.mailsFile);
    mailsBdd.push(result["Email"]);
    await takeABooking(result["Email"], result["Repas"], true);
    const withoutResult = tmpData.filter(item => item.tmpId !== mailID);
    await fm.writeInFile(cst.tmpMailsFile, withoutResult);
    await fm.writeInFile(cst.mailsFile, mailsBdd);
    const color = '#83FE83';
    return res.send(`
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Validation email</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre email a été validé :</h1>
        <p>Votré réservation a été prise en compte (vous allez recevoir un email de confirmation).</p>
        <p>Vous n'aurez plus besoin de revalider votre email les prochaines fois.</p>
      </body>
    </html>
  `);
  }
});
// Envoie le formulaire de modification d'une réservation
app.post('/submit-edit-booking', async (req, res) => {
  let { IdArea, choice0, choice1, choice2, choice3, choice4, choice5, choice6 } = req.body;  // Récupère les données envoyées
  // Nettoyage de chaque champ
  IdArea = sutils.sanitizeString(IdArea);
  let menu_choices = [choice0, choice1, choice2, choice3, choice4, choice5, choice6];
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 2; j++) {
      menu_choices[i][j] = sutils.sanitizeString(menu_choices[i][j]);
    }
  }

  let bo_file = await fm.getFileJson(cst.bookingFile);
  let booking_index = sutils.getBookingIndexById(bo_file, IdArea)
  if (!booking_index || booking_index === -1) {
    let pbfile = await fm.getFileJson(cst.preBookingFile);
    booking_index = sutils.getBookingIndexById(pbfile, IdArea)
    return res.json({ message: await editABooking(booking_index, menu_choices, true) });
  }
  return res.json({ message: await editABooking(booking_index, menu_choices) });

});
//
app.get('/try-to-delete-profile', async (req, res) => {
  let ID = req.query.ID;
  ID = sutils.sanitizeString(ID)

  const request = cst.serverURL + "/delete-profile?ID=" + ID
  const color = "#"
  res.send(`
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Tentative de désincription</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Souhaitez vous être désinscrits ?</h1>
        <h3>Cliquez ici : <a href="${request}">Oui je veux me désinscrire</a> et je comprends que cela invalidera tous mes repas</h3>
        <p>Si non, vous pouvez fermer la page et aucune action ne sera effectuée sur votre compte</p>
      </body>
    </html>
        `)

})
//
app.get('/delete-profile', async (req, res) => {
  let ID = req.query.ID;
  ID = sutils.sanitizeString(ID)

  let file = await fm.getFileJson(cst.bookingFile)
  let pre = false
  let booking_index = sutils.getBookingIndexById(file, ID)
  if (!booking_index) {
    file = await fm.getFileJson(cst.preBookingFile)
    booking_index = sutils.getBookingIndexById(file, ID)
    pre = true

    //Aucune réservations avec cet ID
    if (!booking_index) {
      const color = '#FE8383';
      return res.send(`
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Désincription</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre désincription a échoué</h1>
        <p>Identifiant de réservation non trouvé.</p>
      </body>
    </html>
        `)
    }
  }
  const booking = file[booking_index]
  const email = booking.Email
  const bifile = await fm.getFileJson(cst.billingFile)
  let toAdd = 0

  const today = new Date()
  const day = sutils.getDay(today)
  for (let i = 0; i <= day; i++) {
    if (i === day && today.getHours() < cst.limitHourBooking)
      continue
    for (let j = 0; j < 2; j++) {
      if (booking["Repas"][i][j] === "A" || booking["Repas"][i][j] === "B")
        toAdd++
    }
  }
  sutils.addToBilling(bifile, email, toAdd)

  file.splice(booking_index, 1)
  if(!pre)
    await fm.writeInFile(cst.bookingFile, file)
  else
    await fm.writeInFile(cst.preBookingFile, file)

  if (!pre) {
    let prefile = await fm.getFileJson(cst.preBookingFile)
    let nBookingIndex = sutils.getBookingIndexById(prefile, ID)
    if (nBookingIndex !== null) {
      prefile.splice(nBookingIndex, 1)
      await fm.writeInFile(cst.preBookingFile, prefile)
    }
  }

  let mails = await fm.getFileJson(cst.mailsFile)
  mails = mails.filter(item => item !== email)
  await fm.writeInFile(cst.mailsFile, mails)

  const color = '#83FE83';
  res.send(`
    <!DOCTYPE html>
    <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Désincription</title>
      </head>
      <body style="background-color: ${color};">
        <h1>Votre désincription a été validé :</h1>
        <p>Vous ne recevrez plus de mails pour les réservations futures (plus aucune de vos réservations n'est valable)</p>
        <p>Si vous avez annulé après ${cst.limitHourBooking}h pour le jour même, les réservations du jour seront facturées</p>
        
        <p>Vous devrez re-enregistrez votre email si vous souhaitez réserver à nouveau</p>
      </body>
    </html>
    `)
});

/* ---------------------------
// Requêtes Gestionnaire
--------------------------- */
// Route pour faire une demande de génération de key
app.post('/submit-tenant-key', async (req, res) => {
  let key = req.body["key"];  // Récupère les données envoyées
  key = sutils.sanitizeString(key)
  let clientKey = req.query.site;
  clientKey = sutils.sanitizeString(clientKey)
  if (checkTenantKey(clientKey)) {
    return res.json({ message: "Clé d'accès déjà générée." });
  }

  if (key === cst.adminKey) {
    return res.json({ message: "Une clé administrateur n'est pas compatible avec les fonctionnalités gestionnaires." });
  }
  if (cst.siteKeys.includes(key)) {
    const newKey = generateRandomString(20)
    TENANT_KEY_LIST.push(newKey);
    return res.json({
      body: newKey,
      message: `La nouvelle clé a été générée.\nVous êtes connecté :\nJusqu'au rafraichissement de la page ou\nJusqu'à la prochaine heure pleine`
    });
  }

  return res.json({ message: 'La clé est incorrecte.' });
});
//
app.post('/submit-tenant-booking', (req, res) => {
  fm.uploadTenant.single('file')(req, res, async (err) => {
    if (err) {
      // Définit le header Content-Type sur text/plain et renvoie le message d'erreur
      return res.json({ message: err.message });
    }

    let key = req.query.key;
    key = sutils.sanitizeString(key);
    //Récupère l'id du site avec la siteKey
    let siteKey = req.query.siteKey;
    siteKey = sutils.sanitizeString(siteKey)
    let siteId;
    siteId = sutils.getSiteIndexById(siteKey)
    if (siteId === null)
      return res.json({ message: "La clé spécifiée ne correspond à aucun site d'hébergement." })


    // Le buffer du fichier
    const fileBuffer = req.file.buffer;
    const fileJson = sutils.xlsxToJson(fileBuffer);

    let formattedBooking = [];
    if (!Array.isArray(fileJson) || !fileJson[0].Nom || !fileJson[0].Prenom || !fileJson[0].Nom) {
      return res.json({ message: "Le fichier excel doit avoir la même structure que le fichier exemple." })
    }
    for (let booking of fileJson) {
      const day = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
      let tmp = {};
      tmp["Nom"] = booking.Nom;
      tmp["Prenom"] = booking.Prenom;
      tmp["Site"] = siteId;
      let choices = [];
      for (let i = 0; i < 7; i++) {
        let tmpChoices = []
        if (!booking[day[i]])
          tmpChoices[0] = "";
        else if (booking[day[i]] &&
          (booking[day[i]].toUpperCase() === "A" || booking[day[i]].toUpperCase() === "B"))
          tmpChoices[0] = booking[day[i]].toUpperCase();

        if ((!booking["__EMPTY"] && i === 0))
          tmpChoices[1] = "";
        else if ((booking["__EMPTY"] && i === 0) &&
          (booking["__EMPTY"].toUpperCase() === "A" || booking["__EMPTY"].toUpperCase() === "B"))
          tmpChoices[1] = booking["__EMPTY"].toUpperCase();

        if (!booking["__EMPTY_" + i])
          tmpChoices[1] = "";
        if (booking["__EMPTY_" + i] &&
          (booking["__EMPTY_" + i].toUpperCase() === "A" || booking["__EMPTY_" + i].toUpperCase() === "B"))
          tmpChoices[1] = booking["__EMPTY_" + i].toUpperCase();

        choices.push(tmpChoices);
      }
      tmp["Repas"] = choices;
      formattedBooking.push(tmp);
    }

    const pre_data = req.query.prebooking
    const pre = Boolean(sutils.sanitizeString(pre_data))
    await makeTenantBooking(formattedBooking, pre)

    fm.writeInLogs('Nouvelles réservations prises avec succès.')

    if (new Date().getHours() > cst.limitHourBooking && !pre)
      return res.json({
        message:
          `Fichier envoyé avec succès.
    Attention, les réservations du jour n'ont pas été prises en compte car envoyées après ${cst.limitHourBooking}h.`
      });
    return res.json({ message: 'Fichier envoyé avec succès.' });
  });
});
//
app.get('/get-tenant-backup', async (req, res) => {
  let key = req.query.key;
  key = sutils.sanitizeString(key);
  //Vérifier que l'id d'un site correspond
  if (!checkTenantKey(key)) {
    return res.status(403).json({ message: cst.NotLoginMsg })
  }

  const data = await fm.getFileBuffer(cst.tenantBackup);
  if (!data)
    return res.json({ message: "Erreur lors du téléchargement du fichier." });

  // Définir les bons headers HTTP pour un fichier XLSX
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="planning.xlsx"'
  );

  // Envoi du Buffer tel quel, pas de conversion en json
  return res.send(data);
})
//
app.get('/clear-tenant', async (req, res) => {
  let key = req.query.key;
  key = sutils.sanitizeString(key);
  if (!checkTenantKey(key)) {
    return res.status(403).json({ message: cst.NotLoginMsg })
  }

  let siteKey = req.query.siteKey;
  siteKey = sutils.sanitizeString(siteKey);

  //Pas d'id pour la clé de site envoyé
  const id = sutils.getSiteIndexById(siteKey)
  if (!id && id !== 0)
    return res.json({ message: "Pas de réservations trouvées avec cette clé" })

  let tbfile = await fm.getFileJson(cst.tenantFile)
  //Ajout au billing pour les réservations passées de la semaine
  const toRemove = tbfile.filter(item => item.Site === id)
  const bifile = await fm.getFileJson(cst.billingFile)
  const today = new Date()
  const day = sutils.getDay()
  toRemove.forEach(async function (booking) {
    let toAdd = 0
    const token = booking.Site + booking.Nom + " " + booking.Prenom

    for (let i = 0; i <= day; i++) {
      if (i === day && today.getHours() < cst.limitHourBooking)
        continue
      
      for (let j = 0; j < 2; j++) {
        if (booking.Repas[i][j] === "A" || booking.Repas[i][j] === "B")
          toAdd++
      }
    }

    await sutils.addToBilling(bifile, token, toAdd)
  });
  tbfile = tbfile.filter(item => item.Site !== id)

  await fm.writeInFile(cst.tenantFile, tbfile)
  return res.json({ message: "Réservations résidentes supprimées avec succès" })

})

/* ---------------------------
// Requêtes Cuisine
--------------------------- */
// Route pour faire une demande de génération de key
app.post('/submit-kitchen-key', async (req, res) => {
  let key = req.body["key"];  // Récupère les données envoyées
  key = sutils.sanitizeString(key)
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (checkKitchenKey(clientKey)) {
    return res.json({ message: "Clé d'accès déjà générée." });
  }

  if (key === cst.kitchenKey || key === cst.adminKey) {
    const newKey = generateRandomString(20)
    KITCHEN_KEY_LIST.push(newKey);
    return res.json({
      body: newKey,
      message: `La nouvelle clé a été générée.\nVous êtes connecté :\nJusqu'au rafraichissement de la page ou\nJusqu'à la prochaine heure pleine`
    });
  }

  return res.json({ message: 'La clé est incorrecte.' });
});
// Route pour vider les données du json
app.get('/clear-booking', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  await fm.clearFile(cst.bookingFile); // Appeler la fonction pour vider
  await fm.clearFile(cst.scanLog);
  await fm.initBookingFile();
  await fm.initScanLog();
  return res.json({ message: 'Le fichier des réservations a été vidé avec succès.' });
});
// Route pour vider les données du json
app.get('/clear-pre-booking', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  await fm.clearFile(cst.preBookingFile); // Appeler la fonction pour vider
  await fm.initPreBookingFile();
  return res.json({ message: 'Le fichier des pré-réservations a été vidé avec succès.' });
});
// Route pour renvoyer les données de booking.json
app.get('/get-responses', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  let response = "RESERVATIONS DU JOUR:\n";
  const today = (new Date().getDay()) - 1;
  const bo_file = await fm.getFileJson(cst.bookingFile);
  const tfile = await fm.getFileJson(cst.tenantFile);
  if (!bo_file || !tfile) {
    console.error('Erreur le fichier booking.json ou tenant-booking.json est falsy.');
    return res.json({ message: "Les fichiers stockant les réservations salariés ou réservations résidentes a un problème." });
  }

  let haveFoundBooking = false;
  for (let i = today; i < 7; i++) {
    const day = i;
    const countA = sutils.countBookingForMenu(bo_file, tfile, "A", day);
    const countB = sutils.countBookingForMenu(bo_file, tfile, "B", day);
    const percent = stats.getPercent([countA, countB])

    if ((countA == null || countB == null) || (countA == 0 && countB == 0)) {
      if(DEBUG)log.error(`Erreur lors du comptage booking.json : countA ${countA} countB ${countB}`);
      response += "Données du jour non exploitables\n"
    }
    else {
      haveFoundBooking = true;
      response += "- Repas A: " + countA + " & Repas B: " + countB + " (" + percent[0] + "/" + percent[1] + ")\n";
    }
    if (i === today) {
      response += "RESERVATIONS SUIVANTES:\n"
    }
  }

  if (!haveFoundBooking) {
    return res.json({ message: "Aucune réservation trouvée pour cette semaine." });
  }
  return res.json({ message: response });
});
// Route pour renvoyer les données de booking.json
app.get('/get-next-responses', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  let response = "RESERVATIONS SEMAINE PROCHAINE:\n";
  const today = 0;
  const pbfile = await fm.getFileJson(cst.preBookingFile);
  const ptfile = await fm.getFileJson(cst.preTenantFile);
  if (!pbfile || !ptfile) {
    console.error('Erreur le fichier pre-booking.json ou pre-tenant-booking.json est falsy.');
    return res.json({ message: "Aucune données de pre-réservations exploitables." });
  }

  let haveFoundBooking = false;
  for (let i = today; i < 7; i++) {
    const day = i;
    const countA = sutils.countPreBookingForMenu(pbfile, ptfile, "A", day);
    const countB = sutils.countPreBookingForMenu(pbfile, ptfile, "B", day);
    const percent = stats.getPercent([countA, countB])

    if ((countA == null || countB == null) || (countA == 0 && countB == 0)) {
      if(DEBUG)log.error(`Erreur lors du comptage booking.json : countA ${countA} countB ${countB}`);
      response += "Données du jour non exploitables\n"
    }
    else {
      haveFoundBooking = true;
      response += "- Repas A: " + countA + " & Repas B: " + countB + " (" + percent[0] + "/" + percent[1] + ")\n";
    }
  }

  if (!haveFoundBooking) {
    return res.json({ message: "Aucune données de pre-réservations exploitables." });
  }
  return res.json({ message: response });
});
//
app.post('/get-forecast-booking', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Récupération des données
  let data = req.body["Date"]
  data = sutils.sanitizeString(data)
  data = data.replaceAll('-', '/')
  const date = utils.stringToDate(data)
  const day = sutils.getDay(date)
  const m_file = await fm.getFileJson(cst.menuFile)
  const mlfile = await fm.getFileJson(cst.menuListFile)

  //Réajustement pour différence de semaines entre date envoyé et date du menu actuel
  const date2 = new Date(date)
  let menuID = sutils.menuIDAtDate(mlfile, m_file, date2)

  //Récupération des stats
  //Dernières réservations
  const meals = await stats.getBooking(menuID, day)
  let mealA = null
  let mealB = null
  if (!meals) {
    if(DEBUG)log.warn("Pas d'anciennes données sur le repas du menu " + menuID + " jour " + day, meals)
  } else {
    mealA = meals[0][0] + meals[0][1]
    mealB = meals[1][0] + meals[1][1]
  }
  const lastPercent = stats.getPercent([mealA, mealB])
  if (!lastPercent)
    lastPercent[0, 0]
  //Moyenne lissée
  const average = await stats.getBookingAverage(menuID, day)
  let avA = null
  let avB = null
  if (!average) {
    if(DEBUG)log.warn("Pas de moyennes sur le repas du menu " + menuID + " jour " + day, average)
  } else {
    avA = average[0]
    avB = average[1]
  }
  const avPercent = stats.getPercent([avA, avB])
  if (!avPercent)
    avPercent[0, 0]
  //Tendance
  const word = ["Augmentation de ", "Diminution de "]
  const symbol = ["+", ""]
  const diff = await stats.getDiffAverageDay(menuID, day)
  let trendA = 0
  let trendB = 0
  if (!diff) {
    log.warn("Pas de différence entre moyennes et anciennes données sur le repas du menu " + menuID + " jour " + day, diff)
  } else {
    trendA = word[0] + symbol[0] + diff[0] + " unité repas\n"
    trendB = word[0] + symbol[0] + diff[1] + " unité repas\n"
    if (diff[0] < 0)
      trendA = word[1] + symbol[1] + diff[0] + " unité repas\n"
    if (diff[1] < 0)
      trendB = word[1] + symbol[1] + diff[1] + " unité repas\n"
  }

  //Formulation de la réponse
  const days = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]
  const target = "Menu " + (menuID + 1) + " " + days[day]
  const toShow =
    "Données récupérées avec succès (" + target + ")\n" +
    "Dernières réservations :\n" +
    lastPercent[0] + "% Plat A (" + mealA + " A)\n" +
    lastPercent[1] + "% Plat B (" + mealB + " B)\n" +
    "Moyenne lissée :\n" +
    avPercent[0] + "% Plat A (" + avA + " A)\n" +
    avPercent[1] + "% Plat B (" + avB + " B)\n" +
    "Tendance :\n" +
    "Repas A: " + trendA +
    "Repas B: " + trendB

  return res.json({ message: toShow })
})
//
app.post('/get-forecast-usage', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Récupération des données
  let data = req.body["Date"]
  data = sutils.sanitizeString(data)
  data = data.replaceAll('-', '/')
  const date = utils.stringToDate(data)
  const day = sutils.getDay(date)
  const m_file = await fm.getFileJson(cst.menuFile)
  const mlfile = await fm.getFileJson(cst.menuListFile)

  //Différence de semaines entre date envoyé et date du menu actuel
  const date2 = new Date(date)
  let menuID = sutils.menuIDAtDate(mlfile, m_file, date2)

  //Récupération des prévisions
  const percent = await stats.getBookingUsage(menuID, day)
  //FAUX
  //const meals = await stats.getBookingAverage(menuID, day)
  // const resultA = Math.round(((percent[0] / 100) * meals[0]))
  // const resultB = Math.round(((percent[1] / 100) * meals[1]))
  //Formulation de la réponse
  //Négative
  if (!percent || (!percent[0] && !percent[1]))
    return res.json({ message: "Aucune donnée sauvegardée pour ce jour.\nIl faut que les menus aient été réservés au moins une fois par des externes/salariés pour obtenir des prévisions." })
  //Positive
  const days = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]
  const target = "Menu " + (menuID + 1) + " " + days[day]
  const toShow = "Données récupérées avec succès (" + target + ")\n" +
    "Utilisation des réservations salariés et externes:\n"+
    "Midi: " + percent[0] + "%\n" +
    "Soir: " + percent[1] + "%\n" 
    //FAUX
    //+
    // "Soit " + resultA + " sur " + meals[0] + " repas A\n" +
    // "Soit " + resultB + " sur " + meals[1] + " repas B\n"
  return res.json({ message: toShow })
})
// Route pour renvoyer les données de booking.json
app.get('/change-pre-to-booking', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  await sutils.changePreBooking()
  return res.json({ message: "Réservations de la semaine prochaines déplacées à cette semaine.\nLes anciennes réservations de cette semaine ont été supprimées." });
});
// Route pour remettre les cycles des menus à leur état initial
app.get('/reset-menu-cycle', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  let mlfile = await fm.getFileJson(cst.menuListFile);
  if (!await sutils.resetMenuList(mlfile)) {
    return res.json({ message: `La liste des menus n'a pas été remise à sa valeur initiale suite à une erreur interne.` });
  }
  const m_file = await fm.getFileJson(cst.menuFile);
  return res.json({
    message:
      `Le cycle des menus a bien été remis à son état initial.
    Date de début : ${utils.dateToString(sutils.getWeekStart(m_file))}
    Les réservations de la semaine ne sont pas modifiées.
    Il est possible qu'elles ne correspondent plus au menu affiché.`});
});
// Route pour actualiser le menu en ligne avec les données de menu-list.json
app.get('/refresh-menu-with-list', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  let file = await fm.getFileJson(cst.menuListFile);
  if (!await sutils.refreshActualMenu(file)) {
    return res.json({ message: `Le menu affiché n'a pas été actualisé suite à une erreur interne.` });
  }
  return res.json({
    message:
      `Le menu affiché a bien été actualisé à partir de la fiche des menus.
    Les réservations de la semaine ne sont pas modifiées.
    Il est possible qu'elles ne correspondent plus au menu affiché.`});
});
//
app.get('/next-menu', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  let file = await fm.getFileJson(cst.menuListFile);
  if (!await sutils.nextMenuInList(file)) {
    return res.json({ message: `Le menu suivant n'a pas été séléctionné suite à une erreur interne.` });
  }
  if (!await sutils.refreshActualMenu(file)) {
    return res.json({
      message:
        `Le menu affiché n'a pas été actualisé suite à une erreur interne.
      Le passage au menu suivant a bien été effectué.
      Les réservations de la semaine ne sont pas modifiées.
      Il est possible qu'elles ne correspondent plus au menu sélectionné en interne.`});
  }
  return res.json({
    message:
      `Le menu suivant a été appliqué et actualisé à partir de la fiche des menus.
    Les réservations de la semaine ne sont pas modifiées.
    Il est possible qu'elles ne correspondent plus au menu affiché.`});
});
// Route POST pour l'upload
app.post('/upload-menu-list', (req, res) => {
  fm.uploadPlanning.single('file')(req, res, async (err) => {
    if (err) {
      // Définit le header Content-Type sur text/plain et renvoie le message d'erreur
      return res.json({ message: err.message });
    }

    const mlfile = await fm.getFileJson(cst.menuListFile);
    let cycleInfos = sutils.getMenusCycles(mlfile);
    if (!cycleInfos)
      cycleInfos = 3;

    if (!await fm.initMenuList(cycleInfos[2]))
      return res.json({ message: "La structure du fichier excel doit correspondre à celle du fichier exemple." });

    const actualCycle = cycleInfos[1]
    const maxCycles = cycleInfos[2]
    if (actualCycle >= maxCycles) {
      fm.initStatsBookingPerMenu()
      fm.initStatsUsagePerMenu()
      fm.writeInLogs('Nouveau fichier planning.xslx défini.')
      return res.json({
        message:
          `Fichier envoyé avec succès.
          L'outil statistique a été rénitialisé.
          Cela se produit lorsque vous changer la liste des menus durant (ou après) le dernier cycle.`});
    }


    fm.writeInLogs('Nouveau fichier planning.xslx défini.')
    return res.json({ message: 'Fichier envoyé avec succès.' });
  });
});
//
app.post('/get-tenant-response-by-mail', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).type("text").send(cst.NotLoginMsg);

  let mail = req.body["Mail"];
  mail = sutils.sanitizeString(mail)
  if (!mail)
    return res.status(500).type("text").send('Entrez un email.')

  const tbfile = await fm.getFileJson(cst.tenantFile);
  const xlsxAttachmentTab = await sutils.getAllTenantBookingForXlsx(tbfile);

  em.sendEmail(mail,
    "Récapitulatif des réservation",
    `<p>Vous trouverez en pièces jointes les différents récapitulatifs de réservations résidents triées par hébergement.</p>
    <p>Vous pouvez toujours consulter les réservations totales en direct sur votre interface.</p>`,
    xlsxAttachmentTab,
    "xlsxTab"
  );

  log.info('Email avec les réservations résidentes en tableau xlsx envoyé');
  return res.json({
    message:
      `Email envoyé !
    Il se peut que le mail soit arrivé dans les spams.
    Si vous n'avez rien reçu, vérifiez l'adresse mail que vous avez donné.`});
});
//
app.get('/get-planning-backup', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  const data = await fm.getFileBuffer(cst.planningBackup);
  if (!data)
    return res.json({ message: "Erreur lors du téléchargement du fichier." });

  // Définir les bons headers HTTP pour un fichier XLSX
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="planning.xlsx"'
  );

  // Envoi du Buffer tel quel, pas de conversion en json
  res.send(data);
})
//
app.post('/submit-cycle-date', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  let data = req.body["Date"];
  data = sutils.sanitizeString(data)
  data = data.replaceAll('-', '/');
  const date = utils.stringToDate(data);
  if (!(date.getDay() === 1))
    return res.json({ message: "Le jour choisi doit être un lundi pour que les menus correspondent." });

  let file = await fm.getFileJson(cst.menuListFile);
  if (!sutils.integrityOfMenuList(file))
    return res.json({ message: "Erreur serveur lors de la lecture du fichier menu-list.json.\nSi le problème persiste, déposer un nouveau fichier des menus valide." });

  file[0].Beginning = data;
  await fm.writeInFile(cst.menuListFile, file);
  return res.json({ message: "Nouvelle date de début défini.\nIl est fortement conseillé de recommencer le cycle des menus." });
});
//
app.post('/submit-cycle-number', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  let data = req.body["Cycles"]
  data = Number(sutils.sanitizeString(data));
  if (data <= 0 || data > 99 || !data)
    return res.json({ message: "Le nombre de cycles envoyé est incorrect (n'entrez pas 0 ou un nombre trop élevé)." });

  let file = await fm.getFileJson(cst.menuListFile);
  if (!sutils.integrityOfMenuList(file))
    return res.json({ message: "Erreur serveur lors de la lecture du fichier menu-list.json.\nSi le problème persiste, déposer un nouveau fichier des menus valide." });

  file[0].cycles = data;
  await fm.writeInFile(cst.menuListFile, file);
  return res.json({ message: "Nouveau nombre de cycles défini." });
});
//
app.post('/get-extern-scan', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  //Récupération de l'historique des scans
  const data_email = req.body["Mail"];
  const email = sutils.sanitizeString(data_email)
  const sl_file = await fm.getFileJson(cst.scanLog)
  const scanArray = sutils.getScanLogByEmail(sl_file, email)
  if (scanArray === 'fileERROR')
    return res.json({ message: 'Échec de la récupération : Erreur serveur' })
  if (scanArray === 'mailERROR')
    return res.json({ message: 'Échec de la récupération :\nLe mail donné ne correspond pas à une réservation' })
  if (scanArray === 'mailNotFoundERROR')
    return res.json({ message: "Échec de la récupération :\nLe mail donné est introuvable dans l'historique des scans" })

  //Conversion du tableau en string pour l'affichage
  let scanString = "";
  const days = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
  const meals = ["Midi: ", " | Soir: "];
  for (let i = 0; i < scanArray.length; i++) {
    scanString += days[i] + "\n"
    const scanDay = scanArray[i]
    for (let j = 0; j < 2; j++) {
      switch (scanDay[j]) {
        case 1:
          scanString += meals[j] + "Scané"
          break;
        case 0:
          scanString += meals[j] + "Non scané (réservé)"
          break;
        default:
          scanString += meals[j] + "Non réservé"
          break;
      }
    }
    scanString += "\n"
  }
  return res.json({ message: scanString });
})
//
app.post('/send-stats-by-mail', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).type("text").send(cst.NotLoginMsg);

  let mail = req.body["Mail"];
  mail = sutils.sanitizeString(mail)
  if (!mail)
    return res.status(500).type("text").send('Entrez un email.')
  let date = req.body["Date"];
  date = sutils.sanitizeString(date)
  if (!mail)
    return res.status(500).type("text").send('Séléctionnez une date.')

  date = date.replaceAll('-', '/')
  const dateObj = utils.stringToDate(date)
  const jsonData = await stats.getGlobalRecap(dateObj)
  const xlsxAttachment = sutils.jsonToXlsx(jsonData)

  em.sendEmail(mail,
    "Récapitulatif statistiques",
    `<p>Vous trouverez en pièce jointe un récapitulatif des statistiques du menu demandé (du lundi au dimanche).</p>
    <p>Vous pouvez toujours consulter les statistiques en direct sur votre interface.</p>`,
    xlsxAttachment,
    "xlsx"
  );

  log.info('Email avec les stats en tableau xlsx envoyé');
  return res.json({
    message:
      `Email envoyé !
    Il se peut que le mail soit arrivé dans les spams.
    Si vous n'avez rien reçu, vérifiez l'adresse mail que vous avez donné.`});
});
//
app.get('/send-qrcode', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkKitchenKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg });

  await sutils.sendQrcode(false)
  return res.json({
    message:
      "Envoi des Qrcodes sans ajouter la facturation\n" +
      "Pas de frais supplémentaires appliqués pour l'utilisation du qrcode"
  });
})

/* ---------------------------
// Requêtes Administrateur
--------------------------- */
app.post('/submit-admin-key', async (req, res) => {
  let key = req.body["key"];  // Récupère les données envoyées
  key = sutils.sanitizeString(key)
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (checkAdminKey(clientKey)) {
    return res.json({ message: "Clé d'accès déjà générée." });
  }

  if (key === cst.adminKey) {
    const newKey = generateRandomString(20)
    ADMIN_KEY_LIST.push(newKey)
    KITCHEN_KEY_LIST.push(newKey)
    TENANT_KEY_LIST.push(newKey)
    return res.json({
      body: newKey,
      message: `La nouvelle clé a été générée.\nVous êtes connecté :\nJusqu'au rafraichissement de la page ou\nJusqu'à la prochaine heure pleine`
    });
  }

  return res.json({ message: 'La clé est incorrecte.' });
})
//
app.post('/change-admin-key', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Récupération et vérification de la clé
  const key = req.body["adminKey"]
  let nKey = sutils.sanitizeString(key)
  const msg = sutils.keyFormatOk(key, nKey)
  if (msg) {
    return res.json({ message: msg })
  }

  //Actualisation du fichier et des variables
  let sifile = await fm.getFileJson(cst.serverInfosFile);
  console.log(cst.adminKey, nKey)
  cst.changeVar("adminKey", nKey)
  sifile["admin"] = nKey
  await fm.writeInFile(cst.serverInfosFile, sifile)

  const toShow = "La clé d'identification administrateur a bien été modifiée.\n" +
    "Nouvelle clé: " + nKey + "\n"
  return res.json({ message: toShow })
})
//
app.post('/change-kitchen-key', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Récupération et vérification de la clé
  const key = req.body["nKey"]
  let nKey = sutils.sanitizeString(key)
  const msg = sutils.keyFormatOk(key, nKey)
  if (msg) {
    return res.json({ message: msg })
  }

  //Actualisation du fichier et des variables
  let serv = await fm.getFileJson(cst.serverInfosFile);
  serv["kitchen"] = nKey
  cst.changeVar("kitchenKey", nKey)
  await fm.writeInFile(cst.serverInfosFile, serv)

  const toShow = "La clé d'identification de la cuisine a bien été modifiée.\n" +
    "Nouvelle clé: " + nKey + "\n"
  return res.json({ message: toShow })
})
//
app.post('/change-site-key', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Récupération et vérification du site
  const site = req.body["site"]
  let siteID = sutils.sanitizeString(site)
  if (!Number.isInteger(Number(siteID)) || siteID === "") {
    return res.json({ message: "Vous devez séléctionner un site valide.\nIdentifiant envoyé: " + site + "\nIl doit être supérieur ou égal à 0 et ne pas dépasser 9." })
  }
  siteID = Number(siteID)

  //Récupération et vérification de la clé
  const siteKey = req.body["newSiteKey"]
  let nSiteKey = sutils.sanitizeString(siteKey)
  const msg = sutils.keyFormatOk(siteKey, nSiteKey)
  if (msg) {
    return res.json({ message: msg })
  }
  let serv = await fm.getFileJson(cst.serverInfosFile);
  if (!serv["site" + siteID + "Key"]) {
    return res.json({ message: "L'identifiant de site envoyé ne correspond à aucun site actuel." })
  }

  //Actualisation du fichier et des variables
  serv["site" + siteID + "Key"] = nSiteKey
  cst.siteKeys[siteID] = nSiteKey
  await fm.writeInFile(cst.serverInfosFile, serv)

  const toShow = "La clé d'identification du site '" + serv["site" + siteID + "Name"] + "' a bien été modifiée.\n" +
    "Nouvelle clé: " + nSiteKey + "\n"
  return res.json({ message: toShow })
})
//
app.post('/delete-site', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Récupération et vérification du site
  const site = req.body["site"]
  let siteID = sutils.sanitizeString(site)
  if (!Number.isInteger(Number(siteID)) || siteID === "") {
    return res.json({ message: "Vous devez séléctionner un site valide.\nIdentifiant envoyé: " + site + "\nIl doit être supérieur ou égal à 0 et ne pas dépasser 9." })
  }
  siteID = Number(siteID)
  if (cst.siteNames.length === 1) {
    return res.json({ message: "Vous ne pouvez pas supprimer tous les comptes gestionnaires.\nVous devez au minimum en conserver un." })
  }

  //Actualisation du fichier et variables
  let sifile = await fm.getFileJson(cst.serverInfosFile)
  const siteName = sifile["site" + siteID + "Name"]
  cst.removeSites.push(siteID)
  await cst.setupSites()
  await sutils.removeTenantBooking(siteID)

  const toShow = "La clé d'identification du site '" + siteName + "' a bien été supprimée.\n" +
    "Les réservations correspondant à ce compte gestionnaire ont été supprimées."
  return res.json({ message: toShow })
})
//
app.post('/create-site-key', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Récupération et vérification du nom
  const site = req.body["siteName"]
  let siteName = sutils.sanitizeString(site)
  if (site !== siteName) {
    return res.json({ message: "Le nom proposé est invalide.\nIl ne faut pas inclure de caractères spéciaux." })
  }
  if (siteName.length < 5 || siteName.length > 30) {
    return res.json({ message: "Le nom proposé est invalide.\nIl faut un nom compris entre 5 et 30 caractères." })
  }
  if (cst.siteNames.includes(siteName)) {
    return res.json({ message: "Le nom proposé est invalide.\nIl faut qu'il soit différent des noms déjà utilisés." })
  }

  //Récupération et vérification de la clé
  const siteKey = req.body["siteKey"]
  let nSiteKey = sutils.sanitizeString(siteKey)
  const msg = sutils.keyFormatOk(siteKey, nSiteKey)
  if (msg) {
    return res.json({ message: msg })
  }

  //Ajout du nom et de la clé dans le fichier
  let serv = await fm.getFileJson(cst.serverInfosFile);
  const len = cst.siteNames.length
  const index = len - 1
  const result = {};
  for (const key in serv) {
    result[key] = serv[key];
    if (key === "site" + index + "Name") {
      result["site" + len + "Key"] = nSiteKey
      result["site" + len + "Name"] = siteName
    }
  }

  //Actualisation du fichier et des variables
  cst.siteKeys.push(nSiteKey)
  cst.siteNames.push(siteName)
  await fm.writeInFile(cst.serverInfosFile, result)

  const toShow = "La clé d'identification du site '" + siteName + "' a bien été créée.\n" +
    "Nouvelle clé: " + nSiteKey + "\n"
  return res.json({ message: toShow })
})
//
app.get('/try-to-restart', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Essaie de redémarrer avec main-controller.js
  try {
    await fetch('http://localhost:4000/restart-server', {
      method: 'POST',
    });
    return res.json({ message: 'Redémarrage demandé avec succès.\nLe serveur va être hors-ligne durant quelque instants.' });

  } catch (error) {
    return res.json({ message: 'Erreur lors du redémarrage du serveur: ' + error.message });
  }
})
//
app.get('/try-to-update', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  //Essaie de redémarrer avec main-controller.js
  try {
    await fetch('http://localhost:4000/update-server', {
      method: 'POST',
    });
    return res.json({ message: 'Mise à jour demandée avec succès.\nLe serveur va être hors-ligne durant une dizaine de secondes.' });

  } catch (error) {
    return res.json({ message: 'Erreur lors du redémarrage du serveur: ' + error.message });
  }
})
//
app.post('/change-billing-receiver', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  let bReceiver = req.body["newBilling"]
  bReceiver = sutils.sanitizeString(bReceiver)

  let sifile = await fm.getFileJson(cst.serverInfosFile)
  if (!sifile) {
    return res.json({ message: "Modification impossible suite à une erreur interne." })
  }
  sifile["billingReceiver"] = bReceiver
  cst.changeVar("billingReceiver", bReceiver)
  await fm.writeInFile(cst.serverInfosFile, sifile)

  return res.json({ message: "L'adresse mail a été modifiée.\nEmail actuel: " + bReceiver })
})
//
app.post('/change-kitchen-receiver', async (req, res) => {
  let clientKey = req.query.key;
  clientKey = sutils.sanitizeString(clientKey)
  if (!checkAdminKey(clientKey))
    return res.status(403).json({ message: cst.NotLoginMsg })

  let kReceiver = req.body["newKitchen"]
  kReceiver = sutils.sanitizeString(kReceiver)

  let sifile = await fm.getFileJson(cst.serverInfosFile)
  if (!sifile) {
    return res.json({ message: "Modification impossible suite à une erreur interne." })
  }
  sifile["kitchenReceiver"] = kReceiver
  cst.changeVar("kitchenReceiver", kReceiver)
  await fm.writeInFile(cst.serverInfosFile, sifile)
  console.log(cst.kitchenReceiver)

  return res.json({ message: "L'adresse mail a été modifiée.\nEmail actuel: " + kReceiver })
})