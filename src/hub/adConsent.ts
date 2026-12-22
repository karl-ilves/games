import { getCurrentUserProfile, calculateAge } from '../auth';

export interface CookieConsentState {
    version: 1;
    essential: true;
    analytics: boolean;
    adsPersonalization: boolean;
    updatedAt: string;
}

const CONSENT_STORAGE_KEY = 'playard_cookie_consent_v1';
const ADSENSE_SCRIPT_ID = 'playard-adsense-script';

let isInitialized = false;
let isScriptInjected = false;
let lastTriggerElement: HTMLElement | null = null;

function getWindowRef(): any {
    return typeof window !== 'undefined' ? (window as any) : null;
}

function ensureGtag(): (...args: any[]) => void {
    const win = getWindowRef();
    if (!win) return () => {};
    win.dataLayer = win.dataLayer || [];
    if (typeof win.gtag !== 'function') {
        win.gtag = function gtag() {
            // Google tags read `arguments`-style objects from dataLayer.
            win.dataLayer.push(arguments);
        };
    }
    return win.gtag;
}

function ensureH5AdPlaceholders(): void {
    const win = getWindowRef();
    if (!win) return;
    win.adsbygoogle = win.adsbygoogle || [];
    if (typeof win.adBreak !== 'function') {
        win.adBreak = (o: unknown) => {
            win.adsbygoogle.push(o);
        };
    }
    if (typeof win.adConfig !== 'function') {
        win.adConfig = (o: unknown) => {
            win.adsbygoogle.push(o);
        };
    }
}

/**
 * Returns the saved cookie consent state, or null if the visitor has not made a choice yet.
 */
export function getCookieConsent(): CookieConsentState | null {
    try {
        const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1) {
            return {
                version: 1,
                essential: true,
                analytics: Boolean(parsed.analytics),
                adsPersonalization: Boolean(parsed.adsPersonalization),
                updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : ''
            };
        }
    } catch {
        // Ignore corrupted consent storage; treat as undecided.
    }
    return null;
}

/**
 * Determines whether the currently logged-in user profile falls under under-13 COPPA / GDPR-K protections.
 */
export function isMinorProtectedSession(): boolean {
    const profile = getCurrentUserProfile();
    if (!profile) return false;
    if (typeof profile.age === 'number' && Number.isFinite(profile.age)) {
        return profile.age < 13;
    }
    if (typeof profile.birthDate === 'string' && profile.birthDate.trim().length > 0) {
        const computed = calculateAge(profile.birthDate);
        if (Number.isFinite(computed) && computed >= 0) {
            return computed < 13;
        }
    }
    return false;
}

function isValidAdSenseClientId(value: string): boolean {
    const cleaned = value.trim();
    if (!/^ca-pub-\d{10,20}$/.test(cleaned)) return false;
    return !/^ca-pub-0+$/.test(cleaned);
}

/**
 * Resolves a configured Google AdSense / H5 Games Ads publisher ID (`ca-pub-...`)
 * from meta tags or Vite environment config, returning an empty string when unconfigured.
 */
export function getConfiguredAdSenseClient(overrideId?: string): string {
    if (overrideId && isValidAdSenseClientId(overrideId)) {
        return overrideId.trim();
    }
    const meta = document.querySelector<HTMLMetaElement>('meta[name="google-adsense-account"]');
    if (meta && isValidAdSenseClientId(meta.content || '')) {
        return meta.content.trim();
    }
    const envClient = String(((import.meta as any).env?.VITE_ADSENSE_CLIENT) || '');
    if (isValidAdSenseClientId(envClient)) {
        return envClient.trim();
    }
    return '';
}

function buildEffectiveConsentSignals(consent: CookieConsentState | null) {
    const minorProtected = isMinorProtectedSession();
    const analyticsGranted = Boolean(consent?.analytics);
    const personalizationGranted = !minorProtected && Boolean(consent?.adsPersonalization);

    return {
        minorProtected,
        analyticsGranted,
        personalizationGranted,
        consentParams: {
            ad_storage: personalizationGranted ? 'granted' : 'denied',
            ad_user_data: personalizationGranted ? 'granted' : 'denied',
            ad_personalization: personalizationGranted ? 'granted' : 'denied',
            analytics_storage: analyticsGranted ? 'granted' : 'denied'
        }
    };
}

/**
 * Applies Google Consent Mode v2 and COPPA child-directed / non-personalized flags.
 */
