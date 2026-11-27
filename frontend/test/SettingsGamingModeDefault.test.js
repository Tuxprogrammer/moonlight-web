/*
 * MoonlightWeb — TNR suite.
 * GPLv3 — see repository LICENSE.
 *
 * Mouse Gaming Mode: the box on the Settings page must show what a launch
 * will send. A launch posts the browser's stored settings as they are, and
 * for a missing gaming_mode the server uses its own saved value (default
 * off). Stored settings saved before the field existed (or never saved with
 * it) have no gaming_mode; the box used to read that as on, so it showed
 * ticked while every stream started with the mouse uncaptured. Such settings
 * now take the server's value, saved in this browser only.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../js/api/BackendClient.js', () => ({
    BackendClient: {
        getAuthStatus: vi.fn(async () => ({ has_session: false })),
        getStreamingSettings: vi.fn(async () => ({})),
        saveStreamingSettings: vi.fn(async () => ({})),
        getMetricsReporting: vi.fn(),
        setMetricsReporting: vi.fn(async () => ({ enabled: true })),
    },
}));
vi.mock('../js/ui/Toast.js', () => ({
    Toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
// jsdom has no fine pointer, so the real check hides the checkbox.
vi.mock('../js/util/BrowserDetect.js', async (importOriginal) => ({
    ...(await importOriginal()),
    supportsGamingMode: () => true,
}));
vi.mock('../js/i18n/i18n.js', () => ({
    t: (key) => 'text:' + key,
    getLanguage: () => 'en',
    setLanguage: vi.fn(),
    AVAILABLE_LANGUAGES: [{ code: 'en', label: 'English' }],
}));

import { SettingsView } from '../js/ui/SettingsView.js';
import { BackendClient } from '../js/api/BackendClient.js';

const STORAGE_KEY = 'mw-streaming-settings';

describe('SettingsView Mouse Gaming Mode default', () => {
    let view;

    beforeEach(() => {
        document.body.innerHTML = '<div id="settings"></div>';
        localStorage.clear();
        vi.clearAllMocks();
        view = new SettingsView(document.getElementById('settings'), () => {});
    });

    it('is off before anything is loaded', () => {
        expect(view._gamingMode).toBe(false);
    });

    it('stays off for stored settings that have no gaming_mode', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ video_codec: 'auto' }));
        await view._loadState();
        expect(view._gamingMode).toBe(false);
    });

    it('adopts and saves the server value when stored settings have no gaming_mode', async () => {
        // The launch falls back to the server's own value for a missing field,
        // so the box must show that value, whichever way the server is set.
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ video_codec: 'auto' }));
        BackendClient.getStreamingSettings.mockResolvedValueOnce({ gaming_mode: true });
        await view._loadState();
        expect(view._gamingMode).toBe(true);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).gaming_mode).toBe(true);
    });

    it('adopts a server value of off, and saves it', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ video_codec: 'auto' }));
        BackendClient.getStreamingSettings.mockResolvedValueOnce({ gaming_mode: false });
        await view._loadState();
        expect(view._gamingMode).toBe(false);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).gaming_mode).toBe(false);
    });

    it("adopting the server value never posts this browser's settings to the server", async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ video_codec: 'auto' }));
        BackendClient.getStreamingSettings.mockResolvedValueOnce({ gaming_mode: true });
        await view._loadState();
        expect(BackendClient.saveStreamingSettings).not.toHaveBeenCalled();
    });

    it('stays off, and saves nothing, when the server cannot be reached', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ video_codec: 'auto' }));
        BackendClient.getStreamingSettings.mockRejectedValueOnce(new Error('offline'));
        await view._loadState();
        expect(view._gamingMode).toBe(false);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual({ video_codec: 'auto' });
    });

    it('unreadable stored settings are replaced with the server defaults, not built-in ones', async () => {
        localStorage.setItem(STORAGE_KEY, '{not json');
        BackendClient.getStreamingSettings.mockResolvedValueOnce({
            gaming_mode: true,
            stream_height: 720,
        });
        await view._loadState();
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        expect(saved.gaming_mode).toBe(true);
        expect(saved.stream_height).toBe(720);
    });

    it('keeps a stored choice even when the server says otherwise', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ gaming_mode: false }));
        BackendClient.getStreamingSettings.mockResolvedValueOnce({ gaming_mode: true });
        await view._loadState();
        expect(view._gamingMode).toBe(false);
    });

    it('renders the checkbox unticked for stored settings that have no gaming_mode', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ video_codec: 'auto' }));
        await view._loadState();
        view.render();
        const box = view.container.querySelector('#settings-gaming-mode');
        expect(box).not.toBeNull();
        expect(box.checked).toBe(false);
    });

    it('renders the checkbox ticked when stored as true', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ gaming_mode: true }));
        await view._loadState();
        view.render();
        expect(view.container.querySelector('#settings-gaming-mode').checked).toBe(true);
    });

    it('is on only when stored as true', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ gaming_mode: true }));
        await view._loadState();
        expect(view._gamingMode).toBe(true);
    });

    it('stays off when stored as false', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ gaming_mode: false }));
        await view._loadState();
        expect(view._gamingMode).toBe(false);
    });

    it('follows the server on a first visit, and saves what it shows', async () => {
        BackendClient.getStreamingSettings.mockResolvedValueOnce({ gaming_mode: true });
        await view._loadState();
        expect(view._gamingMode).toBe(true);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).gaming_mode).toBe(true);
    });

    it('a first visit with no server value is off, and saved as off', async () => {
        await view._loadState();
        expect(view._gamingMode).toBe(false);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).gaming_mode).toBe(false);
    });
});
