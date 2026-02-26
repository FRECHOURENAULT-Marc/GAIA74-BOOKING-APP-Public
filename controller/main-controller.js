import express from 'express';
import { spawn } from 'child_process';
import psList from 'ps-list';
import { writeFileSync, readFileSync, unlinkSync, existsSync } from 'fs';
import path from "path";
import { fileURLToPath } from "url";


const FILENAME = fileURLToPath(import.meta.url);
const DIRNAME = path.dirname(FILENAME);
const COMPLETEPATH = path.join(DIRNAME, "../")
const app = express();
const CONTROL_PORT = 4000;            // Port de l'API locale de contrôle
const SERVER_SCRIPT = 'js/server.js'; // Chemin vers le serveur applicatif
const PID_FILE = 'controller/server.pid';      // Fichier pour stocker le PID du serveur
let DEBUG = false

// Middleware JSON au besoin
app.use(express.json());

/** Démarre le serveur applicatif (server.js) en arrière-plan */
function startServer() {
    const env = process.env
    env.DEBUG = DEBUG
    const child = spawn('cmd.exe', ['/c', 'node', SERVER_SCRIPT], {
        detached: true,    // La fenêtre devient indépendante
        stdio: ['ignore', 'inherit', 'inherit'],  // Rediriger stdout et stderr vers la fenêtre enfant
        env: env
    });
    child.unref(); // Permet de continuer sans attendre ce processus

    // Après avoir lancé la fenêtre, chercher le PID du processus 'node.exe' lancé
    setTimeout(async () => {
        const processes = await psList();
        const node_processes = processes.filter(proc => proc.name === 'node.exe');
        if (node_processes.length > 0) {
            const node_pid = node_processes[node_processes.length - 1].pid
            console.log(`Le processus Node.js a été lancé avec le PID: ${node_pid}`);
            writeFileSync(PID_FILE, node_pid.toString());
        } else {
            console.log("Aucun processus Node.js trouvé.");
        }
    }, 2000);  // Attendre 2 secondes pour laisser le temps à la fenêtre d'être lancée
}

/** Arrête le serveur s'il est en cours */
function stopServer() {
    if (!existsSync(PID_FILE)) {
        console.warn('Aucun serveur actif (pas de fichier PID)');
        return;
    }
    const pid = Number(readFileSync(PID_FILE, 'utf-8'));
    if (!(Number.isInteger(pid))) {
        console.error('PID invalide.');
        return;
    }
    try {
        //taskkill /PID <PID> /F
        spawn('cmd.exe', ['/c', 'taskkill', '/PID', pid, '/F'], {
            detached: true,    // La fenêtre devient indépendante
            stdio: ['ignore', 'inherit', 'inherit']  // Rediriger stdout et stderr vers la fenêtre enfant
        });
        unlinkSync(PID_FILE);
        console.log(`Serveur arrêté (PID: ${pid})`)

    } catch (error) {
        console.error(`Impossible de tuer le processus ${pid}:`, error.message)
    }
}

//Save data
function saveData() {

    try {
        const save_date = new Date()
        const backup_folder = save_date.getDate() + "." + (save_date.getMonth() + 1) + "." + save_date.getFullYear()
            + " " + save_date.getHours() + "-" + save_date.getMinutes() + "-" + save_date.getSeconds()

        const destination = COMPLETEPATH + "backup/" + backup_folder
        const folders = ["data/", "json/", "stats/"]

        for (let i = 0; i < folders.length; i++) {
            //robocopy "C:\Documents\MonDossier" "D:\Backup\MonDossier" /MIR /Z /R:10 /W:5
            spawn('cmd.exe', ['/c', 'robocopy', COMPLETEPATH + folders[i], destination + "/" + folders[i], '/MIR', '/Z', '/R:10', '/W:5'], {
                detached: true,    // La fenêtre devient indépendante
                stdio: ['ignore', 'inherit', 'inherit']  // Rediriger stdout et stderr vers la fenêtre enfant
            });
        }
        console.log("Sauvegarde locale effectuée.")

    } catch (error) {
        console.error("Impossible de sauvegarder: " + error.message)
    }
}
function setDebug() {
    try {
        const vsc_config = COMPLETEPATH + ".vscode/launch.json"
        const data = readFileSync(vsc_config, 'utf-8')
        let json_data = JSON.parse(data)
        if (json_data.configurations[0]["env"]["DEBUG"] !== "true")
            return

        DEBUG = true
        console.log("Debug Mode activé")

    } catch (error) {
        console.error("Impossible de connaître le mode de lancement: " + error.message)
    }

}

/** Redémarre le serveur */
function restartServer() {
    console.log('Requête de redémarrage reçue...');
    stopServer()
    saveData()
    setTimeout(startServer, 1000); // Donne un délai pour libérer le port
}

/** Redémarre le serveur avec la dernière version sur le repo github (main)*/
async function updateFromGit() {
    stopServer()
    saveData()

    // Maj via git
    console.log("MAJ lancée...")
    let loadbar = "░░░░░░░░░░"
    loadbar = loadbar.split('')
    const percent = ["20", "40", "60", "80", "100"]

    const gitCommand = [
        "cd " + COMPLETEPATH,
        "git pull",
        "git add .",
        '(git diff --cached --quiet || git commit -m data-and-backups-updated)',
        "git push"
    ]
    for (let i = 0; i < gitCommand.length; i++) {

        // On met toute la commande entre une paire de guillemets supplémentaires
        const child = spawn('cmd.exe', ['/c', gitCommand[i]], {
            detached: true,
            stdio: ['pipe', 'pipe', 'pipe']
        });

        // Lire stdout
        child.stdout.on('data', (data) => {
            console.log(`[stdout] ${data.toString()}`);
        });

        // Lire stderr
        child.stderr.on('data', (data) => {
            console.error(`[stderr] ${data.toString()}`);
        });

        await new Promise(resolve => {
            child.on('close', (code) => {
                loadbar[i*2] = "▓"
                loadbar[i*2 +1] = "▓"
                process.stdout.write("\r\x1b[K"); // Efface toute la ligne
                process.stdout.write(`\r${loadbar.join('')} ${percent[i]}%`);
                resolve();
            });
        });
    };
    process.stdout.write("\r\x1b[K");
    process.stdout.write("\x1b[1A"); // Déplace le curseur de 1 ligne vers le haut
    process.stdout.write("\r\x1b[K"); // Efface toute la ligne
    process.stdout.write("\rMAJ terminée.\n")

    await startServer();
}

/** POST (local) pour redémarrer le serveur */
app.post('/restart-server', (req, res) => {
    setDebug()
    restartServer();
    return res.send('Redémarrage du serveur demandé.');
});

/** POST (local) pour mettre à jour le serveur */
app.post('/update-server', (req, res) => {
    updateFromGit()
    return res.send('Mise à jour du serveur demandée.');
});


// Démarrer le contrôleur HTTP
app.listen(CONTROL_PORT, async () => {
    console.log(`Contrôleur en écoute sur http://localhost:${CONTROL_PORT}`);
    setDebug()
    await updateFromGit(); // Démarre le serveur applicatif automatiquement (et le met à jour au besoin)
});
