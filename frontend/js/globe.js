// Wrap in DOMContentLoaded to ensure elements exist when the script runs
document.addEventListener('DOMContentLoaded', () => {
    // globe.js is only responsible for the Leaflet map now.
    // Image selection, preview, backend call, and card-building are all
    // owned by cards-manager.js (the searchBtn click handler) — that file
    // already dispatches 'imageSelected' with the chosen path AFTER the
    // candidates have been fetched and rendered, and the cards it creates
    // already wire up their own click -> map.flyTo() behavior.
    //
    // Re-running selectImage(), runGeoFindr(), and card-building here would
    // duplicate all of that: a second native file dialog, a second backend
    // call, and a second (racing) rebuild of #candidatesList.

    // If you need globe.js to react when a new image is chosen (e.g. reset
    // the map to a default view before the new candidates arrive), do it
    // here without touching the selection/backend/card flow:
    document.addEventListener('imageSelected', (e) => {
        const selectedPath = e.detail.imgPath;
        console.log("globe.js: new image selected, resetting map view:", selectedPath);

        if (typeof map !== 'undefined' && map.setView) {
            // Example: reset to a default world view while new results load
            map.setView([20, 0], 2);
        }
    });
    
    window.map = L.map("map").setView([40.7128, 40.0060], 3.5);
    
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy;"
    }).addTo(window.map);
});