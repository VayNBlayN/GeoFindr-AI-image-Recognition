
document.addEventListener('DOMContentLoaded', () => {
    // Select the search icon link (the first link in your left sidebar)
    const searchIconBtn = document.getElementById('search-icon-btn');
    // Select the view panels
    const fileDialogueWindow = document.getElementById('file-dialogue');
    const resultsDiv = document.getElementById('results');
    const choosenFileDialogueWindow = document.getElementById('choosen-file-dialogue');
    const historyPanel = document.getElementById('history-panel');

    if (searchIconBtn) {
        searchIconBtn.addEventListener('click', (e) => {
            e.preventDefault();

            // 1. Show the main upload file dialogue
            if (fileDialogueWindow) {
                fileDialogueWindow.style.display = 'flex';
            }

            // 2. Hide the active results panel
            if (resultsDiv) {
                resultsDiv.style.display = 'none';
            }

            // 3. Hide other temporary panels to keep the workspace clean
            if (choosenFileDialogueWindow) {
                choosenFileDialogueWindow.style.display = 'none';
            }
            if (historyPanel) {
                historyPanel.style.display = 'none';
            }
            
            console.log("Search view reset: File dialogue opened, other panels closed.");
        });
    }
});