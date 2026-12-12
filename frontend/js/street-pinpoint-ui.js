// street-pinpoint-ui.js
// Attaches the "Pinpoint street" button to each candidate card as it's
// created, without cards-manager.js needing to know this feature exists.
// Listens for the 'candidateCardRendered' event that cards-manager.js
// dispatches once per card (imagePath is null for restored history
// sessions, since those don't retain a real file path).
//
// The result itself is NOT shown inline in the card — it's shown in a
// single floating panel positioned just to the left of the #results
// right-menu panel, so it doesn't crowd the card UI.
document.addEventListener('DOMContentLoaded', () => {

    // ==========================================
    // Shared floating result panel (created once, reused for every click)
    // ==========================================
    let floatPanel = null;

    function getFloatPanel() {
        if (floatPanel) return floatPanel;

        floatPanel = document.createElement('div');
        floatPanel.id = 'street-result-float-panel';
        floatPanel.style.display = 'none';
        floatPanel.style.position = 'fixed';
        floatPanel.style.zIndex = '1000';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'street-result-close-btn';
        closeBtn.innerText = '×';
        closeBtn.addEventListener('click', () => {
            floatPanel.style.display = 'none';
        });

        const content = document.createElement('div');
        content.className = 'street-result-content';

        floatPanel.appendChild(closeBtn);
        floatPanel.appendChild(content);
        document.body.appendChild(floatPanel);

        return floatPanel;
    }

    // Positions the floating panel just to the left of #results, aligned
    // to its top — computed fresh each time so it stays correct across
    // window resizes even though we only recalculate on click.
    function positionFloatPanel(panel) {
        const resultsPanel = document.getElementById('results');
        if (!resultsPanel) return;

        const rect = resultsPanel.getBoundingClientRect();
        const gap = 16;

        panel.style.top = `${rect.top}px`;
        // Distance from the viewport's right edge to just left of #results
        panel.style.right = `${window.innerWidth - rect.left + gap}px`;
    }

    function showFloatPanelContent(html) {
        const panel = getFloatPanel();
        panel.querySelector('.street-result-content').innerHTML = html;
        positionFloatPanel(panel);
        panel.style.display = 'block';
    }

    // ==========================================
    // Wire up each card's "Pinpoint street" button
    // ==========================================
    document.addEventListener('candidateCardRendered', (e) => {
        const { card, candidate, imagePath } = e.detail;
        if (!card || !candidate) return;

        const streetBtn = document.createElement('button');
        streetBtn.className = 'pinpoint-street-btn';
        streetBtn.type = 'button';
        streetBtn.innerText = 'Pinpoint street';

        card.appendChild(streetBtn);

        streetBtn.addEventListener('click', async (ev) => {
            ev.stopPropagation(); // don't also trigger the card's flyTo click

            if (!imagePath) {
                showFloatPanelContent('<strong>Unavailable:</strong> the original image isn\'t stored for restored searches yet.');
                return;
            }

            streetBtn.disabled = true;
            streetBtn.innerText = 'Searching...';
            showFloatPanelContent('<em>Analyzing streets near this location...</em>');

            try {
                const streetData = await window.api.findStreet(imagePath, candidate);

                if (streetData.error) {
                    showFloatPanelContent(`<strong>Error:</strong> ${streetData.error}`);
                    return;
                }

                if (streetData.matched_known_street) {
                    showFloatPanelContent(`<p><strong>Street:</strong> ${streetData.street_name}</p>`);
                } else {
                    showFloatPanelContent('<p><strong>Street:</strong> Uncertain</p>');
                }

            } catch (err) {
                console.error("Street pinpoint failed:", err);
                showFloatPanelContent('<strong>Error:</strong> street analysis failed.');
            } finally {
                streetBtn.disabled = false;
                streetBtn.innerText = 'Pinpoint street';
            }
        });
    });
});