import { getCurrentUserProfile, saveProfileToSupabase } from '../auth';
import { supabase } from '../lib/supabase';
import { forgotPasswordService } from '../shared/forgotPasswordService';
import { getUser2FaConfigFromSupabase, saveUser2FaConfigToSupabase } from '../shared/ownerLoginApproval';
import { playerCredentialsService } from '../shared/playerCredentials';

export function initSettingsModal(): void {
    const openBtn = document.getElementById('btn-open-settings');
    const modal = document.getElementById('hub-settings-modal');
    const closeBtn = document.getElementById('btn-close-settings');
    const nameInput = document.getElementById('settings-new-name') as HTMLInputElement | null;
    const saveBtn = document.getElementById('btn-settings-save-name');
    const statusEl = document.getElementById('settings-status-msg');

    const twoFaBtn = document.getElementById('btn-settings-2fa') as HTMLButtonElement | null;
    const twoFaBox = document.getElementById('settings-2fa-setup-box') as HTMLDivElement | null;
    const twoFaEmailInp = document.getElementById('settings-2fa-email') as HTMLInputElement | null;
    const twoFaSendBtn = document.getElementById('btn-settings-2fa-send') as HTMLButtonElement | null;
    const twoFaCodeWrap = document.getElementById('settings-2fa-code-wrap') as HTMLDivElement | null;
    const twoFaCodeInp = document.getElementById('settings-2fa-code') as HTMLInputElement | null;
    const twoFaVerifyBtn = document.getElementById('btn-settings-2fa-verify') as HTMLButtonElement | null;

    if (!openBtn || !modal || !closeBtn || !nameInput || !saveBtn || !statusEl) return;

    const get2FaKey = (username: string) => `playard_2fa_enabled_${username.toLowerCase().trim()}`;
    const get2FaEmailKey = (username: string) => `playard_2fa_email_${username.toLowerCase().trim()}`;
    let pending2Fa: { code: string; email: string; expiresAt: number } | null = null;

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
        if (twoFaBox) twoFaBox.style.display = 'none';
        if (twoFaCodeWrap) twoFaCodeWrap.style.display = 'none';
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
        const isEnabled = localStorage.getItem(key) === 'true';
        if (isEnabled) {
            localStorage.setItem(key, 'false');
            void saveUser2FaConfigToSupabase(user.username, false, localStorage.getItem(get2FaEmailKey(user.username)) || '');
            if (twoFaBox) twoFaBox.style.display = 'none';
            refresh2FaBtn();
            showStatus('2-Step Verification disabled.', false);
            return;
        }
        if (twoFaBox) {
            twoFaBox.style.display = twoFaBox.style.display === 'none' ? 'block' : 'none';
            if (twoFaEmailInp && !twoFaEmailInp.value) {
                twoFaEmailInp.value = user.email && !user.email.endsWith('@playard.com') ? user.email : '';
            }
        }
    });

    twoFaSendBtn?.addEventListener('click', async () => {
        const user = getCurrentUserProfile();
        if (!user || !twoFaEmailInp) return;
        const email = twoFaEmailInp.value.trim().toLowerCase();
        if (!email || !email.includes('@') || !email.includes('.')) {
            showStatus('Please enter a valid Gmail address.', true);
            return;
        }
        const code = String(Math.floor(100000 + Math.random() * 900000));
        pending2Fa = { code, email, expiresAt: Date.now() + 5 * 60 * 1000 };
        showStatus('Sending 6-digit code...', false);
        try {
            const res = await fetch(
                `/api/send_forgot?to=${encodeURIComponent(email)}&type=2fa_setup&code=${encodeURIComponent(code)}&user=${encodeURIComponent(user.username)}`,
            );
            if (!res.ok) throw new Error('s.2 error');
            if (twoFaCodeWrap) twoFaCodeWrap.style.display = 'block';
            showStatus(`Code sent to ${email}! Check your inbox.`, false);
        } catch {
            showStatus('Could not send code via s.2.', true);
        }
    });

    twoFaVerifyBtn?.addEventListener('click', () => {
        const user = getCurrentUserProfile();
        if (!user || !twoFaCodeInp || !pending2Fa) return;
        const entered = twoFaCodeInp.value.trim();
        if (Date.now() > pending2Fa.expiresAt) {
            showStatus('Code expired. Please send a new code.', true);
            return;
        }
        if (entered !== pending2Fa.code) {
            showStatus('Incorrect 6-digit code!', true);
            return;
        }
        localStorage.setItem(get2FaKey(user.username), 'true');
        localStorage.setItem(get2FaEmailKey(user.username), pending2Fa.email);
        void saveUser2FaConfigToSupabase(user.username, true, pending2Fa.email);
        pending2Fa = null;
        if (twoFaBox) twoFaBox.style.display = 'none';
        if (twoFaCodeWrap) twoFaCodeWrap.style.display = 'none';
        if (twoFaCodeInp) twoFaCodeInp.value = '';
        refresh2FaBtn();
        showStatus('2-Step Verification enabled!', false);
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

    const openPwBtn = document.getElementById('btn-settings-open-pw');
    const pwBox = document.getElementById('settings-pw-box') as HTMLDivElement | null;
    const pwCurrentInp = document.getElementById('settings-pw-current') as HTMLInputElement | null;
    const pwNewInp = document.getElementById('settings-pw-new') as HTMLInputElement | null;
    const pwConfirmInp = document.getElementById('settings-pw-confirm') as HTMLInputElement | null;
    const pwSubmitBtn = document.getElementById('btn-settings-pw-submit');

    openPwBtn?.addEventListener('click', () => {
        if (!pwBox) return;
        pwBox.style.display = pwBox.style.display === 'none' ? 'block' : 'none';
    });

    pwSubmitBtn?.addEventListener('click', async () => {
        const user = getCurrentUserProfile();
        if (!user) {
            showStatus('Please log in first to change your password.', true);
            return;
        }
        const curPw = pwCurrentInp?.value || '';
        const newPw = pwNewInp?.value || '';
        const confPw = pwConfirmInp?.value || '';

        if (!curPw || !newPw || !confPw) {
            showStatus('Please fill in all password fields.', true);
            return;
        }
        if (newPw.length < 6) {
            showStatus('New password must be at least 6 characters.', true);
            return;
        }
        if (newPw !== confPw) {
            showStatus('New passwords do not match!', true);
            return;
        }

        showStatus('Verifying current password...', false);

        let curOk = false;
        if (supabase && user.email) {
            try {
                const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: curPw });
                if (!error) curOk = true;
            } catch { /* fallback below */ }
        }
        if (!curOk) {
            const saved = playerCredentialsService.getPassword(user.username);
            if (saved && saved === curPw) curOk = true;
        }
        if (!curOk) {
            showStatus('Current password is incorrect!', true);
            return;
        }

        showStatus('Updating password in database...', false);
        try {
            if (supabase) {
                try {
                    const { error: updateErr } = await supabase.auth.updateUser({ password: newPw });
                    if (updateErr && !String(updateErr.message || '').toLowerCase().includes('session missing')) {
                        showStatus(`Password update failed: ${updateErr.message}`, true);
                        return;
                    }
                } catch {
                    // Fallback to playerCredentialsService below
                }
            }
            if (supabase) {
                try {
                    const res: any = await Promise.race([
                        supabase.from('profiles').update({ password: newPw }).ilike('username', user.username),
                        new Promise((r) => setTimeout(() => r({ error: { message: 'Database timeout' } }), 4000)),
                    ]);
                    if (res?.error) {
                        showStatus(`DB save failed: ${res.error.message}`, true);
                        return;
                    }
                } catch (e: any) {
                    showStatus(`DB save error: ${e?.message || 'Unknown error'}`, true);
                    return;
                }
            }

            // Send security alert to both Forgot Password email and 2FA email (deduplicated)
            const emailsToNotify = new Set<string>();
            const fpEmail = forgotPasswordService.getVerifiedEmail(user.username);
            if (fpEmail && fpEmail.includes('@')) emailsToNotify.add(fpEmail.trim().toLowerCase());
            if (user.email && user.email.includes('@') && !user.email.endsWith('@playard.com')) {
                emailsToNotify.add(user.email.trim().toLowerCase());
            }
            const local2fa = localStorage.getItem(get2FaEmailKey(user.username));
            if (local2fa && local2fa.includes('@')) emailsToNotify.add(local2fa.trim().toLowerCase());
            try {
                const cloud2fa = await Promise.race([
                    getUser2FaConfigFromSupabase(user.username),
                    new Promise<null>((r) => setTimeout(() => r(null), 2000)),
                ]);
                if (cloud2fa?.email && cloud2fa.email.includes('@')) emailsToNotify.add(cloud2fa.email.trim().toLowerCase());
            } catch { /* ignore */ }

            for (const target of emailsToNotify) {
                fetch(`/api/send_forgot?to=${encodeURIComponent(target)}&type=changed&user=${encodeURIComponent(user.username)}`).catch(() => {});
            }

            if (pwCurrentInp) pwCurrentInp.value = '';
            if (pwNewInp) pwNewInp.value = '';
            if (pwConfirmInp) pwConfirmInp.value = '';
            if (pwBox) pwBox.style.display = 'none';
            showStatus('Password changed & security alert sent!', false);
        } catch (err: any) {
            showStatus(`Error: ${err?.message || 'Could not update password'}`, true);
        }
    });
}
