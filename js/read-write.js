import fsp from 'fs/promises';
import fs from 'fs'
import path from "path";
import { fileURLToPath } from "url";
import * as utils from '../public/js/utils.js'


const FILENAME = fileURLToPath(import.meta.url);
const DIRNAME = path.dirname(FILENAME);
const COMPLETEPATH = path.join(DIRNAME, "../")
let DEBUG; if (process.env.DEBUG === "true") { DEBUG = true } else { DEBUG = false }

/**
 * Récupérer le contenu d'un fichier (formaté en json) et retourner un objet json
 * @param {string} path chemin vers le fichier à lire
 * @returns {Promise<[]> | Promise<null>} un objet json parsé si l'opération réussi, null si non
 */
export async function getFileJson(path) {

  try {
    //read
    const data = await fsp.readFile(path, 'utf8');
    //debug
    if (DEBUG) {
      console.log("Contenu brut: " + data)
      console.log("Chemin: " + path)
    }
    writeInLogs('Chemin: ' + path + "\nContenu brut: " + data)
    //string to json
    const organize = JSON.parse(data)
    return organize;
  } catch (err) {
    //debug
    console.error('Problème de lecture du JSON: ' + path);
    console.log(err.message);
    writeInLogs('Problème de lecture du JSON: ' + path + "\n" + err.message)
    return null;
  }
}
/**
 * Récupérer le contenu d'un fichier et retourner ses données dans un buffer binaire
 * @param {string} path chemin vers le fichier à lire
 * @returns {Promise<buffer> | Promise<null>} un buffer si l'opération réussi, null si non
 */
export async function getFileBuffer(path) {
  try {
    //read
    const data = await fsp.readFile(path);
    //debug
    if (DEBUG) {
      console.log("Contenu brut: " + data)
      console.log("Chemin: " + path)
    }
    writeInLogs('Chemin: ' + path + "\nContenu brut: " + data)
    return data;
  } catch (err) {
    //debug
    console.error('Problème de lecture du fichier', err.message);
    writeInLogs('Problème de lecture du fichier: ' + path + "\n" + err.message)
    return null;
  }
}

/**
 * Réécrire le contenu d'un fichier à partir d'un objet Json
 * @param {string} path chemin vers le fichier à réécrire
 * @param {[] | {}} data données json ou string (primitive) à écrire
 * @returns {Promise<boolean>} true si l'opération réussi false si non
 */
export async function writeInFile(path, data) {
  //convert object for writing
  if (typeof data === "object")
    data = JSON.stringify(data, null, 2)

  //write in tmp file
  const tmp_path = path + '.tmp';
  await fsp.writeFile(tmp_path, data, 'utf8');

  try {
    //rename (replace original file)
    await fsp.rename(tmp_path, path);
    //debug
    if (DEBUG) {
      console.log("Contenu: " + data)
      console.log("Fichier réécrit: " + path)
    }
    writeInLogs('Fichier réécrit: ' + path + "\nContenu: " + data)
    return true
  } catch (err) {
    //debug
    console.error(`Erreur lors du renommage: ${err.message}`);
    writeInLogs("Problème de renommage du fichier: " + path + "\n" + err.message)
    // clear tmp file (original not edited) if rename failed
    await fsp.unlink(tmp_path);
    return false
  }
}
// export async function writeInFile(pathToFile, content) {
//   try {
//     await fsp.writeFile(pathToFile, JSON.stringify(content, null, 2))
//     return true
//   }
//   catch (err) {
//     console.error("Erreur lors de l'écriture dans le fichier: " + pathToFile)
//     console.log(err.message);
//     return false
//   }
//   // await fsp.writeFile(pathToFile, JSON.stringify(content, null, 2), (err) => {
//   //   if (err) {
//   //     console.error("Erreur lors de l'écriture dans le fichier: " + pathToFile);
//   //     console.log(err.message);
//   //     return false;
//   //   }
//   // });
//   // return true;
// }

/**
 * Écrire du texte supplémentaire dans le fichier logs.txt
 * @param {string} content string à écrire dans les logs
 */
export function writeInLogs(content) {
  //date to display
  const today = new Date();
  const to_display = "[" + utils.dateToString(today) + "-" + today.getHours() + ":" + today.getMinutes() + ":" + today.getSeconds() + "] " + content + "\n";
  //add in log file
  fs.appendFile(COMPLETEPATH + "data/logs.txt", content, (err) => {
    if (err) {
      console.error("Problème lors de l'écriture dans le fichier des logs", err);
      return false
    }
  });
  return true;
}