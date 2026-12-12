document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const fileBtn = document.getElementById('select_file_btn');
    const fileDialogueWindow = document.getElementById('file-dialogue');
    const choosenFileDialogueWindow = document.getElementById('choosen-file-dialogue');
    const imagePrevFirst = document.getElementById('selected-image-prev-first');
    const imagePrevSecond = document.getElementById('selected-image-prev-second');
    const imgNameFirst = document.getElementById('img-name-first');
    const imgNameSecond = document.getElementById('img-name-second');

    const startSearchBtn = document.getElementById('start-search-btn');
    const resultsDiv = document.getElementById('results');
    const listContainer = document.getElementById('candidatesList');
    const msgWrapper = document.getElementById('msg-wrapper');
    const newSearchBtn = document.getElementById('new-search-btn');

    let selectedImagePath = null;
    let activeImageDataUrl = null; 

    if (!fileBtn || !resultsDiv) return;

    // Handle Upload
    fileBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
            const selection = await window.api.selectImage();
            if (!selection) return;

            const { path: imgPath, dataUrl } = selection;
            selectedImagePath = imgPath;
            activeImageDataUrl = dataUrl; 

            const fileName = imgPath.split(/[\\/]/).pop();

            if (fileDialogueWindow) fileDialogueWindow.style.display = 'none';
            if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'flex';
            resultsDiv.style.display = 'none';

            if (imagePrevFirst) imagePrevFirst.src = dataUrl;
            if (imagePrevSecond) imagePrevSecond.src = dataUrl;
            if (imgNameFirst) imgNameFirst.innerText = fileName;
            if (imgNameSecond) imgNameSecond.innerText = fileName;

            document.dispatchEvent(new CustomEvent('imageSelected', { detail: { imgPath } }));
        } catch (error) {
            console.error("File selection failed:", error);
        }
    });

    // Start Search & Dispatch event on success
    if (startSearchBtn) {
        startSearchBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            const activeMode = window.selectedAIMode;

            if (!selectedImagePath) {
                alert("Please upload an image first.");
                return;
            }
            if (activeMode !== "region") {
                alert("Selected mode is currently under development. Choose 'Region finder'!");
                return;
            }

            try {
                if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'none';
                if (msgWrapper) msgWrapper.style.display = 'flex';

                const data = await window.api.runGeoFindr(selectedImagePath);

                if (data.error) {
                    alert("Analysis Error: " + data.error);
                    if (msgWrapper) msgWrapper.style.display = 'none';
                    if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'flex';
                    return;
                }

                if (msgWrapper) msgWrapper.style.display = 'none';

                // --- BROADCAST TO HISTORY MANAGER ---
                document.dispatchEvent(new CustomEvent('searchCompleted', {
                    detail: { image: activeImageDataUrl, results: data }
                }));

                populateResultsList(data, selectedImagePath);
                resultsDiv.style.display = 'block';

            } catch (error) {
                console.error("Backend integration error:", error);
                if (msgWrapper) msgWrapper.style.display = 'none';
            }
        });
    }

    // Render results cards
    // ADDED: accepts imagePath so it can be forwarded in the
    // candidateCardRendered event below (null for restored sessions,
    // since those only have base64 image data, not a real file path).
    function populateResultsList(data, imagePath) {
        if (!listContainer) return;
        listContainer.innerHTML = '';

        data.initial_estimates.candidates.forEach((candidate, index) => {
            const card = document.createElement('div');
            card.className = 'candidate-card';
            card.innerHTML = `
                <div class="card-number">${index + 1}</div>
                <div class="card-details">
                    <p class="candidate-similarity"><strong>Match: </strong> ${(candidate.probability * 100).toFixed(1)}%</p>
                    <p class="candidate-city"><strong>Location:</strong> ${candidate.city || 'Unknown'}</p>
                    <p class="candidate-region"><strong>Region/Country:</strong> ${candidate.region || candidate.country || 'Unknown'}</p>
                </div>
            `;

            card.addEventListener('click', () => {
                if (window.map) window.map.flyTo([candidate.lat, candidate.lon], 8);
            });

            listContainer.appendChild(card);

            // ADDED: let any other script (e.g. street-pinpoint-ui.js) hook
            // into this card without cards-manager.js needing to know
            // anything about what that feature does.
            document.dispatchEvent(new CustomEvent('candidateCardRendered', {
                detail: { card, candidate, imagePath }
            }));
        });
    }

    // Reset view handler
    if (newSearchBtn) {
        newSearchBtn.addEventListener('click', () => {
            resultsDiv.style.display = 'none';
            if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'none';
            if (fileDialogueWindow) fileDialogueWindow.style.display = 'flex';
            selectedImagePath = null;
            activeImageDataUrl = null;
        });
    }

    // --- LISTEN FOR HISTORICAL SESSION RESTORE ---
    document.addEventListener('restoreSession', (e) => {
        const { image, results } = e.detail;

        if (fileDialogueWindow) fileDialogueWindow.style.display = 'none';
        if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'none';

        if (imagePrevFirst) imagePrevFirst.src = image;
        if (imgNameFirst) imgNameFirst.innerText = "Restored Search";

        // NOTE: no real file path available for a restored session — only
        // base64 image data — so imagePath is passed as null here. The
        // street-pinpoint button will show "unavailable" for these cards
        // until history entries also store the original file path.
        populateResultsList(results, null);
        resultsDiv.style.display = 'block';

        const topMatch = results.initial_estimates.candidates[0];
        if (topMatch && window.map) {
            window.map.flyTo([topMatch.lat, topMatch.lon], 8);
        }
    });
});