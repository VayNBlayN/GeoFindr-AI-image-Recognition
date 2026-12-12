document.addEventListener('DOMContentLoaded', () => {
    const historyTabBtn = document.getElementById('history-tab-btn');
    const historyPanel = document.getElementById('history-panel');
    const closeIconBtn = document.getElementById('close-history-btn');
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history-btn');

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

    // 2. Direct close listener for the "X" button (Option 1)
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
            if (confirm("Sei sicuro di voler cancellare tutta la cronologia?")) {
                localStorage.removeItem('oculus_search_history');
                renderHistory();
            }
        });
    }

    // 4. Capture successful searches from cards-manager.js
    document.addEventListener('searchCompleted', (e) => {
        const { image, results } = e.detail;
        saveSearchToHistory(image, results);
    });

    // Save logic
    function saveSearchToHistory(dataUrl, results) {
        const history = JSON.parse(localStorage.getItem('oculus_search_history')) || [];
        
        const newEntry = {
            id: Date.now(),
            timestamp: new Date().toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }),
            image: dataUrl, 
            results: results 
        };

        history.unshift(newEntry);
        if (history.length > 20) history.pop(); // Max limit

        localStorage.setItem('oculus_search_history', JSON.stringify(history));
        renderHistory();
    }

    // Render list items dynamically
    function renderHistory() {
        if (!historyList) return;
        historyList.innerHTML = '';

        const history = JSON.parse(localStorage.getItem('oculus_search_history')) || [];

        if (history.length === 0) {
            historyList.innerHTML = `<p style="text-align:center; color:#777; margin-top:30px; font-size:14px;">Nessuna ricerca recente</p>`;
            return;
        }

        history.forEach(item => {
            const historyItem = document.createElement('div');
            historyItem.className = 'history-item';
            historyItem.style = 'display:flex; gap:12px; padding:12px; border-bottom:1px solid #2e2e2e; cursor:pointer; align-items:center;';
            
            const primaryMatch = item.results.initial_estimates.candidates[0];
            const matchName = primaryMatch ? (primaryMatch.city || primaryMatch.region || primaryMatch.country || 'Match') : 'Unknown';

            historyItem.innerHTML = `
                <img src="${item.image}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px; border:1px solid #3e3e3e;" />
                <div style="flex-grow: 1;">
                    <p style="margin:0; font-size:11px; color:#777;">${item.timestamp}</p>
                    <p style="margin:2px 0 0 0; font-weight:600; font-size:13px; color:#eee;">${matchName}</p>
                </div>
            `;

            // Broadcast restore session event when clicked
            historyItem.addEventListener('click', () => {
                if (historyPanel) historyPanel.style.display = 'none';
                
                document.dispatchEvent(new CustomEvent('restoreSession', {
                    detail: { image: item.image, results: item.results }
                }));
            });

            historyList.appendChild(historyItem);
        });
    }

    // Initial draw
    renderHistory();
});