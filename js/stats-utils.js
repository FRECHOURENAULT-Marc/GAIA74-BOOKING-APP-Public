import * as cst from './const.js'
import * as sutils from './server-utils.js'
import * as fm from './file-manager.js'
import { log } from './log-manager.js'
let debug; if (process.env.DEBUG === "true") { debug = true } else { debug = false }

if (debug) console.log("Chargement du script stats-utils...")

/* ---------------------------
/* Fonctions de récupération
--------------------------- */

/** Obtenir les stats enregistrées [nombre repas A midi, et soir] & [nombre repas B midi, et soir]
 * @param {number} menuId index du menu dans booking-per-menu.json
 * @param {number} day index du jour de la semaine (lundi: 0, dimanche: 6)
 * @param {boolean} simplify false pour obtenir les données fichier (4 données), true pour avoir les données chiffrés (2 données) 
 * @returns {Promise<[[number,number],[number,number]]> | Promise<[number,number]> | Promise<null>} données si l'opération réussit, null si non
 */
export async function getBooking(menuId, day = sutils.getDay(), simplify = false) {
    const sbfile = await fm.getFileJson(cst.statsBookingPerMenu)
    if (!sbfile) {
        log.error("Fichier booking-per-menu.json falsy")
        console.log(sbfile)
        return null
    }
    if (menuId > 2 || menuId < 0) {
        log.error("Le paramètre menuId est incorrect", menuId)
        return null
    }
    if (day > 6 || day < 0) {
        log.error("Le paramètre day est incorrect", day)
        return null
    }
    if (!sbfile[menuId] || !sbfile[menuId][day]) {
        log.error("Structure du fichier booking-per-menu.json incorrecte")
        console.log(sbfile)
        return null
    }

    if (!simplify)
        return sbfile[menuId][day]

    const mealDay = sbfile[menuId][day]
    const countA = mealDay[0][0] + mealDay[0][1]
    const countB = mealDay[1][0] + mealDay[1][1]
    return [countA, countB]
}

/** Obtenir la moyenne enregistrée [nombre repas A, et B] pour le menu d'une journée
 * @param {number} menuId index du menu dans booking-per-menu-average.json
 * @param {number} day index du jour de la semaine (lundi: 0, dimanche: 6)
 * @returns {Promise<[number,number]> | Promise<null>} données si l'opération réussit, null si non
 */
export async function getBookingAverage(menuId, day = sutils.getDay()) {
    const safile = await fm.getFileJson(cst.statsBookingAverage)
    if (!safile) {
        log.error("Fichier booking-per-menu-average.json falsy")
        console.log(safile)
        return null
    }
    if (menuId > 2 || menuId < 0) {
        log.error("Le paramètre menuId est incorrect", menuId)
        return null
    }
    if (day > 6 || day < 0) {
        log.error("Le paramètre day est incorrect", day)
        return null
    }
    if (!safile[menuId] || !safile[menuId][day]) {
        log.error("Structure du fichier booking-per-menu-average.json incorrecte")
        console.log(safile)
        return null
    }
    return safile[menuId][day]
}

/** Obtenir le pourcentage d'utilisation pour le menu d'un jour de la semaine
 * @param {number} menuId index du menu dans booking-usage-per-menu.json
 * @param {number} day index du jour de la semaine (lundi: 0, dimanche: 6)
 * @returns {Promise<[percentLunch, percentDinner]>} statistiques si l'opération réussit, null si aucune donnée trouvée/enregistrée
 */
export async function getBookingUsage(menuId, day = sutils.getDay()) {
    const bufile = await fm.getFileJson(cst.statsUsagePerMenu)
    if (!bufile) {
        await fm.initStatsUsagePerMenu();
    }
    if (!bufile[menuId]) {
        console.warn("Le menu (id: " + menuId + ") demandé n'a pas de données stockées(% d'utilisation).\nIl est probable que le menu n'ait pas encore eu de réservation externes auparavant.")
        return null
    }
    const usageMenu = bufile[menuId]
    if (!usageMenu[day]) {
        console.warn("Le menu (id: " + menuId + ") et le jour (id: " + day + ") demandé n'ont pas de données stockées(% d'utilisation).\nIl est probable que le menu n'ait pas encore eu de réservation externes auparavant.")
        return null
    }
    return usageMenu[day]
}

/** Obtenir les données saines de booking-per-menu.json et booking-per-menu-average.json 
 * 
 * @param {[]} sbfile données extraites de booking-per-menu.json
 * @param {[]} safile données extraites de booking-per-menu-average.json
 * @returns {number[][][][]} tableau de --> menu(ID) -> jour(0 à 6) -> ``[A, B], [avA, avB]``
 */
