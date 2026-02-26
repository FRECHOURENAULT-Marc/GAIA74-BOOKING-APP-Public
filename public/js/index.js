import * as utils from './utils.js';

/* ---------------------------
// Variables
--------------------------- */
const shadow = "box-shadow: 0 0 0 0 rgba(255, 255, 255, 0)";
const shadowChecked = "box-shadow: 0 0 0 2px rgb(255, 255, 255)";
const backColor = "rgba(0,0,0,0.2)";
const backColorChecked = "rgba(0,0,0,0.5)";

/* ---------------------------
// La logique js est chargée après le DOM de la page
--------------------------- */
window.addEventListener('DOMContentLoaded', async () => {

  // Annonce du chargement côté client
  console.log("Chargement du script client...");

  await utils.addMenus(document)

  /* ---------------------------
  // Récupération des éléments de la page html
  --------------------------- */
  const formMenu = document.getElementById('menuForm');
  const _formMenu = document.getElementById("_menuForm")
  _formMenu.style.display = "none";
  const redirButton = document.querySelectorAll('.redirPages button');
  const switchWeek = document.getElementsByClassName('OtherWeek');

  /* ---------------------------
  // Fonction de la boite de texte
  --------------------------- */
  const mbox = new utils.MSGBox(document)

  /* ---------------------------
  // Fonctions logiques du form
  --------------------------- */
  //Demander au serveur l'affichage des menus dans les conteneurs <pre>
  await utils.showMenusInPre(mbox, false);
  await utils.showMenusInPre(mbox, true)
  //Envoyer les inputs utilisateur au serveur
  const formArray = [formMenu, _formMenu]
  const toAdd = ["", "_"]
  const inputName = ["menuChoice", "_menuChoice"]
  const request = ["/submit-formMenu", "/submit-formMenu?prebooking=true"]
  for (let i = 0; i < formArray.length; i++) {
    formArray[i].addEventListener('submit', async function (event) {
      event.preventDefault();  // Empêcher l'envoi classique du formulaire

      // Récupérer les données du formulaire
      const formData = new FormData(formArray[i]);

      // Convertir les données du formulaire en un objet JavaScript
      const data = {};
      let hasData = false;
      data["email"] = document.getElementById("email").value
      for (let j = 0; j < 7; j++) {
        const lunch = inputName[i] + j + "0";
        const dinner = inputName[i] + j + "1";

        if (formData.get(lunch) || formData.get(dinner))
          hasData = true;
        data["choice" + j] = [formData.get(lunch), formData.get(dinner)]
      }

      if (!data["email"]) {
        mbox.msg("Entrez une adresse mail.")
        return;
      }
      if (!hasData) {
        mbox.msg("Aucun choix séléctionné.")
        return;
      }
      // Envoyer les données au serveur avec fetch
      const res = await fetch(request[i], {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })
      await mbox.processRes(res)
    });
  }

  /* ---------------------------
  // Fonctions logiques des boutons
  --------------------------- */

  //Intéractions avec les menus (individuellement)
  for (let i = 0; i < formArray.length; i++) {

    //Changer la couleur du menu et input à la sélection
    formArray[i].addEventListener('click', () => {
      const areaClasses = toAdd[i] + "MenuToSelect"
      const areas = document.getElementsByClassName(areaClasses)

      for (let day = 0; day < 7; day++) {
        let inputName1 = toAdd[i] + "menuChoice" + day + "0";
        let inputName2 = toAdd[i] + "menuChoice" + day + "1";
        const input1 = document.getElementsByName(inputName1);
        const input2 = document.getElementsByName(inputName2);
        const area1 = areas[day * 2]
        const area2 = areas[day * 2 + 1]

        if (input1[0].checked || input2[0].checked) {
          area1.style.background = backColorChecked
          area1.style.boxShadow = shadowChecked
        } else {
          area1.style.background = backColor
          area1.style.boxShadow = shadow
        }
        if (input1[1].checked || input2[1].checked) {
          area2.style.background = backColorChecked
          area2.style.boxShadow = shadowChecked
        } else {
          area2.style.background = backColor
          area2.style.boxShadow = shadow
        }
      }
    })
    //Décocher l'input avec le boutton "Annuler"
    for (let day = 0; day < 7; day++) {
      document.getElementById(toAdd[i] + "clear-J" + day).addEventListener('click', () => {
        let radioName1 = toAdd[i] + "menuChoice" + day + "0";
        let radioName2 = toAdd[i] + "menuChoice" + day + "1";
        document.getElementsByName(radioName1)[0].checked = false;
        document.getElementsByName(radioName2)[0].checked = false;
        document.getElementsByName(radioName1)[1].checked = false;
        document.getElementsByName(radioName2)[1].checked = false;
      });
    }
  }
  //Changer de page
  redirButton[0].addEventListener('click', () => {
    window.location.href = '/manage-tenant.html';
  });
  redirButton[1].addEventListener('click', () => {
    window.location.href = '/manage-booking.html';
  });
  redirButton[2].addEventListener('click', () => {
    window.location.href = '/admin.html';
  });
  //Changer de semaine affichée
  switchWeek[0].addEventListener('click', () => {
    document.getElementById("menuForm").style.display = "none";
    document.getElementById("_menuForm").style.display = "block";
  });
  switchWeek[1].addEventListener('click', () => {
    document.getElementById("_menuForm").style.display = "none";
    document.getElementById("menuForm").style.display = "block";
  });

  // Annonce du chargement côté client
  console.log("Script client chargé.");
});


