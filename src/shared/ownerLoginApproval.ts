import emailjs from '@emailjs/browser';
import { supabase } from '../lib/supabase';
import { EMAILJS_PUBLIC_KEY, EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID } from './forgotPasswordService';

const OWNER_APPROVAL_EMAIL = 'playard.game.team@gmail.com';
const APPROVAL_CATEGORY = 'owner_login_approval';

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
        <p style="margin:0 0 22px;font-size:14px;color:#cbd5e1;line-height:1.5;">
            ${isYes
                ? 'Your login has been confirmed. You can close this tab — your other device is now signing in.'
                : 'The login attempt has been blocked.'}
        </p>
    `;

    const btn = document.createElement('button');
    btn.textContent = 'Continue to Playard';
    btn.style.cssText =
        'padding:11px 22px;border-radius:10px;border:none;background:linear-gradient(135deg,#00f2fe,#4facfe);color:#05080f;font-weight:800;font-size:14px;cursor:pointer;';
    btn.onclick = () => {
        const cleanUrl = `${window.location.origin}${window.location.pathname}`;
        window.history.replaceState({}, '', cleanUrl);
        overlay.remove();
    };
    card.appendChild(btn);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
}

/**
 * Checks if the page was opened from an Owner Gmail YES/NO button.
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

    showApprovalDecisionBanner(decision);
    return true;
}

/**
 * Sends a YES / NO login approval email to playard.game.team@gmail.com
 * and waits until the owner clicks YES or NO.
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

    // Send email via s.2 (/api/send_forgot with type=owner_login) or EmailJS fallback
    let sentViaS2 = false;
    try {
        const res = await fetch(
            `/api/send_forgot?to=${encodeURIComponent(OWNER_APPROVAL_EMAIL)}&type=owner_login&user=${encodeURIComponent('Playard Owner')}&yes_url=${encodeURIComponent(yesUrl)}&no_url=${encodeURIComponent(noUrl)}`,
        );
        if (res.ok) sentViaS2 = true;
    } catch {
        // Fallback below
    }

    if (!sentViaS2) {
        try {
            await emailjs.send(
                EMAILJS_SERVICE_ID,
                EMAILJS_TEMPLATE_ID,
                {
                    from_name: 'Playard Games',
                    sender_name: 'Playard Games',
                    to_name: 'Playard Owner',
                    to_email: OWNER_APPROVAL_EMAIL,
                    email: OWNER_APPROVAL_EMAIL,
                    user_email: OWNER_APPROVAL_EMAIL,
                    recipient: OWNER_APPROVAL_EMAIL,
                    reply_to: OWNER_APPROVAL_EMAIL,
                    username: 'Playard Owner',
                    subject: 'Playard Owner Login Approval (YES / NO)',
                    passcode: 'APPROVE',
                    message: `Someone is logging in as Playard Owner.\n\nClick YES to approve:\n${yesUrl}\n\nClick NO to deny:\n${noUrl}`,
                },
                EMAILJS_PUBLIC_KEY,
            );
        } catch (e) {
            console.warn('EmailJS owner approval fallback error:', e);
        }
    }

    onStatus(`Check ${OWNER_APPROVAL_EMAIL} and click YES or NO...`, 'info');

    return new Promise<boolean>((resolve) => {
        let settled = false;

        const overlay = document.createElement('div');
        overlay.style.cssText =
            'position:fixed;inset:0;z-index:99998;background:rgba(5,8,15,0.86);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif;';
        const box = document.createElement('div');
        box.style.cssText =
            'max-width:420px;width:100%;background:#0f172a;border:2px solid #38bdf8;border-radius:16px;padding:24px;text-align:center;color:#f8fafc;box-shadow:0 20px 50px rgba(0,0,0,0.65);';
        box.innerHTML = `
            <div style="font-size:40px;margin-bottom:10px;">📧</div>
            <h3 style="margin:0 0 8px;font-size:19px;color:#38bdf8;">Owner Login Approval</h3>
            <p style="margin:0 0 18px;font-size:13.5px;color:#cbd5e1;line-height:1.5;">
                A confirmation Gmail with <strong>YES</strong> and <strong>NO</strong> buttons was sent to
                <strong style="color:#facc15;">${OWNER_APPROVAL_EMAIL}</strong>.<br><br>
                Waiting for your response...
            </p>
        `;

        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.cssText =
            'padding:9px 20px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-weight:700;font-size:13px;cursor:pointer;';
        cancelBtn.onclick = async () => {
            if (settled) return;
            settled = true;
            clearInterval(pollTimer);
            clearTimeout(timeoutTimer);
            overlay.remove();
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

        const cleanup = () => {
            clearInterval(pollTimer);
            clearTimeout(timeoutTimer);
            overlay.remove();
        };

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
        }, 1500);

        const timeoutTimer = setTimeout(() => {
            if (settled) return;
            settled = true;
            cleanup();
            onStatus('Approval timed out. Please try again.', 'error');
            resolve(false);
        }, 180_000);
    });
}
