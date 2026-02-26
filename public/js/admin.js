import * as utils from './utils.js';

const changeSiteFormID = "changeSiteKey"
const changeSiteInputID = "changeSiteInput"
const deleteSiteFormID = "deleteSiteKey"
const deleteSiteInputID = "deleteSiteInput"

let localKey
let interface_loaded = false

/* ---------------------------
// La logique js est chargée après le DOM de la page
--------------------------- */
document.addEventListener('DOMContentLoaded', async function () {
    // Annonce du chargement côté client
    console.log("Chargement du script client...");

    /* ---------------------------
    // Fonction de la boite de texte
    --------------------------- */
    const mbox = new utils.MSGBox(document)

    /* ---------------------------
    // Login avec la clé
    --------------------------- */
    const formKey = document.getElementById("keyForm")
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
        const res = await fetch(`/submit-admin-key?key=${localKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        })  //Erreur prévisible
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
        await utils.addInterfaces(document, "admin")

        const forecastBooking = document.getElementById("getForecastBooking")
        const forecastUsage = document.getElementById("getForecastUsage")
        const sendStats = document.getElementById("sendStats")
        const getButton = document.getElementById('getResponseButton');
        const getNextButton = document.getElementById('getNextResponseButton')
        const changeKitchen = document.getElementById("changeKitchenKey")
        const changeAdmin = document.getElementById("changeAdminKey")
        const changeSite = document.getElementById(changeSiteFormID)
        const deleteSite = document.getElementById(deleteSiteFormID)
        const createSite = document.getElementById("createSite")
        const restartButton = document.getElementById("restartServer")
        const updateButton = document.getElementById("updateServer")
        const changeBillingReceiver = document.getElementById("changeBillingReceiver")
        const changeKitchenReceiver = document.getElementById("changeKitchenReceiver")

        await refreshSiteInput()
        async function refreshSiteInput() {
            await utils.setSitesInput(document, changeSiteInputID, changeSiteFormID)
            await utils.setSitesInput(document, deleteSiteInputID, deleteSiteFormID)
        }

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
        //Demander au serveur le contenu des réservations
        getButton.addEventListener('click', async () => {
            await mbox.processRes(await fetch(`/get-responses?key=${localKey}`))
        });
        //Demander au serveur le contenu des pré-réservations
        getNextButton.addEventListener('click', async () => {
            await mbox.processRes(await fetch(`/get-next-responses?key=${localKey}`))
        });
        //Demander au serveur de changer la clé adminsitrateur
        changeAdmin.addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            data["adminKey"] = document.getElementById("newAdminKey").value


            const res = await fetch("/change-admin-key?key=" + localKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            })  //Erreur prévisible
            await mbox.processRes(res)
        })
        //Demander au serveur de changer la clé cuisine
        changeKitchen.addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            data["nKey"] = document.getElementById("newKitchenKey").value

            const res = await fetch("/change-kitchen-key?key=" + localKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            })  //Erreur prévisible
            await mbox.processRes(res)
        })
        //Demander au serveur de changer une clé de site d'hébergement
        changeSite.addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Récupérer les données du formulaire
            const formData = new FormData(changeSite);

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            formData.forEach((value, key) => {
                if (!(key === "siteKey") && value !== "") {
                    data["site"] = value;
                    return
                }
            });
            data["newSiteKey"] = document.getElementById("newSiteKey").value

            console.log(data)

            const res = await fetch("/change-site-key?key=" + localKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            })  //Erreur prévisible
            await mbox.processRes(res)
        })
        //Demander au serveur de supprimer une session de site d'hébergement
        deleteSite.addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Récupérer les données du formulaire
            const formData = new FormData(deleteSite);

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            formData.forEach((value, key) => {
                console.log(value)
                if (value !== "") {
                    data["site"] = value;
                    return
                }
            });

            console.log(data)
            const res = await fetch("/delete-site?key=" + localKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            })  //Erreur prévisible
            await mbox.processRes(res)
            await refreshSiteInput()
        })
        //Demander au serveur de créer une session de site d'hébergement
        createSite.addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            data["siteKey"] = document.getElementById("createSiteKey").value
            data["siteName"] = document.getElementById("createSiteName").value

            console.log(data)
            const res = await fetch("/create-site-key?key=" + localKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            })  //Erreur prévisible
            await mbox.processRes(res)
            await refreshSiteInput()
        })
        //Demander au serveur de redémarrer
        restartButton.addEventListener('click', async () => {
            //Demande au serveur une action du controller
            await mbox.processRes(await fetch(`/try-to-restart?key=${localKey}`))
        });
        //Demander au serveur de redémarrer
        updateButton.addEventListener('click', async () => {
            //Demande au serveur une action du controller
            await mbox.processRes(await fetch(`/try-to-update?key=${localKey}`))
        });
        //Demander au serveur de changer le mail de récéption du fichier d'aide à la facturation
        changeBillingReceiver.addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            data["newBilling"] = document.getElementById("newBilling").value

            console.log(data)
            const res = await fetch("/change-billing-receiver?key=" + localKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            })  //Erreur prévisible
            await mbox.processRes(res)
        })
        //Demander au serveur de changer le mail de récéption des récaps quotidiens de réservations
        changeKitchenReceiver.addEventListener('submit', async function (event) {
            event.preventDefault();  // Empêcher l'envoi classique du formulaire

            // Convertir les données du formulaire en un objet JavaScript
            const data = {};
            data["newKitchen"] = document.getElementById("newKitchenReceiver").value

            console.log(data)
            const res = await fetch("/change-kitchen-receiver?key=" + localKey, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            })  //Erreur prévisible
            await mbox.processRes(res)
        })


    }

    // Annonce du chargement côté client
    console.log("Script client chargé.");
})