document.addEventListener('DOMContentLoaded', () => {
    const modeBtn = document.getElementById('select-mode-btn');
    const modeOptions = document.getElementById('mode-options');
    const modeLabel = document.getElementById('current-mode-label');
    const modeIcon = document.getElementById('current-mode-icon');
    const startSearchBtn = document.getElementById('start-search-btn');

    if (!modeBtn || !modeOptions) return;

    // Toggle active class (respects the CSS transitions you added!)
    modeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        modeOptions.classList.toggle('show');
    });

    // Close when clicking anywhere else
    document.addEventListener('click', () => {
        modeOptions.classList.remove('show');
    });

    // Listen for options selected
    const options = modeOptions.querySelectorAll('a');
    options.forEach(opt => {
        opt.addEventListener('click', (e) => {
            e.preventDefault();

            const selectedMode = opt.getAttribute('data-mode');
            const selectedText = opt.textContent.trim();
            const selectedIcon = opt.querySelector('img');

            // Update text
            if (modeLabel) {
                modeLabel.textContent = selectedText;
            }

            // Update icon
            if (modeIcon && selectedIcon) {
                modeIcon.src = selectedIcon.src;
                modeIcon.alt = selectedIcon.alt;
            }

            // Save selected mode
            window.selectedAIMode = selectedMode;

            // Show the search button
            if (startSearchBtn) {
                startSearchBtn.style.display = 'flex';
            }

            modeOptions.classList.remove('show');
        });
    });
});