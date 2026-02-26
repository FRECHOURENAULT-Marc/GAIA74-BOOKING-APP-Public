import * as utils from './utils.js';

const offline = "Serveur hors-ligne.\nRéessayez plus tard."
const NotLogin = `Vous n'êtes pas connecté.\nConnectez-vous à l'aide de la clé.`;

let localKey;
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
  //Demander au serveur de se connecter avec la clé envoyée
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
    const res = await fetch(`/submit-kitchen-key?key=${localKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(data)
    })
    const tmp = await mbox.processRes(res)
    if (tmp) {
      localKey = tmp
      if (!interface_loaded)
        await loadPage()
    }

  });

  /* ---------------------------
  // Chargement de la page si login
  --------------------------- */
  async function loadPage() {

    interface_loaded = true
    await utils.addInterfaces(document, "booking")

    const sendTenantbooking = document.getElementById('sendMailForTenant');
    const sendQrcode = document.getElementById("sendQrcode")
    const dropZone = document.getElementById('drop-zone');
    const planningBackup = document.getElementById('getPlanningBackup');
    const setDate = document.getElementById("sendDate");
    const setCycles = document.getElementById("sendCycles");
    const getExternScan = document.getElementById('getScanForExtern')
    const changePreToBooking = document.getElementById("changePreToBooking")
    const clearButton = document.getElementById('resetButton');
    const clearPreButton = document.getElementById('resetPreButton');
    const getButton = document.getElementById('getResponseButton');
    const getNextButton = document.getElementById('getNextResponseButton')
    const forecastBooking = document.getElementById("getForecastBooking")
    const forecastUsage = document.getElementById("getForecastUsage")
    const sendStats = document.getElementById("sendStats")
    const resetCycles = document.getElementById('resetCycleButton');
    const refreshMenu = document.getElementById('refreshMenuButton');
    const nextWeek = document.getElementById('nextWeekButton');

    await utils.showMenuStateInPre();

    /* ---------------------------
    // Fonctions logiques des boutons
    --------------------------- */
    //Envoyer au serveur l'instruction de vider les données des réservations
    clearButton.addEventListener('click', async () => {
      await mbox.processRes(await fetch(`/clear-booking?key=${localKey}`));
    });
    //Envoyer au serveur l'instruction de vider les données des pré-réservations
    clearPreButton.addEventListener('click', async () => {
      await mbox.processRes(await fetch(`/clear-pre-booking?key=${localKey}`));
    });
    //Demander au serveur le contenu des réservations
    getButton.addEventListener('click', async () => {
      const res = await fetch(`/get-responses?key=${localKey}`)
      await mbox.processRes(res)
    });
    //Demander au serveur le contenu des pré-réservations
    getNextButton.addEventListener('click', async () => {
      const res = await fetch(`/get-next-responses?key=${localKey}`)
      await mbox.processRes(res)
    });
    //Demander au serveur des statistiques sur la répartition des repas à une date 
    forecastBooking.addEventListener('submit', async function (event) {
      event.preventDefault();  // Empêcher l'envoi classique du formulaire

      const data = {
        "Date": new FormData(this).get('date')
      };

      const res = await fetch("/get-forecast-booking?key=" + localKey, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })  //Erreur prévisible
      await mbox.processRes(res)
    })
    //Demander au serveur des statistiques sur le taux d'utilisation des réservations salariés/externes
    forecastUsage.addEventListener('submit', async function (event) {
      event.preventDefault();  // Empêcher l'envoi classique du formulaire

      const data = {
        "Date": new FormData(this).get('date')
      };

      const res = await fetch("/get-forecast-usage?key=" + localKey, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })  //Erreur prévisible
      await mbox.processRes(res)
    })
    //Demander au serveur de passer les pré-réservations comme réservations (supprimer les anciennes réservations)
    changePreToBooking.addEventListener('click', async () => {
      const res = await fetch(`/change-pre-to-booking?key=${localKey}`)
      await mbox.processRes(res)
    });
    //Demander au serveur d'envoyer par mail un excel statistiques
    sendStats.addEventListener('submit', async function (event) {
      event.preventDefault();  // Empêcher l'envoi classique du formulaire

      const data = {
        "Date": new FormData(this).get('date'),
        "Mail": new FormData(this).get('mail')
      };

      const res = await fetch("/send-stats-by-mail?key=" + localKey, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })  //Erreur prévisible
      await mbox.processRes(res)
    })
    //Envoyer au serveur l'instruction de vider les données des pré-réservations
    sendQrcode.addEventListener('click', async () => {
      await mbox.processRes(await fetch(`/send-qrcode?key=${localKey}`));
    });
    //Demander au serveur de remettre menu-list.json à son état intial (comme si c'était le premier jour)
    resetCycles.addEventListener('click', async () => {

      await mbox.processRes(await fetch(`/reset-menu-cycle?key=${localKey}`));
      await utils.showMenuStateInPre();

    });
    //Demander au serveur d'actualiser le menu en ligne (menu.json) avec celui d'actualité dans menu-list.json (actual-menu)
    refreshMenu.addEventListener('click', async () => {

      await mbox.processRes(await fetch(`/refresh-menu-with-list?key=${localKey}`));
      await utils.showMenuStateInPre();

    });
    //Demander au serveur de passer au menu de la semaine suivante
    nextWeek.addEventListener('click', async () => {

      await mbox.processRes(await fetch(`/next-menu?key=${localKey}`));
      await utils.showMenuStateInPre();

    });
    //Demander au serveur d'envoyer le fichier .xlsx des menus pour l'enregistrer
    dropZone.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropZone.classList.remove('DropZoneHover');
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        const formData = new FormData();
        formData.append('file', files[0]);
        const res = await fetch(`/upload-menu-list?key=${localKey}`, {
          method: 'POST',
          body: formData
        });
        await mbox.processRes(res)
      }
    });
    //Afficher un effet pour le hover avec le fichier
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('DropZoneHover');
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('DropZoneHover');
    });
    //Demander au serveur l'envoi par mail des réservations du jour faites par les résidents
    sendTenantbooking.addEventListener('submit', async function (e) {
      e.preventDefault();  // Empêcher l'envoi à vide

      const data = {
        "Mail": new FormData(this).get('mail')
      };

      // Envoyer les données au serveur avec fetch
      const res = await fetch(`/get-tenant-response-by-mail?key=${localKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })
      await mbox.processRes(res)

    });
    //Demander au serveur l'envoi du fichier .xlsx modèle (backup-planning.xlsx)
    planningBackup.addEventListener('click', async () => {
      //Réponse en buffer (pas de json ici)
      const res = await fetch(`/get-planning-backup?key=${localKey}`);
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
      a.download = "planning.xlsx";

      // Ajoute l'élément à la page, simule un clic, puis le retire.
      document.body.appendChild(a);
      a.click();
      a.remove();

      // Révoque l'URL temporaire
      window.URL.revokeObjectURL(url);
    });
    //Demander au serveur de définir la date de début des cycles dans menu-list.json
    setDate.addEventListener('submit', async function (e) {
      e.preventDefault();  // Empêcher l'envoi à vide

      const data = {
        "Date": new FormData(this).get('date')
      };

      // Envoyer les données au serveur avec fetch
      const res = await fetch(`/submit-cycle-date?key=${localKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })
      await mbox.processRes(res)
    });
    //Demander au serveur de définir le nombre maximum de cycles dans menu-list.json (cycles)
    setCycles.addEventListener('submit', async function (e) {
      e.preventDefault();  // Empêcher l'envoi à vide

      const data = {
        "Cycles": new FormData(this).get('maxCycles')
      };

      // Envoyer les données au serveur avec fetch
      const res = await fetch(`/submit-cycle-number?key=${localKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })
      await mbox.processRes(res)
      await utils.showMenuStateInPre()

    });
    //Demander au serveur l'état des réservations d'un salariés/externes (réservé, non réservé, scané ...)
    getExternScan.addEventListener('submit', async function (e) {
      e.preventDefault();  // Empêcher l'envoi à vide

      const data = {
        "Mail": new FormData(this).get('mail')
      };

      // Envoyer les données au serveur avec fetch
      const res = await fetch(`/get-extern-scan?key=${localKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })
      await mbox.processRes(res)

    });

  }

  // Annonce du chargement côté client
  console.log("Script client chargé.");
});
