import { getCurrentUserProfile, saveProfileToSupabase } from '../auth';

export function initSettingsModal(): void {
    const openBtn = document.getElementById('btn-open-settings');
    const modal = document.getElementById('hub-settings-modal');
    const closeBtn = document.getElementById('btn-close-settings');
    const nameInput = document.getElementById('settings-new-name') as HTMLInputElement | null;
    const saveBtn = document.getElementById('btn-settings-save-name');
    const statusEl = document.getElementById('settings-status-msg');

    if (!openBtn || !modal || !closeBtn || !nameInput || !saveBtn || !statusEl) return;

    const showStatus = (msg: string, isError = false) => {
        statusEl.textContent = msg;
        statusEl.style.color = isError ? '#ff6b81' : '#0be881';
    };

    openBtn.addEventListener('click', () => {
        const user = getCurrentUserProfile();
        nameInput.value = user?.displayName || '';
        statusEl.textContent = '';
        modal.style.display = 'flex';
    });

    closeBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });

    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
    });

    saveBtn.addEventListener('click', async () => {
        const user = getCurrentUserProfile();
        if (!user) {
            showStatus('Please log in first to change your name.', true);
            return;
        }
        const newName = nameInput.value.trim();
        if (newName.length < 2 || newName.length > 24) {
            showStatus('Name must be between 2 and 24 characters.', true);
            return;
        }

        user.displayName = newName;
        try {
            localStorage.setItem('playard_current_user', JSON.stringify(user));
        } catch {
            // Ignore storage errors
        }

        const displayEl = document.getElementById('user-display-name');
        if (displayEl) displayEl.textContent = newName;

        showStatus('Saving...', false);
        const ok = await saveProfileToSupabase(user);
        showStatus(ok ? 'Name updated successfully!' : 'Saved locally!', false);
    });
}
