// street-pinpoint-ui.js
// Adds a "Pinpoint street" button to each candidate card. It listens for the
// 'candidateCardRendered' event dispatched by cards-manager.js, so that file
// doesn't need to know this feature exists.
//
// The result is shown in a single floating panel to the left of the #results
// panel, so it doesn't crowd the cards.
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
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => {
            floatPanel.style.display = 'none';
        });

        const content = document.createElement('div');
        content.className = 'street-result-content';

        floatPanel.append(closeBtn, content);
        document.body.appendChild(floatPanel);

        return floatPanel;
    }

    // Positions the panel just to the left of #results, aligned to its top.
    // Computed on every click so it stays correct after a window resize.
    function positionFloatPanel(panel) {
        const resultsPanel = document.getElementById('results');
        if (!resultsPanel) return;

        const rect = resultsPanel.getBoundingClientRect();
        const gap = 16;

        panel.style.top = `${rect.top}px`;
        panel.style.right = `${window.innerWidth - rect.left + gap}px`;
    }

    // Shows "label value" in the panel. Both are inserted as plain text,
    // never as HTML, because the value can come from the AI model.
    function showFloatPanelContent(label, value, { italic = false } = {}) {
        const panel = getFloatPanel();
        const content = panel.querySelector('.street-result-content');

        const p = document.createElement('p');
        if (italic) p.style.fontStyle = 'italic';
        if (label) {
            const strong = document.createElement('strong');
            strong.textContent = label;
            p.append(strong, ' ');
        }
        p.append(value);

        content.replaceChildren(p);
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
        streetBtn.textContent = 'Pinpoint street';

        card.appendChild(streetBtn);

        streetBtn.addEventListener('click', async (ev) => {
            ev.stopPropagation(); // don't also trigger the card's flyTo click

            if (!imagePath) {
                showFloatPanelContent('Unavailable:', "the original image isn't stored for this search.");
                return;
            }

            streetBtn.disabled = true;
            streetBtn.textContent = 'Searching...';
            showFloatPanelContent('', 'Analyzing streets near this location...', { italic: true });

            try {
                const streetData = await window.api.findStreet(imagePath, candidate);

                if (streetData.error) {
                    showFloatPanelContent('Error:', streetData.error);
                } else if (streetData.matched_known_street) {
                    showFloatPanelContent('Street:', streetData.street_name);
                } else {
                    showFloatPanelContent('Street:', 'Uncertain');
                }

            } catch (err) {
                console.error('Street pinpoint failed:', err);
                showFloatPanelContent('Error:', 'street analysis failed.');
            } finally {
                streetBtn.disabled = false;
                streetBtn.textContent = 'Pinpoint street';
            }
        });
    });
});