export function applyGoogleConsentSignals(isDefaultInit = false): void {
    const gtag = ensureGtag();
    ensureH5AdPlaceholders();
    const win = getWindowRef();
    const consent = getCookieConsent();
    const { minorProtected, personalizationGranted, consentParams } = buildEffectiveConsentSignals(consent);

    if (isDefaultInit) {
        gtag('consent', 'default', {
            ...consentParams,
            wait_for_update: 500
        });
    } else {
        gtag('consent', 'update', consentParams);
    }

    if (win) {
        win.adsbygoogle = win.adsbygoogle || [];
        win.adsbygoogle.requestNonPersonalizedAds = personalizationGranted ? 0 : 1;
        if (typeof win.adConfig === 'function') {
            win.adConfig({
                preloadAdBreaks: 'on',
                sound: 'on',
                ...(minorProtected ? { tagForChildDirectedTreatment: true } : {})
            });
        }
    }
}

function saveCookieConsent(analytics: boolean, adsPersonalization: boolean): CookieConsentState {
    const minorProtected = isMinorProtectedSession();
    const nextState: CookieConsentState = {
        version: 1,
        essential: true,
        analytics,
        adsPersonalization: minorProtected ? false : adsPersonalization,
        updatedAt: new Date().toISOString()
    };

    try {
        localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(nextState));
    } catch {
        // Ignore storage quota failures in restricted private browsing modes.
    }

    applyGoogleConsentSignals(false);
    hideConsentBar();
    loadAdNetworkIfReady();
    return nextState;
}

function hideConsentBar(): void {
    const bar = document.getElementById('playard-consent-bar');
    if (bar) {
        bar.setAttribute('hidden', '');
    }
}

function showConsentBarIfNeeded(): void {
    const bar = document.getElementById('playard-consent-bar');
    if (!bar) return;
    if (getCookieConsent()) {
        bar.setAttribute('hidden', '');
    } else {
        bar.removeAttribute('hidden');
    }
}

function syncDialogCheckboxes(): void {
    const consent = getCookieConsent();
    const minorProtected = isMinorProtectedSession();
    const analyticsCheckbox = document.getElementById('consent-toggle-analytics') as HTMLInputElement | null;
    const adsCheckbox = document.getElementById('consent-toggle-ads') as HTMLInputElement | null;
    const minorNotice = document.getElementById('consent-minor-notice');

    if (analyticsCheckbox) {
        analyticsCheckbox.checked = Boolean(consent?.analytics);
    }
    if (adsCheckbox) {
        adsCheckbox.disabled = minorProtected;
        adsCheckbox.checked = minorProtected ? false : Boolean(consent?.adsPersonalization);
    }
    if (minorNotice) {
        if (minorProtected) {
            minorNotice.removeAttribute('hidden');
        } else {
            minorNotice.setAttribute('hidden', '');
        }
    }
}

/**
 * Opens the accessible Cookie & Privacy Preferences <dialog> modal.
 */
export function openCookiePreferences(trigger?: HTMLElement | null): void {
    const dialog = document.getElementById('playard-consent-dialog') as HTMLDialogElement | null;
    if (!dialog) return;

    lastTriggerElement = trigger || (document.activeElement as HTMLElement | null);
    syncDialogCheckboxes();

    if (!dialog.open) {
        dialog.showModal();
    }
}

function closeCookieDialog(): void {
    const dialog = document.getElementById('playard-consent-dialog') as HTMLDialogElement | null;
    if (dialog?.open) {
        dialog.close();
    }
}

function renderHubDisplayAdSlot(clientId: string): void {
    const slot = document.getElementById('playard-hub-ad-slot');
    if (!slot || slot.dataset.renderedClient === clientId) return;

    slot.dataset.renderedClient = clientId;
    slot.innerHTML = '';

    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.style.width = '100%';
    ins.style.minHeight = '90px';
    ins.dataset.adClient = clientId;
    ins.dataset.adFormat = 'auto';
    ins.dataset.fullWidthResponsive = 'true';
    slot.appendChild(ins);

    try {
        const win = getWindowRef();
        win.adsbygoogle = win.adsbygoogle || [];
        win.adsbygoogle.push({});
    } catch {
        // Ignore ad fill errors when offline or blocked.
    }
}

/**
 * Asynchronously loads Google AdSense / H5 Games Ads (`fetchpriority="low"`, `async`)
 * once a valid Publisher ID is configured. Safe no-op when unconfigured.
 */
export function loadAdNetworkIfReady(publisherId?: string): boolean {
    const clientId = getConfiguredAdSenseClient(publisherId);
    if (!clientId) {
        return false;
    }

    applyGoogleConsentSignals(false);
    renderHubDisplayAdSlot(clientId);

    if (isScriptInjected || document.getElementById(ADSENSE_SCRIPT_ID)) {
        return true;
    }

    const script = document.createElement('script');
    script.id = ADSENSE_SCRIPT_ID;
    script.async = true;
    script.setAttribute('fetchpriority', 'low');
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    document.head.appendChild(script);
    isScriptInjected = true;
    return true;
}

/**
 * Attempts to display a real Google H5 Games rewarded ad (`adBreak({ type: 'reward', ... })`).
 * Falls back cleanly to Playard's built-in promo player when no real Publisher ID is active
 * or when no external ad fill is returned.
 */
