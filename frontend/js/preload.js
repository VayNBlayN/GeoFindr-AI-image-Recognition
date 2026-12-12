// preload.js
// Exposes only the functions the page needs, nothing else from Node/Electron.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    selectImage: () => ipcRenderer.invoke('select-image'),
    runGeoFindr: (imgPath) => ipcRenderer.invoke('run-geofindr', imgPath),
    findStreet: (imgPath, candidate) => ipcRenderer.invoke('run-street-finder', imgPath, candidate),
});
