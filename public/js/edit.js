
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
document.addEventListener('DOMContentLoaded', async function () {

    // Annonce du chargement côté client
    console.log("Chargement du script client...");

    await utils.addMenus(document, false)

    // Récupération des éléments de la page html
    const formMenu = document.getElementById('menuForm');
    const _formMenu = document.getElementById("_menuForm")
    const inputName = ["menuChoice", "_menuChoice"]

    //const switchWeek = document.getElementsByClassName('OtherWeek');

    /* ---------------------------
    // Fonction de la boite de texte
    --------------------------- */
    const mbox = new utils.MSGBox(document)

    // Récupération des paramètres URL
    const params = new URLSearchParams(window.location.search);
    const id = params.get('ID') || null;
    //Stockage de l'id de la réservation
    //Récupération de la réservation/pre-réservation puis affichage du menu correspondant 
    let booking;
    let index;
    await fetch(`/get-one-booking?ID=${id}`)
        .then(response => {
            if (!response.ok) {
                mbox.msg('Erreur : Aucune réservation trouvée avec cet identifiant.');
                window.location.href = './404.html';
                return
            }
            // Sinon, on retourne la réponse pour qu'elle puisse être utilisée dans le suivant
            return response.json();
        })
        .then(data => {
            booking = data.body
            console.log('Données reçues:', booking);
            if (data.prebooking !== true) {
                _formMenu.style.display = "none";
                formMenu.style.display = "block";
                index = 0
            }
            else {
                formMenu.style.display = "none";
                _formMenu.style.display = "block";
                index = 1
            }

        })
        .catch(error => {
            // Gestion d'erreur générale si quelque chose échoue (réseau, parse JSON, etc.)
            console.error('Erreur lors de la récupération des données:', error);
        });

    /* ---------------------------
    // Fonctions logiques du form
    --------------------------- */
    //Demander au serveur l'affichage des menus dans les balises html
    await utils.showMenusInPre(mbox, false)
    await utils.showMenusInPre(mbox, true)

    //Pre-séléction des inputs
    const formArray = [formMenu, _formMenu]
    const meal = booking.Repas;
    const toAdd = ["", "_"]
    for (let i = index; i < index + 1; i++) {
        const areaClasses = toAdd[i] + "MenuToSelect"
        const areas = document.getElementsByClassName(areaClasses)

        for (let day = 0; day < 7; day++) {
            let inputName1 = toAdd[i] + "menuChoice" + day + "0";
            let inputName2 = toAdd[i] + "menuChoice" + day + "1";
            const input1 = document.getElementsByName(inputName1);
            const input2 = document.getElementsByName(inputName2);
            const area1 = areas[day * 2]
            const area2 = areas[day * 2 + 1]

            if (meal[day][0] == "A") {
                area1.style.background = backColorChecked
                area1.style.boxShadow = shadowChecked
                input1[0].checked = true
            } if (meal[day][1] == "A") {
                area1.style.background = backColorChecked
                area1.style.boxShadow = shadowChecked
                input2[0].checked = true
            } if (meal[day][0] != "A" && meal[day][1] != "A") {
                area1.style.background = backColor
                area1.style.boxShadow = shadow
            }
            if (meal[day][0] == "B") {
                area2.style.background = backColorChecked
                area2.style.boxShadow = shadowChecked
                input1[1].checked = true
            } if (meal[day][1] == "B") {
                area2.style.background = backColorChecked
                area2.style.boxShadow = shadowChecked
                input2[1].checked = true
            } if (meal[day][0] != "B" && meal[day][1] != "B") {
                area2.style.background = backColor
                area2.style.boxShadow = shadow
            }
        }

    }


    //Envoyer les inputs utilisateur au serveur
    const request = ["/submit-edit-booking", "/submit-edit-booking?prebooking=true"]
    for (let i = 0; i < formArray.length; i++) {
        formArray[i].addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Récupérer les données du formulaire
            const formData = new FormData(formArray[i]);

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            let hasData = false;
            data["IdArea"] = id;
            for (let j = 0; j < 7; j++) {
                const lunch = inputName[i] + j + "0";
                const dinner = inputName[i] + j + "1";

                let lChoice = formData.get(lunch);
                let dChoice = formData.get(dinner);
                let meal = [booking.Repas[j][0], booking.Repas[j][1]]
                if (meal[0] === "")
                    meal[0] = null
                if (meal[1] === "")
                    meal[1] = null

                if (meal[0] != lChoice || meal[1] != dChoice)
                    hasData = true;
                if (meal[0] != lChoice && lChoice == null) {
                    lChoice = "0"
                    hasData = true;
                }
                if (meal[1] != dChoice && dChoice == null) {
                    dChoice = "0"
                    hasData = true;
                }

                data["choice" + j] = [lChoice, dChoice]
            }
            if (!hasData) {
                mbox.msg("Aucune modification apportée.\nPour modifier vos choix, cochez ou décochez des cases.")
                return;
            }
            console.log(data)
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

    // Annonce du chargement côté client
    console.log("Script client chargé.");
});