function getBookingPerMenuAndAverage(sbfile, safile) {

    if (!safile) {
        fm.initStatsBookingAverage()
        safile = []
    }

    if (!sbfile) {
        fm.initStatsBookingPerMenu()
        sbfile = []
    }

    let result = []
    for (let menuID = 0; menuID < 3; menuID++) {
        if (!safile[menuID])
            safile[menuID] = []
        const avMenuStats = safile[menuID]
        if (!sbfile[menuID])
            sbfile[menuID] = []
        const menuStats = sbfile[menuID]

        let menuResult = []

        for (let day = 0; day < 7; day++) {
            let mealA
            let mealB
            let avMealA
            let avMealB
            let mealDay
            let avMealDay
            let dayResult = []
            if (!avMenuStats[day] && !menuStats[day]) {
                avMenuStats[day] = [0, 0]
                menuStats[day] = [[0, 0], [0, 0]]
                log.warn("Aucune donnée du nombre de réservations pour le jour " + day + " du menu " + menuID)
                dayResult = [0, 0]
                menuResult.push(dayResult)
                continue;
            }

            if (!avMenuStats[day]) {
                avMenuStats[day] = [0, 0]

                mealDay = menuStats[day]
                mealA = mealDay[0][0] + mealDay[0][1]
                mealB = mealDay[1][0] + mealDay[1][1]
                dayResult = [mealA, mealB]
                log.warn("Pas de moyenne du nombre de réservations enregistrée pour le jour " + day + " du menu " + menuID)
                menuResult.push(dayResult)
                continue
            }
            avMealDay = avMenuStats[day]

            if (!menuStats[day]) {
                menuStats[day] = [[0, 0], [0, 0]]

                avMealA = avMealDay[0]
                avMealB = avMealDay[1]
                dayResult = [avMealA, avMealB]
                log.warn("Aucune donnée du nombre de réservations à ajouter pour le jour " + day + " du menu " + menuID)
                menuResult.push(dayResult)
                continue
            }
            mealDay = menuStats[day]

            mealA = mealDay[0][0] + mealDay[0][1]
            mealB = mealDay[1][0] + mealDay[1][1]
            avMealA = avMealDay[0]
            avMealB = avMealDay[1]

            dayResult = [
                [mealA, mealB], [avMealA, avMealB]
            ]
            menuResult.push(dayResult)

        }
        result.push(menuResult)
    }
    return result
}

/* ---------------------------
/* Fonctions utilitaires
--------------------------- */

export function round(float) { return Math.round(10 * float) / 10 }

/** Obtenir [pourcentage repas A] & [pourcentage repas B].
 * 
 * Calculé rapport au total du repas (midi A + midi B ou soir A + soir B)
 * 
 * @param {[countA, countB]} countAB [nombre de repas A, nombre de repas B]
 * @returns {[float, float, number] | [0, 0, 0]} statistiques si l'opération réussit, [0, 0, 0] si non
 */
export function getPercent(countAB) {
    // Vérifications
    if ((!countAB[0] && countAB[0] !== 0) || (!countAB[1] && countAB[1] !== 0)) {
        log.error("Le tableau doit contenir les 2 éléments (nombre de repas A et nombre de repas B)", "[" + countAB[0] + ", " + countAB[1] + "]")
        return [0, 0, 0]
    }
    if (countAB[0] + countAB[1] === 0) {
        log.error("La somme des 2 éléments (nombre de repas A et nombre de repas B) ne doit pas faire 0", "[" + countAB[0] + ", " + countAB[1] + "]")
        return [0, 0, 0]
    }
    // Calculs
    const total = countAB[0] + countAB[1]
    let percentA = 100 * countAB[0] / total
    percentA = round(percentA)
    let percentB = 100 * countAB[1] / total
    percentB = round(percentB)

    return [percentA, percentB, total]
}

/** Lisser la moyenne du nombre de réservation avec les réservation de la semaine
 * 
 * @param {[]} sbfile données extraites de booking-per-menu.json
 * @param {[]} safile données extraites de booking-per-menu-average.json
 */
export async function smoothAverage(sbfile, safile) {

    const data = getBookingPerMenuAndAverage(sbfile, safile)

    let result = []
    data.forEach(menu => {
        let menuResult = []
        menu.forEach(day => {
            const dayResult = [
                Math.round((day[0][0] + day[1][0]) / 2), Math.round((day[0][1] + day[1][1]) / 2)
            ]
            menuResult.push(dayResult)
        });
        result.push(menuResult)
    });
    await fm.writeInFile(cst.statsBookingAverage, result)
}

/** Obtenir la différence entre la moyenne et la dernière semaine enregistrée
 * 
 * @param {number} menuId index du menu
 * @param {number} day index du jour de la semaine (lundi: 0, dimanche: 6)
 * @returns {Promise<[diffA, diffB]> | Promise<null>} différence entre average et la dernière semaine enregistrée [diffA, diffB]
 */
