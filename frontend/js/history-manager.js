document.addEventListener('DOMContentLoaded', () => {
    const historyTabBtn = document.getElementById('history-tab-btn');
    const historyPanel = document.getElementById('history-panel');
    const closeIconBtn = document.getElementById('close-history-btn');
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history-btn');

    const STORAGE_KEY = 'geofindr_search_history';
    const MAX_ENTRIES = 20;
    const THUMBNAIL_SIZE = 120; // px, longest side

    // The old history format stored full-size images and filled up storage
    localStorage.removeItem('oculus_search_history');

    // 1. Toggle panel OPEN/CLOSED when the sidebar button is clicked
    if (historyTabBtn && historyPanel) {
        historyTabBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const isVisible = historyPanel.style.display === 'block';

            if (isVisible) {
                historyPanel.style.display = 'none';
            } else {
                historyPanel.style.display = 'block';
                renderHistory();
            }
        });
    }

    // 2. Close button
    if (closeIconBtn && historyPanel) {
        closeIconBtn.addEventListener('click', (e) => {
            e.preventDefault();
            historyPanel.style.display = 'none';
        });
    }

    // 3. Clear entire history from storage
    if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (confirm('Are you sure you want to delete the whole search history?')) {
                localStorage.removeItem(STORAGE_KEY);
                renderHistory();
            }
        });
    }

    // 4. Capture successful searches from cards-manager.js
    document.addEventListener('searchCompleted', async (e) => {
        const { image, imagePath, results } = e.detail;
        try {
            const thumbnail = await createThumbnail(image);
            saveSearchToHistory(thumbnail, imagePath, results);
        } catch (error) {
            console.error('Could not save search to history:', error);
        }
    });

    function loadHistory() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        } catch {
            return [];
        }
    }

    // localStorage only holds about 5 MB, so we store a small JPEG thumbnail
    // instead of the full image (a single photo can be several MB in base64)
    function createThumbnail(dataUrl) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const scale = Math.min(1, THUMBNAIL_SIZE / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.7));
            };
            img.onerror = () => reject(new Error('Could not load image for thumbnail'));
            img.src = dataUrl;
        });
    }

    function saveSearchToHistory(thumbnail, imagePath, results) {
        const history = loadHistory();

        history.unshift({
            id: Date.now(),
            timestamp: new Date().toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }),
            image: thumbnail,
            imagePath: imagePath, // lets the street finder work on restored searches
            results: results
        });
        history.length = Math.min(history.length, MAX_ENTRIES);

        // If storage is still full, drop the oldest entries until it fits
        while (history.length > 0) {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
                break;
            } catch (error) {
                if (error.name !== 'QuotaExceededError') throw error;
                history.pop();
            }
        }

        renderHistory();
    }

    // Render list items dynamically (with textContent, never innerHTML,
    // because the location names come from the AI model)
    function renderHistory() {
        if (!historyList) return;
        historyList.replaceChildren();

        const history = loadHistory();

        if (history.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'history-empty';
            empty.textContent = 'No recent searches';
            historyList.appendChild(empty);
            return;
        }

        history.forEach(item => {
            const historyItem = document.createElement('div');
            historyItem.className = 'history-item';

            const primaryMatch = item.results.initial_estimates.candidates[0];
            const matchName = primaryMatch
                ? (primaryMatch.city || primaryMatch.admin_area || primaryMatch.country || 'Match')
                : 'Unknown';

            const thumb = document.createElement('img');
            thumb.className = 'history-thumb';
            thumb.src = item.image;
            thumb.alt = '';

            const text = document.createElement('div');
            text.className = 'history-text';

            const date = document.createElement('p');
            date.className = 'history-date';
            date.textContent = item.timestamp;

            const name = document.createElement('p');
            name.className = 'history-name';
            name.textContent = matchName;

            text.append(date, name);
            historyItem.append(thumb, text);

            // Broadcast restore session event when clicked
            historyItem.addEventListener('click', () => {
                if (historyPanel) historyPanel.style.display = 'none';

                document.dispatchEvent(new CustomEvent('restoreSession', {
                    detail: { image: item.image, imagePath: item.imagePath, results: item.results }
                }));
            });

            historyList.appendChild(historyItem);
        });
    }

    // Initial draw
    renderHistory();
});
