// main.js
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

// On macOS and Linux the Python 3 executable is usually called "python3"
const PYTHON_CMD = process.platform === 'win32' ? 'python' : 'python3';

const MIME_TYPES = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
};

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 700,
        autoHideMenuBar: true,
        icon: path.join(__dirname, 'frontend/assets/textures/logo-2-bg.png'),
        webPreferences: {
            preload: path.join(__dirname, 'frontend/js/preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        },
    });
    mainWindow.loadFile('index.html');
}

// Runs a Python script from the backend folder and returns its JSON output.
// The scripts always print exactly one JSON object on stdout (the result, or
// {"error": "..."} on failure) and write their logs on stderr.
function runPythonScript(scriptName, args) {
    return new Promise((resolve) => {
        const scriptPath = path.join(__dirname, 'backend', scriptName);
        const pythonProcess = spawn(PYTHON_CMD, [scriptPath, ...args]);

        let dataBuffer = '';
        let errorBuffer = '';

        pythonProcess.stdout.on('data', (data) => {
            dataBuffer += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            errorBuffer += data.toString();
        });

        // Fired when Python cannot be started at all (e.g. not installed)
        pythonProcess.on('error', (err) => {
            resolve({ error: `Could not start Python: ${err.message}` });
        });

        pythonProcess.on('close', (code) => {
            if (errorBuffer) console.log(errorBuffer);

            try {
                // Read the JSON even when the exit code is not 0, because the
                // scripts print {"error": "..."} before exiting with code 1
                resolve(JSON.parse(dataBuffer));
            } catch (e) {
                resolve({ error: `Python exited with code ${code} without a valid result.` });
            }
        });
    });
}

// 1. Native image selection dialog
ipcMain.handle('select-image', async () => {
    const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['jpg', 'png', 'gif', 'jpeg', 'webp'] }]
    });

    if (result.canceled || result.filePaths.length === 0) {
        return null;
    }

    const filePath = result.filePaths[0];

    // Read the file and convert it to a base64 data URL for the <img> preview
    const fileBuffer = fs.readFileSync(filePath);
    const base64Image = fileBuffer.toString('base64');
    const extension = path.extname(filePath).slice(1).toLowerCase();
    const mimeType = MIME_TYPES[extension] || 'application/octet-stream';

    return {
        path: filePath, // Python needs the real path to read the image
        dataUrl: `data:${mimeType};base64,${base64Image}`
    };
});

// 2. Region finder: top 5 candidates + iNaturalist cross-check
ipcMain.handle('run-geofindr', async (event, imgPath) => {
    return runPythonScript('geofindrr.py', [imgPath]);
});

// 3. Street finder for a single candidate
ipcMain.handle('run-street-finder', async (event, imgPath, candidate) => {
    if (!fs.existsSync(imgPath)) {
        return { error: 'The original image file no longer exists.' };
    }

    return runPythonScript('street_finder.py', [
        imgPath,
        String(candidate.lat),
        String(candidate.lon),
        candidate.city || 'Unknown',
        candidate.country || 'Unknown',
    ]);
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