export async function getDiffAverageDay(menuId, day = sutils.getDay()) {
    const sbfile = await fm.getFileJson(cst.statsBookingPerMenu)
    const safile = await fm.getFileJson(cst.statsBookingAverage)
    const data = getBookingPerMenuAndAverage(sbfile, safile)

    if (!data[menuId]) {
        console.warn("Le menu (id: " + menuId + ") demandé n'a pas de données stockées(nombre de repas)")
        return null
    }
    const menu = data[menuId]
    if (!menu[day]) {
        console.warn("Le menu (id: " + menuId + ") et le jour (id: " + day + ") demandé n'ont pas de données stockées(nombre de repas)")
        return null
    }
    const mealsDay = menu[day]

    const diffA = mealsDay[0][0] - mealsDay[1][0]
    const diffB = mealsDay[0][1] - mealsDay[1][1]

    return [diffA, diffB]
}
/** Obtenir les différences (chiffres) entre les moyennes et les dernières semaines enregistrées
 * 
 * @param {[]} sbfile données extraites de booking-per-menu.json
 * @param {[]} safile données extraites de booking-per-menu-average.json
 * @returns {number[][][]} tableau de --> menu(ID) -> jour(0 à 6) -> ``[A - avA, B - avB]``
 */
export async function getDiffAverageAll(sbfile, safile) {

    const data = getBookingPerMenuAndAverage(sbfile, safile)

    let result = []
    data.forEach(menu => {
        let menuResult = []
        menu.forEach(day => {
            const A = day[0][0]
            const avA = day[1][0]
            const B = day[0][1]
            const avB = day[1][1]

            const diffA_avA = A - avA
            const diffB_avB = B - avB

            const dayResult = [
                diffA_avA, diffB_avB
            ]
            menuResult.push(dayResult)
        });
        result.push(menuResult)
    });
    return result
}

/** Obtenir un récapitulatif des stats d'une semaine en un json formaté pour xlsx
 * 
 * @param {Date} date objet Date permettant d'en déduire la semaine voulue
 * @returns tableau d'objets formaté pour la conversion en xlsx
 */
export async function getGlobalRecap(date) {
    const mlfile = await fm.getFileJson(cst.menuListFile)
    const m_file = await fm.getFileJson(cst.menuFile)
    const menuID = sutils.menuIDAtDate(mlfile, m_file, date)
    log.info("Menu demandé: " + (menuID + 1))
    let recap = []
    for (let day = 0; day < 7; day++) {

        const ABmeal = await getBooking(menuID, day, true)
        const avABmeal = await getBookingAverage(menuID, day)
        const avTotal = avABmeal[0] + avABmeal[1]
        const ABpercent = getPercent(ABmeal)
        const mealTotal = ABpercent[2]
        const diff = await getTrend(menuID, day)
        const usage = await getBookingUsage(menuID, day)
        const avUsage = Math.round(((usage[0] + usage[1]) / 2))

        const oneDay = {
            "Réservations (repas)": mealTotal,
            "Moyenne": avTotal,
            "Répartition A/B (repas)": ABmeal[0] + "/" + ABmeal[1],
            "Répartition A/B (%)": ABpercent[0] + "/" + ABpercent[1],
            "Tendance A (repas)": diff[0],
            "Tendance B (repas)": diff[1],
            "Utilisation (% des salariés/externes inscrits)": avUsage
        }
        recap.push(oneDay)
    }
    return recap
}

/** Obtenir la tendance d'évolution (texte) des réservations A et B pour une journée
 * 
 * @param {number} menuID ID du menu souhaité (0 à 2)
 * @param {number} day index du jour de la semaine (0 à 6)
 * @returns {[evoA, evoB]} tableau avec des strings expliquant les évolutions par rapport à la moyenne
 */
export async function getTrend(menuID, day) {
    const symbol = ["+", "", "Stable"]
    const diff = await getDiffAverageDay(menuID, day)
    let trendA
    let trendB
    if (!diff) {
        log.warn("Pas de différence entre moyennes et anciennes données sur le repas du menu " + menuID + " jour " + day, diff)
    } else {
        trendA = symbol[0] + diff[0]
        trendB = symbol[0] + diff[1]
        if (diff[0] < 0)
            trendA = symbol[1] + diff[0]
        if (diff[1] < 0)
            trendB = symbol[1] + diff[1]
        if (diff[0] === 0)
            trendA = symbol[2]
        if (diff[1] === 0)
            trendB = symbol[2]
    }
    return [trendA, trendB]
}



if (debug) console.log("Script stats-utils chargé.")