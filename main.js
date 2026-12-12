// main.js
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs'); // FIX: was used below (fs.readFileSync) but never required
const { spawn } = require('child_process');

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

// 1. Handle Native Image Selection Dialogue
ipcMain.handle('select-image', async () => {
    const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['jpg', 'png', 'gif', 'jpeg', 'webp'] }]
    });

    if (result.canceled || result.filePaths.length === 0) {
        return null;
    }

    const filePath = result.filePaths[0];

    // Read the file and convert it to a base64 data URL string
    const fileBuffer = fs.readFileSync(filePath);
    const base64Image = fileBuffer.toString('base64');
    const extension = filePath.split('.').pop();

    return {
        path: filePath, // Still return the path so Python can use it!
        dataUrl: `data:image/${extension};base64,${base64Image}` // Use this for the front-end <img> preview
    };
});

// 2. Spawn Python with the chosen image path
ipcMain.handle('run-geofindr', async (event, imgPath) => {
    return new Promise((resolve, reject) => {
        // Pass imgPath as an argument to script.py
        const pythonProcess = spawn('python', [path.join(__dirname, 'backend/geofindrr.py'), imgPath]);

        let dataBuffer = '';
        let errorBuffer = '';

        pythonProcess.stdout.on('data', (data) => {
            dataBuffer += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            errorBuffer += data.toString();
        });

        pythonProcess.on('close', (code) => {
            if (code === 0) {
                try {
                    const parsedData = JSON.parse(dataBuffer);
                    resolve(parsedData);
                } catch (e) {
                    resolve({ error: "Failed to parse Python output", raw: dataBuffer });
                }
            } else {
                reject(`Python exited with code ${code}. Error: ${errorBuffer}`);
            }
        });
    });
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});