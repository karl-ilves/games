import { supabase } from '../lib/supabase';

const OWNER_APPROVAL_EMAIL = 'playard.game.team@gmail.com';
const APPROVAL_CATEGORY = 'owner_login_approval';
const APPROVAL_TIMEOUT_SEC = 30;

function makeUuid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

function showApprovalDecisionBanner(decision: 'yes' | 'no'): void {
    const overlay = document.createElement('div');
    overlay.style.cssText =
        'position:fixed;inset:0;z-index:99999;background:rgba(5,8,15,0.94);display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,-apple-system,sans-serif;';

    const isYes = decision === 'yes';
    const card = document.createElement('div');
    card.style.cssText = `max-width:440px;width:100%;background:#0f172a;border:2px solid ${isYes ? '#22c55e' : '#ef4444'};border-radius:18px;padding:28px;text-align:center;color:#f8fafc;box-shadow:0 20px 50px rgba(0,0,0,0.65);`;
    card.innerHTML = `
        <div style="font-size:48px;margin-bottom:12px;">${isYes ? '✅' : '🚫'}</div>
        <h2 style="margin:0 0 10px;font-size:22px;color:${isYes ? '#4ade80' : '#f87171'};">
            ${isYes ? 'Playard Owner Login Approved!' : 'Playard Owner Login Denied!'}
        </h2>
        <p style="margin:0;font-size:14px;color:#cbd5e1;line-height:1.5;">
            ${isYes
                ? 'Approved! You can close this tab — your other device is now signing in.'
                : 'Blocked! The login attempt has been denied.'}
        </p>
    `;
    overlay.appendChild(card);
    document.body.appendChild(overlay);
}

/**
 * Checks if the page was opened from an Owner Gmail YES/NO button.
 * Updates Supabase and attempts to close the tab immediately.
 */
export async function handleOwnerApprovalUrlParams(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const reqId = params.get('owner_auth')?.trim();
    const decision = params.get('decision')?.trim().toLowerCase();
    if (!reqId || (decision !== 'yes' && decision !== 'no')) return false;

    if (supabase) {
        try {
            await supabase
                .from('user_created_games')
                .update({ status: decision })
                .eq('id', reqId)
                .eq('category', APPROVAL_CATEGORY);
        } catch (e) {
            console.warn('Owner approval update failed:', e);
        }
    }

    // Attempt to close the tab automatically so no extra tab stays open
    window.close();
    showApprovalDecisionBanner(decision);
    return true;
}

/**
 * Checks with the server whether the client is on the home network.
 */
export async function checkOwnerNetworkAllowed(): Promise<boolean> {
    try {
        const res = await fetch('/api/owner_net_check', { cache: 'no-store' });
        if (!res.ok) return false;
        const data = await res.json();
        return data?.allowed === true;
    } catch {
        return false;
    }
}

/**
 * Sends a YES / NO login approval email via s.2 to playard.game.team@gmail.com
 * and waits up to 30 seconds for YES or NO.
 * If 30s passes without a click, automatically denies, removes the approval email,
 * and sends a security warning email.
 */
