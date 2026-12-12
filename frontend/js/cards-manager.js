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

    function getFileName(imgPath) {
        return imgPath.split(/[\\/]/).pop();
    }

    // Goes back to the "image chosen" dialog after a failed search
    function showSearchError(message) {
        if (msgWrapper) msgWrapper.style.display = 'none';
        if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'flex';
        alert('Analysis error: ' + message);
    }

    // Handle Upload
    fileBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
            const selection = await window.api.selectImage();
            if (!selection) return;

            const { path: imgPath, dataUrl } = selection;
            selectedImagePath = imgPath;
            activeImageDataUrl = dataUrl;

            const fileName = getFileName(imgPath);

            if (fileDialogueWindow) fileDialogueWindow.style.display = 'none';
            if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'flex';
            resultsDiv.style.display = 'none';

            if (imagePrevFirst) imagePrevFirst.src = dataUrl;
            if (imagePrevSecond) imagePrevSecond.src = dataUrl;
            if (imgNameFirst) imgNameFirst.textContent = fileName;
            if (imgNameSecond) imgNameSecond.textContent = fileName;

            document.dispatchEvent(new CustomEvent('imageSelected', { detail: { imgPath } }));
        } catch (error) {
            console.error('File selection failed:', error);
        }
    });

    // Start Search & Dispatch event on success
    if (startSearchBtn) {
        startSearchBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            const activeMode = window.selectedAIMode;

            if (!selectedImagePath) {
                alert('Please upload an image first.');
                return;
            }
            if (activeMode !== 'region') {
                alert("This mode is still under development. Choose 'Region finder'!");
                return;
            }

            if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'none';
            if (msgWrapper) msgWrapper.style.display = 'flex';

            try {
                const data = await window.api.runGeoFindr(selectedImagePath);

                if (data.error) {
                    showSearchError(data.error);
                    return;
                }

                if (msgWrapper) msgWrapper.style.display = 'none';

                // Let the history manager save this search
                document.dispatchEvent(new CustomEvent('searchCompleted', {
                    detail: { image: activeImageDataUrl, imagePath: selectedImagePath, results: data }
                }));

                populateResultsList(data, selectedImagePath);
                resultsDiv.style.display = 'block';

            } catch (error) {
                console.error('Backend integration error:', error);
                showSearchError('unexpected error, check the console for details.');
            }
        });
    }

    // Creates <p><strong>label</strong> value</p> without using innerHTML,
    // because the values come from the AI model and must be treated as text
    function createInfoLine(className, label, value) {
        const p = document.createElement('p');
        p.className = className;
        const strong = document.createElement('strong');
        strong.textContent = label;
        p.append(strong, ' ' + value);
        return p;
    }

    // Render results cards
    function populateResultsList(data, imagePath) {
        if (!listContainer) return;
        listContainer.replaceChildren();

        data.initial_estimates.candidates.forEach((candidate, index) => {
            const card = document.createElement('div');
            card.className = 'candidate-card';

            const number = document.createElement('div');
            number.className = 'card-number';
            number.textContent = index + 1;

            const regionAndCountry = [candidate.admin_area, candidate.country]
                .filter(Boolean)
                .join(', ') || 'Unknown';

            const details = document.createElement('div');
            details.className = 'card-details';
            details.append(
                createInfoLine('candidate-similarity', 'Match:', `${(candidate.probability * 100).toFixed(1)}%`),
                createInfoLine('candidate-city', 'Location:', candidate.city || 'Unknown'),
                createInfoLine('candidate-region', 'Region/Country:', regionAndCountry)
            );

            card.append(number, details);

            card.addEventListener('click', () => {
                if (window.map) window.map.flyTo([candidate.lat, candidate.lon], 8);
            });

            listContainer.appendChild(card);

            // Lets other scripts (e.g. street-pinpoint-ui.js) add things to the card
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

    // Restore a search from the history panel
    document.addEventListener('restoreSession', (e) => {
        const { image, imagePath, results } = e.detail;

        if (fileDialogueWindow) fileDialogueWindow.style.display = 'none';
        if (choosenFileDialogueWindow) choosenFileDialogueWindow.style.display = 'none';

        if (imagePrevFirst) imagePrevFirst.src = image;
        if (imgNameFirst) imgNameFirst.textContent = imagePath ? getFileName(imagePath) : 'Restored search';

        // Older history entries have no imagePath: the street button handles that case
        populateResultsList(results, imagePath || null);
        resultsDiv.style.display = 'block';

        const topMatch = results.initial_estimates.candidates[0];
        if (topMatch && window.map) {
            window.map.flyTo([topMatch.lat, topMatch.lon], 8);
        }
    });
});
