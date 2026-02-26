const offline = "Serveur hors-ligne.\nRéessayez plus tard."
const NotLogin = `Vous n'êtes pas connecté.\nConnectez-vous à l'aide de la clé.`;

// Annonce du chargement
console.info("Chargement du script utils...");

/* ---------------------------
// Fonctions utilitaires variées (utilisées côté client et côté serveur)
--------------------------- */
/** Obtenir une string YYYY/MM/DD à partir d'un objet Date
 * 
 * @param {Date} date objet Date à convertir en string
 * @returns une string au format année/mois/jour si l'opération réussit, null si non
 */
export function dateToString(date) {
  if (!date || !date.getUTCFullYear() || !date.getMonth() || !date.getDate()) {
    console.error('[ERREUR] Pas de date envoyée ou au mauvais format.');
    console.log(date);
    return null;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}
/** Obtenir un objet Date à partir d'une string YYYY/MM/DD
 * 
 * @param {string} dateString string au format "année/mois/jour"
 * @returns un objet Date si l'opération réussit, null si non
 */
export function stringToDate(dateString) {
  if (!dateString || dateString.length !== 10) {
    console.error(`Erreur pas de date envoyée (${dateString}) ou au mauvais format ("YYYY/MM/DD").`);
    return null;
  }

  const [year, month, day] = dateString.split('/').map(Number);

  if (!year || !month || !day) {
    console.error("Erreur la string envoyée n'est pas au bon format ('YYYY/MM/DD').")
    console.log(dateString)
    return null;
  }

  return new Date(year, month - 1, day, 12, 0, 0);
}
export function sanitizeMenuData(string) {
  if (typeof string !== 'string')
    return null;

  // Liste des caractères à supprimer
  const invalidChars = /[<>`;|$%*#(){}\[\]=^~?!:+_0123456789]/g;

  // Supprime les caractères de la string
  const sanitized = string.replace(invalidChars, '');

  // Limite à 100 caractères
  return sanitized.slice(0, 100);
}
/** Obtenir la string du contenu d'un menu, au format adapté pour un affichage
 * 
 * @param {{}} menuJson menu d'où extraire les informations (format voir menu.json)
 * @returns une string avec les différents composants (entrée, plat, dessert) si l'opération réussit, null si non
 */
export function jsonMenuToString(menuA, menuB) {
  if (!menuA | !menuB) {
    console.error('Erreur menu null ou undefined.')
    console.log(menuA, menuB)
    return null
  }

  let starterA = sanitizeMenuData(menuA.starter)
  let mainA = sanitizeMenuData(menuA.main)
  let dessertA = sanitizeMenuData(menuA.dessert)
  let starterB = sanitizeMenuData(menuB.starter)
  let mainB = sanitizeMenuData(menuB.main)
  let dessertB = sanitizeMenuData(menuB.dessert)


  if (!starterA || !mainA || !dessertA) {
    console.error('Erreur menu non parsé ou incomplet.')
    console.log("Starter: " + starterA + " Main: " + mainA + " Dessert: " + dessertA)
    return null;
  }
  if (!starterB || !mainB || !dessertB) {
    console.error('Erreur menu non parsé ou incomplet.')
    console.log("Starter: " + starterB + " Main: " + mainB + " Dessert: " + dessertB)
    return null;
  }

  let menuCutA = [starterA, mainA, dessertA];
  let menuCutB = [starterB, mainB, dessertB];

  //Inutile avec le warp du container
  // for (let j = 0; j < menuCutA.length; j++) {
  //   menuCutA[j] = cutString(menuCutA[j], 25);
  // }
  // for (let j = 0; j < menuCutB.length; j++) {
  //   menuCutB[j] = cutString(menuCutB[j], 25);
  // }

  return [menuCutA[0] + "\nou\n" + menuCutB[0], [menuCutA[1], menuCutB[1]], menuCutA[2] + "\nou\n" + menuCutB[2]];
}
/** Retourner une string mais avec des lignes de taille inférieurs ou égales à maxSize
 * 
 * @param {string} string string à découper
 * @param {number | null} maxSize taille maximale d'une ligne (15 par défaut)
 * @returns une nouvelle string avec des retours à la ligne (\n) si l'opération réussit, null si non
 */
function cutString(string, maxSize = 15) {
  if (typeof string !== "string" || typeof maxSize !== "number") {
    console.error("Les types des paramètres ne correspondent pas.")
    console.log((typeof string), (typeof maxSize))
    return null
  }

  const words = string.split(' ');
  const lines = [];
  let currentLine = '';

  for (let word of words) {
    if ((currentLine + word).length <= maxSize) {
      currentLine += (currentLine ? ' ' : '') + word;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.join('\n');
}
/** Afficher les menus dans les balises html adaptées à partir de menu.json
 * 
 * @param {MSGBox} mbox objet MSGBox gérant les réponses fetch
 * @param {boolean} nextWeek booléen définissant si les menus voulus sont ceux de la semaine prochaine
 * @returns 
 */
export async function showMenusInPre(mbox, nextWeek) {
  let index = 1
  if (!nextWeek)
    index = 0
  const request = ["/get-menus-string", "/get-menus-string?next=true"]
  const add = ["", "_"]

  const resDate = await fetch(`/get-menu-date?menu=0`)
  const firstDateString = await mbox.processRes(resDate)
  const firstDate = stringToDate(firstDateString)
  if (nextWeek)
    firstDate.setDate(firstDate.getDate() + 7)
  const resMenu = await fetch(request[index])
  const menusJson = await mbox.processRes(resMenu)
  let type = "A"
  for (let i = 0; i < 7; i++) {
    const starterEl = document.getElementById(add[index] + "menu" + i + "0Details")
    const mainAEl = document.getElementById(add[index] + "menu" + i + "10Details")
    const mainBEl = document.getElementById(add[index] + "menu" + i + "11Details")
    const dessertEl = document.getElementById(add[index] + "menu" + i + "2Details")
    const resTab = jsonMenuToString(menusJson["A" + i], menusJson["B" + i])
    const starters = resTab[0]
    let mains = resTab[1]
    const desserts = resTab[2]

    starterEl.textContent = starters
    dessertEl.textContent = desserts
    mainAEl.textContent = mains[0]
    mainBEl.textContent = mains[1]

    let date = new Date(firstDate)
    date.setDate(date.getDate() + i)
    let menuDate = document.getElementById(add[index] + "menu" + i + "Date")
    let dateString = dateToString(date).split("/")
    menuDate.textContent = dateString[2] + "/" + dateString[1]
  }
}
/** Afficher l'état du cycle des menus sur la page cuisine */
export async function showMenuStateInPre() {
  const stateArea = document.getElementById('cycle-state');

  const res = await fetch('/get-menus-state')
  const data = await res.json()
  stateArea.textContent = cutString(data.message, 25);

}

/** Retirer les réservations non valables (faites pour des jours passés ou après 9h le jour même).
 * Ne pas utiliser la valeur de retour de la fonction comme valeur d'écriture dans le fichier
 * @param {[]} menu_choices tableau contenant les choix utilisateurs
 * @returns un tableau modifié où les choix supprimés sont remplacer par "0"
 */
export function removeInvalideChoices(menu_choices) {
  const today = new Date();
  let adjDay = today.getDay();
  if (adjDay === 0)
    adjDay = 6;
  else
    adjDay--;

  for (let i = 0; i <= adjDay; i++) {
    for (let j = 0; j < 2; j++) {
      if (i === adjDay && today.getHours() >= 9)
        menu_choices[i][j] = "0";
      else if (i !== adjDay)
        menu_choices[i][j] = "0";
    }
  }
  return menu_choices;
}
/** Simplifier une string en retirant les accents et majuscules
 * @param {string} string string à simplifier
 * @returns une string sans majuscules ni accents
 */
export function simplifyString(string) {
  return string
    .normalize("NFD")                   // Décompose les caractères accentués (ex: é devient e +  ́)
    .replace(/[\u0300-\u036f]/g, "")      // Supprime les diacritiques (accents)
    .toLowerCase();                     // Convertit en minuscules
}

/** Objet qui a pour rôle de traiter les réponses des requêtes serveurs.
 * Il permet aussi d'afficher du texte dans une balise html 
 */
export class MSGBox {
  /**
   * @param {Document} document DOM tree 
   */
  constructor(document) {
    const div1 = document.createElement('div');
    div1.setAttribute('id', "MsgBoxOverlay")

    const div2 = document.createElement('div');
    div2.setAttribute('id', "MsgBox")

    const p = document.createElement('p');
    p.textContent = 'No Message'

    const button = document.createElement('button')
    button.setAttribute('id', "MsgBoxClose")
    button.textContent = "X"

    div2.appendChild(button)
    div2.appendChild(p)
    div1.appendChild(div2)
    document.body.appendChild(div1);

    this.msgBoxOverlay = div1
    this.msgBox = div2
    this.msgBoxClose = button
    this.lastMSG = "Default message."

    // Utiliser une fonction fléchée pour préserver "this"
    this.msgBoxClose.addEventListener('click', () => {
      this.closeMsgBox();
    });
  }
  /** Récupère le dernier message envoyé */
  getLastMsg() { return this.lastMSG }
  /** Ferme la msg box */
  closeMsgBox() {
    this.msgBoxOverlay.classList.remove("appear");
    this.msgBoxOverlay.classList.add("disappear");
    setTimeout(() => {
      this.msgBoxOverlay.style.display = "none";
      this.msgBox.getElementsByTagName("p")[0].textContent = "";
    }, 250);
  }
  /** Ouvre la msg box avec du texte
   * @param {string} msg message à afficher
   */
  msg(msg) {
    this.msgBoxOverlay.classList.remove("disappear")
    this.msgBoxOverlay.style.display = "flex"
    this.msgBox.getElementsByTagName("p")[0].textContent = msg
    this.msgBoxOverlay.classList.add("appear")
    this.lastMSG = msg
  }
  /** Gère les réponses des fetchs
   * @param {Promise<Response>} response objet reponse envoyer par le fetch
   * @param {boolean} show booléen qui définit si oui ou non on doit afficher le message contenu dans la réponse du fetch
   * @returns {void | {} | []} des données à transmettre si la réponse en contient, void si il n'y a qu'un message dans la réponse
   */
  async processRes(response, show = true) {
    if (response.status == 400) {
      if (show)
        this.msg(offline)
      return
    }
    if (response.status == 403) {
      if (show)
        this.msg(NotLogin)
      return
    }

    let body;
    response = await response.json()
      .then(data => {
        if (data.message) {
          if (show)
            this.msg(data.message);  // Affiche un message de confirmation

          this.lastMSG = data.message
        }

        if (!data.body)
          return
        body = data.body
        return
      })//Erreur inattendue
      .catch(error => {
        if (show)
          this.msg("Erreur Serveur:\n" + error);  // Traite l'erreur ou le message d'arrêt
        return
      });

    return body
  }
}

/** Obtenir un tableau des noms des différents sites d'hébergement enregirstrés*/
export async function getSites() {
  const res = await fetch('get-sites-names')
  const data = await res.json()
  return data.body
}
/** Ajouter les inputs de séléction des différents sites d'hébergement enregirstrés dans une balise avec l'id "targetFormID"
 * 
 * @param {Document} document page html
 * @param {string} n_id nouvel id de la nouvelle balise div avec les inputs
 * @param {string} targetFormID id du form dans lequel ajouter les inputs
 */
export async function setSitesInput(document, n_id, targetFormID) {
  const oldDiv = document.getElementById(n_id)
  if (oldDiv) {
    oldDiv.remove()
  }
  const sitesNames = await getSites()
  const div = document.createElement("div")
  div.setAttribute("class", "CompleteSpaceItem WhiteItem ContainerFlexDirectionX ContainerCenterX")
  div.setAttribute("id", n_id)
  for (let i = 0; i < sitesNames.length; i++) {
    const div2 = document.createElement("div")
    const input = document.createElement("input")
    input.type = "radio"
    input.name = "sites"
    input.value = `${i}`
    input.checked = false
    const p = document.createElement("p")
    p.textContent = sitesNames[i]
    div2.appendChild(input)
    div2.appendChild(p)
    div2.setAttribute("class", "ContainerFlexDirectionX ContainerCenterX")
    div.appendChild(div2)

  }
  const form = document.getElementById(targetFormID)
  form.appendChild(div)
}

/**
 * 
 * @param {Document} document 
 */
export async function addMenus(document, switch_week = true) {
  await fetch("/menus.html")
    .then(response => response.text())
    .then(data => {
      let tempDiv = document.createElement('div');
      tempDiv.innerHTML = data;

      // Récupérer le contenu du body
      const form = tempDiv.getElementsByTagName("form")[0]

      // Dupliquer pour manipuler
      const form1 = document.createElement("form")
      form1.innerHTML = form.innerHTML
      form1.id = "menuForm"
      form1.classList = form.classList

      const form2 = document.createElement("form")
      form2.innerHTML = form.innerHTML
      form2.id = "_menuForm"
      form2.classList = form.classList
      form2.getElementsByClassName("OtherWeek")[0].textContent = "Semaine précédente"

      // Insérer ce contenu dans la div de la page principale
      document.body.appendChild(form1)
      document.body.appendChild(form2)

      //Modification du 2e form
      for (let i = 0; i < 7; i++) {
        const date = document.querySelectorAll("#menu" + i + "Date")[1]
        date.id = "_menu" + i + "Date"

        const cancel = document.querySelectorAll("#clear-J" + i)[1]
        cancel.id = "_clear-J" + i

        const menu0 = document.querySelectorAll("#menu" + i + "0Details")[1]
        menu0.id = "_menu" + i + "0Details"
        const menu10 = document.querySelectorAll("#menu" + i + "10Details")[1]
        menu10.id = "_menu" + i + "10Details"
        const menu11 = document.querySelectorAll("#menu" + i + "11Details")[1]
        menu11.id = "_menu" + i + "11Details"
        const menu2 = document.querySelectorAll("#menu" + i + "2Details")[1]
        menu2.id = "_menu" + i + "2Details"

        const inputs0 = document.getElementsByName("menuChoice" + i + "0")
        const inputs1 = document.getElementsByName("menuChoice" + i + "1")
        const half = inputs0.length / 2
        for (let j = 0; j < half; j++) {
          inputs0[half].setAttribute("name", "_menuChoice" + i + "0")
          inputs1[half].setAttribute("name", "_menuChoice" + i + "1")
        }
      }
      const area = document.querySelectorAll(".MenuToSelect")
      const areaClass = area[0].classList
      const half = area.length / 2
      for (let j = 0; j < half; j++) {

        area[half + j].classList.remove("MenuToSelect")
        area[half + j].classList.add("_MenuToSelect")
      }

      //Suppression des boutons au besoin
      if (!switch_week) {
        for (let i = 0; i < 2; i++) {
          const button = document.querySelector('.OtherWeek');
          button.remove()
        }
      }

    })
    .catch(error => {
      console.error('Erreur lors de la récupération du contenu:', error);
    });
}

/**
 * 
 * @param {Document} document 
 */
export async function addInterfaces(document, id) {
  await fetch("/interfaces.html")
    .then(response => response.text())
    .then(data => {
      //Cacher le message d'instruction
      document.getElementById("msg_connect").style.display = "none"
      let tempDiv = document.createElement('div');

      tempDiv.innerHTML = data;

      // Récupérer le contenu du body
      const content = tempDiv.querySelector("#" + id)
      // Insérer ce contenu dans la div de la page principale
      Array.from(content.children).forEach(element => {
        document.body.appendChild(element)
      });
    })
    .catch(error => {
      console.error('Erreur lors de la récupération du contenu:', error);
    });
}



// Annonce du chargement
console.info("Script utils chargé.");
