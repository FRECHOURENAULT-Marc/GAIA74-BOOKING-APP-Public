import * as cst from './const.js';
import * as sutils from './server-utils.js'
import bwipjs from 'bwip-js/node';
import xlsx from 'xlsx';
import { log } from './log-manager.js';
let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

// Annonce du chargement
if(debug)console.info("Chargement du script email-manager...");

//setTimeout(testHTML, 1000)
function testHTML() {
  const content =`
  <p>Ceci est un <strong>mail HTML</strong> envoyé depuis <em>Nodemailer</em>.</p>
  <p style="color: #999;">— Test</p>
`


  const _html = `
    <html>
      <body>${content}</body>
    </html>
`
  const opt = {
    from: cst.mailSender, // L'expéditeur
    to: "frechoumarc0@gmail.com", // L'adresse e-mail du destinataire
    subject: "Test html",
    html: _html,
  }

  // Envoi de l'email
  cst.transporter.sendMail(opt, (error, info) => {
    if (error) {
      log.error('Erreur lors de l\'envoi de l\'e-mail', error);
    } else {
      if(debug)log.success('E-mail envoyé');
    }
  });
}

/* ---------------------------
// Fonctions relatives à l'envoie des mails
--------------------------- */
/** Envoyer un email avec ou sans pièce(s) jointe(s) 
 * @param {buffer} _attachment pièce(s) jointe(s)
 * @param {string} attachtype type de pièce jointe ("png", "xlsx", "xlsxTab")
 */
export function sendEmail(_to, _subject, _html, _attachment = null, attachtype = null) {
  let fileToSend;
  if (attachtype === 'png') {
    // Configurer le contenu du mail
    fileToSend = [
      {
        filename: 'codebarre.png',  // Nom du fichier joint
        content: _attachment,     // Contenu de l'image (le buffer généré par bwipjs)
        encoding: 'base64'          // Encodage base64 pour l'image
      }
    ]
  }
  else if (attachtype === 'xlsx') {
    // Configurer le contenu du mail
    const buffer = xlsx.write(_attachment, { type: "buffer", bookType: "xlsx" });
    fileToSend = [
      {
        filename: "Recap-réservations.xlsx",
        content: buffer,
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }
    ]
  }
  else if (attachtype === 'xlsxTab') {
    // Configurer le contenu du mail
    let attachmentTab = sutils.createXlsxTab(_attachment);
    fileToSend = attachmentTab;
  }

  let mailOptions;
  if (!fileToSend) {
    mailOptions = {
      from: cst.mailSender, // L'expéditeur
      to: _to, // L'adresse e-mail du destinataire
      subject: _subject,
      html: _html
    }
  } else {
    mailOptions = {
      from: cst.mailSender, // L'expéditeur
      to: _to, // L'adresse e-mail du destinataire
      subject: _subject,
      html: _html,
      attachments: fileToSend
    }
  }

  // Envoi de l'email
  cst.transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      log.error('Erreur lors de l\'envoi de l\'e-mail', error);
    } else {
      if(debug)log.success('E-mail envoyé');
    }
  });
}
/**Créer un code-barres sous forme de buffer (QRCode)
 * @param {string} data données à encoder après l'url `cst.scanRequest`
 * @returns {Promise<buffer>} un buffer contenant les données du qrcode si l'opération réussit, null si non
 */
export async function generateQrcode(data) {
  const qrData = `${cst.scanRequest}${data}`;  // Ton URL ou texte à encoder dans le QR code
  try {
    // Utilisation de la promesse avec async/await
    const buffer = await bwipjs.toBuffer({
      bcid: 'qrcode',    // Le type de code-barres (EAN13, CODE128, etc.)
      text: qrData,  // Le texte à encoder dans le code-barres
      scale: 5,         // Échelle du code-barres
      backgroundcolor: '#ffffff',
      barcolorColor: '#000000',
    });

    // Faire quelque chose avec le buffer, comme l'enregistrer dans un fichier ou l'envoyer en réponse
    if(debug)log.success('Code-barres généré !');
    return buffer;

  } catch (error) {
    log.error('Erreur lors de la génération du code-barres', error);
    return null;
  }
}
/** Générer un code-barres et l'envoyer par mail
 * @param {string} data données à encoder après l'url `cst.scanRequest`
 * @param {string} receiver adresse mail de destinataire 
 */
export async function sendBookingMail(receiver, data) {
  await generateQrcode(data)
    .then((barcodeBuffer) => {
      sendEmail(
        receiver,
        'Réservation repas',
        `<p>Bonjour,</p>
        <p>Nous confirmons votre réservation de repas.</p>
        <p>Conservez le QrCode joint, il vous sera demandé en tant que ticket de restauration.</p>
        <p>Ne le partagez à personne, il est personnel et à usage unique.</p>
        <p>Cordialement,</p>
        <p>GAIA.</p>`,
        barcodeBuffer,
        'png')
      log.success("Email avec qrcode envoyé avec succès")
    })
    .catch((err) => {
      log.error('Erreur lors de la génération du code-barres', err);
    });
}
/** Générer un tableau xlsx pour facturation et l'envoyer par mail
 * @param {[]} data données provenant de billing.json formatées pour xlsx, à convertir en xlsx 
 * @param {string} receiver adresse mail de destinataire par défaut `cst.billingReceiver`
 */
export async function sendBillingsMail(data, receiver = cst.billingReceiver) {
  // Créer le classeur Excel en mémoire
  const worksheet = xlsx.utils.json_to_sheet(data);
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, "Utilisateurs");

  sendEmail(receiver,
    "Feuille pour facturation repas",
    `<p>Bonjour,</p>
    <p>Voici la feuille qui récapitule toutes les réservations effectives (compteés comme utilisées).</p>
    <p>*Conservez précisement l'exmeplaire du fichier, les données sur le serveur sont supprimées après l'envoi.</p>`,
    workbook,
    "xlsx");
  log.success("Email avec aide à la facture envoyé avec succès")
}
/** Vérifier si un mail existe dans mails.json
 * @param {[]} file données extraites de mails.json
 * @returns true si le mail est dans le fichier, false si non
*/
export function checkMails(file, mail) {
  if (!file) {
    log.error('Le fichier mails.json est falsy', file);
    return false;
  }

  const result = file.find(item => item === mail);
  if (!result) {
    log.warn('Le mail cherché est introuvable dans le fichier mails.json', mail);
    return false;
  }
  if(debug)log.success('Le mail a été trouvé dans le fichier mails.json', mail);
  return true;
}


// Annonce du chargement
if(debug)console.info("Script email-manager chargé.");