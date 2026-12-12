// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    selectImage: () => ipcRenderer.invoke('select-image'),
    runGeoFindr: (imgPath) => ipcRenderer.invoke('run-geofindr', imgPath),
    findStreet: (imgPath, candidate) => ipcRenderer.invoke('run-street-finder', imgPath, candidate),
    // Inside preload.js contextBridge.exposeInMainWorld('api', { ... })
    runStreetFindr: (imagePath, lat, lon, city, country) => 
        ipcRenderer.invoke('run-street-findr', { imagePath, lat, lon, city, country })
});