export function requestRewardedAd(
    onRewardGranted: () => void,
    onFallback: () => void,
    onRewardDismissed?: () => void
): void {
    const clientId = getConfiguredAdSenseClient();
    const win = getWindowRef();
    if (!clientId || !win || typeof win.adBreak !== 'function') {
        onFallback();
        return;
    }

    let settled = false;
    const settleOnce = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
    };

    try {
        win.adBreak({
            type: 'reward',
            name: 'playbux-reward',
            beforeReward: (showAdFn: () => void) => {
                showAdFn();
            },
            rewardGranted: () => {
                settleOnce(onRewardGranted);
            },
            adDismissed: () => {
                settleOnce(() => {
                    if (onRewardDismissed) {
                        onRewardDismissed();
                    }
                });
            },
            adBreakDone: (placementInfo: { breakStatus?: string }) => {
                const status = placementInfo?.breakStatus || '';
                if (status !== 'viewed' && status !== 'dismissed') {
                    settleOnce(onFallback);
                }
            }
        });
    } catch {
        settleOnce(onFallback);
    }
}

function wireConsentDomListeners(): void {
    const btnAcceptAll = document.getElementById('btn-consent-accept-all');
    const btnEssential = document.getElementById('btn-consent-essential');
    const btnOpenPrefs = document.getElementById('btn-consent-preferences');
    const btnFooterPrefs = document.getElementById('btn-open-cookie-prefs');

    const dialog = document.getElementById('playard-consent-dialog') as HTMLDialogElement | null;
    const btnDialogClose = document.getElementById('btn-consent-dialog-close');
    const btnDialogSave = document.getElementById('btn-consent-dialog-save');
    const btnDialogAcceptAll = document.getElementById('btn-consent-dialog-accept-all');
    const btnDialogEssential = document.getElementById('btn-consent-dialog-essential');

    btnAcceptAll?.addEventListener('click', () => saveCookieConsent(true, true));
    btnEssential?.addEventListener('click', () => saveCookieConsent(false, false));
    btnOpenPrefs?.addEventListener('click', (e) => openCookiePreferences(e.currentTarget as HTMLElement));
    btnFooterPrefs?.addEventListener('click', (e) => openCookiePreferences(e.currentTarget as HTMLElement));

    btnDialogClose?.addEventListener('click', closeCookieDialog);
    btnDialogAcceptAll?.addEventListener('click', () => {
        saveCookieConsent(true, true);
        closeCookieDialog();
    });
    btnDialogEssential?.addEventListener('click', () => {
        saveCookieConsent(false, false);
        closeCookieDialog();
    });
    btnDialogSave?.addEventListener('click', () => {
        const analyticsEl = document.getElementById('consent-toggle-analytics') as HTMLInputElement | null;
        const adsEl = document.getElementById('consent-toggle-ads') as HTMLInputElement | null;
        saveCookieConsent(Boolean(analyticsEl?.checked), Boolean(adsEl?.checked));
        closeCookieDialog();
    });

    if (dialog) {
        dialog.addEventListener('close', () => {
            if (lastTriggerElement && document.contains(lastTriggerElement)) {
                lastTriggerElement.focus();
            }
            lastTriggerElement = null;
        });

        // Light-dismiss fallback for browsers without HTMLDialogElement `closedBy` support (e.g., older Safari).
        if (!('closedBy' in HTMLDialogElement.prototype)) {
            dialog.addEventListener('click', (e) => {
                if (e.target === dialog) {
                    const rect = dialog.getBoundingClientRect();
                    if (
                        e.clientY < rect.top ||
                        e.clientY > rect.bottom ||
                        e.clientX < rect.left ||
                        e.clientX > rect.right
                    ) {
                        dialog.close();
                    }
                }
            });
        }
    }
}

/**
 * Bootstraps Playard's privacy-by-default cookie consent banner, accessible preference dialog,
 * under-13 child-safe ad flags, and async Google AdSense / H5 Games Ads loader.
 */
export function initAdConsentAndNetwork(): void {
    if (isInitialized) return;
    isInitialized = true;

    applyGoogleConsentSignals(true);
    wireConsentDomListeners();
    showConsentBarIfNeeded();
    loadAdNetworkIfReady();

    window.addEventListener('playard_auth_changed', () => {
        applyGoogleConsentSignals(false);
        syncDialogCheckboxes();
    });

    (window as any).__openPlayardCookiePreferences = openCookiePreferences;

    const params = new URLSearchParams(window.location.search);
    if (params.get('cookies') === '1') {
        openCookiePreferences();
        params.delete('cookies');
        const nextQuery = params.toString();
        const nextUrl = window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
        window.history.replaceState({}, '', nextUrl);
    }
}