export async function requestOwnerLoginApproval(
    onStatus: (msg: string, type: 'info' | 'success' | 'error') => void,
): Promise<boolean> {
    if (!supabase) {
        onStatus('Cloud verification unavailable.', 'error');
        return false;
    }

    const reqId = makeUuid();
    const { error: insertErr } = await supabase.from('user_created_games').insert({
        id: reqId,
        creator_username: 'Playard Owner',
        title: `OWNER_LOGIN:${reqId}`,
        description: JSON.stringify({ createdAt: Date.now(), target: OWNER_APPROVAL_EMAIL }),
        category: APPROVAL_CATEGORY,
        status: 'pending',
    });

    if (insertErr) {
        console.warn('Could not create owner approval row:', insertErr);
        onStatus('Could not start Gmail verification.', 'error');
        return false;
    }

    const origin = window.location.origin;
    const yesUrl = `${origin}/?owner_auth=${encodeURIComponent(reqId)}&decision=yes`;
    const noUrl = `${origin}/?owner_auth=${encodeURIComponent(reqId)}&decision=no`;

    // Send email ONLY via s.2 (/api/send_forgot with type=owner_login)
    try {
        const res = await fetch(
            `/api/send_forgot?to=${encodeURIComponent(OWNER_APPROVAL_EMAIL)}&type=owner_login&req_id=${encodeURIComponent(reqId)}&user=${encodeURIComponent('Playard Owner')}&yes_url=${encodeURIComponent(yesUrl)}&no_url=${encodeURIComponent(noUrl)}`,
        );
        if (!res.ok) {
            onStatus('s.2 email server returned an error.', 'error');
        }
    } catch (e) {
        console.warn('s.2 owner approval request error:', e);
        onStatus('Could not reach s.2 email server.', 'error');
    }

    onStatus(`Check ${OWNER_APPROVAL_EMAIL} and click YES or NO (${APPROVAL_TIMEOUT_SEC}s)...`, 'info');

    return new Promise<boolean>((resolve) => {
        let settled = false;
        let remainingSec = APPROVAL_TIMEOUT_SEC;

        const overlay = document.createElement('div');
        overlay.style.cssText =
            'position:fixed;inset:0;z-index:99998;background:rgba(5,8,15,0.86);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif;';
        const box = document.createElement('div');
        box.style.cssText =
            'max-width:420px;width:100%;background:#0f172a;border:2px solid #38bdf8;border-radius:16px;padding:24px;text-align:center;color:#f8fafc;box-shadow:0 20px 50px rgba(0,0,0,0.65);';
        box.innerHTML = `
            <div style="font-size:40px;margin-bottom:10px;">📧</div>
            <h3 style="margin:0 0 8px;font-size:19px;color:#38bdf8;">Owner Login Approval</h3>
            <p style="margin:0 0 12px;font-size:13.5px;color:#cbd5e1;line-height:1.5;">
                A confirmation Gmail with <strong>YES</strong> and <strong>NO</strong> buttons was sent to
                <strong style="color:#facc15;">${OWNER_APPROVAL_EMAIL}</strong>.
            </p>
            <div id="owner-approval-countdown" style="font-size:22px;font-weight:900;color:#facc15;margin-bottom:16px;">${remainingSec}s</div>
        `;

        const countdownEl = box.querySelector('#owner-approval-countdown') as HTMLDivElement;

        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.cssText =
            'padding:9px 20px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-weight:700;font-size:13px;cursor:pointer;';

        const cleanup = () => {
            clearInterval(pollTimer);
            clearInterval(countdownTimer);
            clearTimeout(timeoutTimer);
            overlay.remove();
        };

        cancelBtn.onclick = async () => {
            if (settled) return;
            settled = true;
            cleanup();
            try {
                await supabase
                    ?.from('user_created_games')
                    .update({ status: 'no' })
                    .eq('id', reqId)
                    .eq('category', APPROVAL_CATEGORY);
            } catch {
                // ignore
            }
            onStatus('Login cancelled.', 'error');
            resolve(false);
        };

        box.appendChild(cancelBtn);
        overlay.appendChild(box);
        document.body.appendChild(overlay);

        const countdownTimer = setInterval(() => {
            remainingSec = Math.max(0, remainingSec - 1);
            countdownEl.textContent = `${remainingSec}s`;
            if (remainingSec <= 10) {
                countdownEl.style.color = '#ef4444';
            }
        }, 1000);

        const pollTimer = setInterval(async () => {
            if (settled || !supabase) return;
            try {
                const { data } = await supabase
                    .from('user_created_games')
                    .select('status')
                    .eq('id', reqId)
                    .single();
                const st = String(data?.status || '').toLowerCase();
                if (st === 'yes') {
                    settled = true;
                    cleanup();
                    resolve(true);
                } else if (st === 'no') {
                    settled = true;
                    cleanup();
                    onStatus('🚫 Login denied via Gmail!', 'error');
                    resolve(false);
                }
            } catch {
                // keep polling
            }
        }, 1200);

        const timeoutTimer = setTimeout(async () => {
            if (settled) return;
            settled = true;
            cleanup();
            try {
                await supabase
                    ?.from('user_created_games')
                    .update({ status: 'no' })
                    .eq('id', reqId)
                    .eq('category', APPROVAL_CATEGORY);
            } catch {
                // ignore
            }
            // Tell s.2 to delete the expired approval email and send a security alert email
            fetch(
                `/api/send_forgot?to=${encodeURIComponent(OWNER_APPROVAL_EMAIL)}&type=owner_timeout&req_id=${encodeURIComponent(reqId)}&user=${encodeURIComponent('Playard Owner')}`,
            ).catch(() => {});
            onStatus('⏱️ 30s expired — login automatically denied & security alert sent.', 'error');
            resolve(false);
        }, APPROVAL_TIMEOUT_SEC * 1000);
    });
}

/**
 * Sends a 6-digit 2FA login code via s.2 and prompts the user to enter it.
 */
