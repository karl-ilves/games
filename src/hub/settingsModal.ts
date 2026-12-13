import { getCurrentUserProfile, saveProfileToSupabase } from '../auth';

export function initSettingsModal(): void {
    const openBtn = document.getElementById('btn-open-settings');
    const modal = document.getElementById('hub-settings-modal');
    const closeBtn = document.getElementById('btn-close-settings');
    const nameInput = document.getElementById('settings-new-name') as HTMLInputElement | null;
    const saveBtn = document.getElementById('btn-settings-save-name');
    const statusEl = document.getElementById('settings-status-msg');

    const twoFaBtn = document.getElementById('btn-settings-2fa') as HTMLButtonElement | null;

    if (!openBtn || !modal || !closeBtn || !nameInput || !saveBtn || !statusEl) return;

    const get2FaKey = (username: string) => `playard_2fa_enabled_${username.toLowerCase().trim()}`;
    const refresh2FaBtn = () => {
        if (!twoFaBtn) return;
        const user = getCurrentUserProfile();
        const enabled = user ? localStorage.getItem(get2FaKey(user.username)) === 'true' : false;
        twoFaBtn.textContent = enabled ? '2-Step Verification: ON' : '2-Step Verification: OFF';
        twoFaBtn.style.background = enabled ? 'rgba(34, 197, 94, 0.18)' : '#1e293b';
        twoFaBtn.style.color = enabled ? '#4ade80' : '#94a3b8';
        twoFaBtn.style.borderColor = enabled ? '#22c55e' : '#475569';
    };

    const showStatus = (msg: string, isError = false) => {
        statusEl.textContent = msg;
        statusEl.style.color = isError ? '#ff6b81' : '#0be881';
    };

    openBtn.addEventListener('click', () => {
        const user = getCurrentUserProfile();
        nameInput.value = user?.displayName || '';
        statusEl.textContent = '';
        refresh2FaBtn();
        modal.style.display = 'flex';
    });

    twoFaBtn?.addEventListener('click', () => {
        const user = getCurrentUserProfile();
        if (!user) {
            showStatus('Please log in first to change 2-Step Verification.', true);
            return;
        }
        const key = get2FaKey(user.username);
        const next = localStorage.getItem(key) !== 'true';
        try {
            localStorage.setItem(key, next ? 'true' : 'false');
        } catch {
            // ignore
        }
        refresh2FaBtn();
        showStatus(next ? '2-Step Verification enabled!' : '2-Step Verification disabled.', false);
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
