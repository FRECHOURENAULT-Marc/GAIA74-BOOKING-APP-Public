import * as utils from './utils.js';

const offline = "Serveur hors-ligne.\nRéessayez plus tard."
const NotLogin = `Vous n'êtes pas connecté.\nConnectez-vous à l'aide de la clé.`;

let localKey;
let siteKey;
let interface_loaded = false

window.addEventListener('DOMContentLoaded', async () => {

  console.log("Chargement du script client...");

  /* ---------------------------
  // Fonction de la boite de texte
  --------------------------- */
  const mbox = new utils.MSGBox(document)

  /* ---------------------------
  // Login avec la clé
  --------------------------- */
  const formKey = document.getElementById('keyForm');
  //Demander la connexion avec la clé envoyée
  formKey.addEventListener('submit', async function (event) {
    event.preventDefault();  // Empêcher l'envoi classique du formulaire

    // Récupérer les données du formulaire
    const formData = new FormData(formKey);

    // Convertir les données du formulaire en un objet JavaScript
    const data = {};
    formData.forEach((value, key) => {
      data[key] = value;
    });

    // Envoyer les données au serveur avec fetch
    const res = await fetch(`/submit-tenant-key?site=${siteKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(data)
    })
    const tmp = await mbox.processRes(res)
    if (tmp) {
      localKey = tmp
      if(!interface_loaded)
        await loadPage()
    }
    if (!localKey)
      return
    siteKey = data["key"]
    console.log("Clé d'accès temporaire: "+localKey)
    console.log("Clé de site: "+siteKey)
  });

  /* ---------------------------
  // Chargement de la page si login
  --------------------------- */
  async function loadPage() {

    interface_loaded = true
    await utils.addInterfaces(document, "tenant")

    const dropZone = document.getElementById('drop-zone');
    const _dropZone = document.getElementById('_drop-zone')
    const zones = [dropZone, _dropZone]
    const preBooking = ["", "true"]
    const tenantBackup = document.getElementById('getTenantBackup');
    const clearTenant = document.getElementById("clearTenant")

    /* ---------------------------
    // Fonctions logiques des boutons
    --------------------------- */

    //Envoyer le fichier .xlsx des tenant-booking pour enregistrer les réservations d'un site
    for (let i = 0; i < zones.length; i++) {
      const zone = zones[i]
      zone.addEventListener('drop', async (e) => {
        e.preventDefault();
        dropZone.classList.remove('DropZoneHover');
        const files = e.dataTransfer.files;
        if (files.length <= 0) {
          mbox.msg("Le fichier donné est vide (taille de 0).");
          return;
        }
        const formData = new FormData();
        formData.append('file', files[0]);
        const res = await fetch(`/submit-tenant-booking?key=${localKey}&siteKey=${siteKey}&prebooking=${preBooking[i]}`, {
          method: 'POST',
          body: formData
        })
        await mbox.processRes(res)
      });

      zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('DropZoneHover');
      });
      zone.addEventListener('dragleave', () => {
        zone.classList.remove('DropZoneHover');
      });


    }
    //Demander l'envoi du fichier .xlsx modèle (backup-tenant.xlsx)
    tenantBackup.addEventListener('click', async () => {
      const res = await fetch(`/get-tenant-backup?key=${localKey}`);
      if (res.status == 400) {
        mbox.msg(offline)
        return
      }
      if (res.status == 403) {
        mbox.msg(NotLogin)
        return
      }
      // Convertit la réponse en Blob
      const blob = await res.blob();

      // Crée un URL temporaire pour le Blob
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      // Nom du fichier à télécharger
      a.download = "réservations.xlsx";

      // Ajoute l'élément à la page, simule un clic, puis le retire.
      document.body.appendChild(a);
      a.click();
      a.remove();

      // Révoque l'URL temporaire
      window.URL.revokeObjectURL(url);
    });
    //
    clearTenant.addEventListener('click', async () => {
      const res = await fetch(`clear-tenant/?key=${localKey}&siteKey=${siteKey}`);
      mbox.processRes(res)
    });
  }



  // Annonce du chargement côté client
  console.log("Script client chargé.");
});