export async function requestUser2FaCode(
    username: string,
    email: string,
    onStatus: (msg: string, type: 'info' | 'success' | 'error') => void,
): Promise<boolean> {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = Date.now() + 5 * 60 * 1000;

    onStatus(`Sending 6-digit code to ${email}...`, 'info');
    try {
        const res = await fetch(
            `/api/send_forgot?to=${encodeURIComponent(email)}&type=2fa_login&code=${encodeURIComponent(code)}&user=${encodeURIComponent(username)}`,
        );
        if (!res.ok) throw new Error('s.2 error');
    } catch {
        onStatus('Could not send 2FA code via s.2.', 'error');
        return false;
    }

    return new Promise<boolean>((resolve) => {
        const overlay = document.createElement('div');
        overlay.style.cssText =
            'position:fixed;inset:0;z-index:99998;background:rgba(5,8,15,0.86);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif;';
        const box = document.createElement('div');
        box.style.cssText =
            'max-width:400px;width:100%;background:#0f172a;border:2px solid #38bdf8;border-radius:16px;padding:24px;text-align:center;color:#f8fafc;box-shadow:0 20px 50px rgba(0,0,0,0.65);';
        box.innerHTML = `
            <div style="font-size:38px;margin-bottom:8px;">🔐</div>
            <h3 style="margin:0 0 8px;font-size:19px;color:#38bdf8;">2-Step Verification</h3>
            <p style="margin:0 0 14px;font-size:13px;color:#cbd5e1;line-height:1.5;">
                Enter the 6-digit login code sent to <strong style="color:#facc15;">${email}</strong>:
            </p>
        `;

        const inp = document.createElement('input');
        inp.type = 'text';
        inp.maxLength = 6;
        inp.placeholder = '6-digit code';
        inp.style.cssText =
            'width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #475569;background:#020617;color:#fff;font-size:18px;text-align:center;letter-spacing:6px;font-weight:800;margin-bottom:10px;';

        const errEl = document.createElement('div');
        errEl.style.cssText = 'font-size:12px;color:#f87171;min-height:16px;margin-bottom:10px;font-weight:700;';

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex;gap:8px;';

        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.cssText =
            'flex:1;padding:10px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-weight:700;cursor:pointer;';
        cancelBtn.onclick = () => {
            overlay.remove();
            onStatus('Login cancelled.', 'error');
            resolve(false);
        };

        const verifyBtn = document.createElement('button');
        verifyBtn.textContent = 'Verify & Log In';
        verifyBtn.style.cssText =
            'flex:1.4;padding:10px;border-radius:8px;border:none;background:#22c55e;color:#052e16;font-weight:800;cursor:pointer;';
        verifyBtn.onclick = () => {
            if (Date.now() > expiresAt) {
                errEl.textContent = 'Code expired. Please log in again.';
                return;
            }
            if (inp.value.trim() !== code) {
                errEl.textContent = 'Incorrect 6-digit code!';
                return;
            }
            overlay.remove();
            resolve(true);
        };

        btnRow.append(cancelBtn, verifyBtn);
        box.append(inp, errEl, btnRow);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        inp.focus();
    });
}

const USER_2FA_CATEGORY = 'user_2fa_config';

export async function saveUser2FaConfigToSupabase(username: string, enabled: boolean, email: string): Promise<void> {
    if (!supabase || !username) return;
    const cleanUser = username.toLowerCase().trim();
    const title = `2FA:${cleanUser}`;
    const payload = JSON.stringify({ enabled, email: email.toLowerCase().trim(), updatedAt: Date.now() });
    try {
        const { data: existing } = await supabase
            .from('user_created_games')
            .select('id')
            .eq('category', USER_2FA_CATEGORY)
            .eq('creator_username', cleanUser)
            .limit(1);
        if (existing && existing.length > 0) {
            await supabase
                .from('user_created_games')
                .update({ description: payload, status: enabled ? 'enabled' : 'disabled' })
                .eq('id', existing[0].id);
        } else {
            await supabase.from('user_created_games').insert({
                id: makeUuid(),
                creator_username: cleanUser,
                title,
                description: payload,
                category: USER_2FA_CATEGORY,
                status: enabled ? 'enabled' : 'disabled',
            });
        }
    } catch (e) {
        console.warn('Could not save 2FA config to Supabase:', e);
    }
}

export async function getUser2FaConfigFromSupabase(username: string): Promise<{ enabled: boolean; email: string } | null> {
    if (!supabase || !username) return null;
    const cleanUser = username.toLowerCase().trim();
    try {
        const { data } = await supabase
            .from('user_created_games')
            .select('description, status')
            .eq('category', USER_2FA_CATEGORY)
            .eq('creator_username', cleanUser)
            .limit(1);
        if (data && data.length > 0) {
            const parsed = typeof data[0].description === 'string' ? JSON.parse(data[0].description) : data[0].description;
            return {
                enabled: data[0].status === 'enabled' && parsed?.enabled === true,
                email: String(parsed?.email || ''),
            };
        }
    } catch {
        // ignore
    }
    return null;
}
