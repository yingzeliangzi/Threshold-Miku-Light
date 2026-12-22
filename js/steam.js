/* Threshold-Miku Light - Steam JS (main window)

   Store / community pages: reload the first page after the library.

   While the library is shown, Steam parks the main window's web view on a
   blank data: page. The first store or community page loaded after that
   page cannot reach https://steamloopback.host (Steam's CEF sends those
   requests to the real network, where they fail), so the skin's
   css/webkit.css never loads and the page keeps Steam's navy background.
   Every later page in the view loads it fine, so when the view goes from
   the data: page to a store or community page, reload it once. */

(() => {
    if (window.__mikuWebViewFix) return;
    window.__mikuWebViewFix = true;

    // Same sites as the web patches in skin.json
    const themed = /^https:\/\/(([A-Za-z0-9-]+\.)*steampowered\.com|steamcommunity\.com)(\/|$)/;

    const manager = () => {
        try {
            return window.opener && window.opener.MainWindowBrowserManager;
        } catch (e) {
            return null;
        }
    };

    let lastURL = null;

    const check = () => {
        const m = manager();
        if (!m || !m.m_browser) return;
        // m_URL changes when the new page commits (its title is known, the
        // page is still loading); reloading right then costs the least time
        const url = m.m_URL || '';
        if (url === lastURL) return;
        const previous = lastURL;
        lastURL = url;
        if (previous && previous.startsWith('data:') && themed.test(url)) {
            try {
                m.m_browser.Reload();
            } catch (e) {
                /* web view gone or API changed: leave the page as it is */
            }
        }
    };

    setInterval(check, 250);
})();

/* Custom cursor over the window title bars.

   Steam marks the empty parts of a window's title bar as a window drag
   region (-webkit-app-region: drag). Over a drag region Windows handles the
   mouse itself and always draws its own arrow, so the skin's cursor
   disappears there. Here every window gets no drag regions at all, and the
   skin moves the window itself: pressing where Steam would have started a
   window drag moves the window with SteamClient.Window.MoveTo, a double
   click maximises / restores it, dragging a maximised window restores it
   under the pointer, and dropping it at the top edge of the screen
   maximises it.

   Whether a point "would have been" a drag region is read from Steam's own
   CSS at the moment of the press (the override is switched off for that
   check), so the buttons inside title bars keep working exactly as before.

   The main window installs this into itself and into every other Steam
   window (friends list, chats, settings, dialogs), running the code inside
   each window so it keeps working when the main window is closed. A window
   opened while the main window is closed keeps Steam's own drag region. */

function mikuWindowDrag() {
    if (window.__mikuWindowDrag) return;
    const W = window.SteamClient && window.SteamClient.Window;
    if (!W || !W.MoveTo || !document.head) return;
    window.__mikuWindowDrag = true;

    const style = document.createElement('style');
    style.id = 'miku-window-drag';
    style.textContent = '* { -webkit-app-region: no-drag !important; app-region: no-drag !important; }';
    document.head.appendChild(style);

    const region = (el) => {
        const cs = getComputedStyle(el);
        return cs.getPropertyValue('-webkit-app-region') || cs.getPropertyValue('app-region');
    };

    // app-region is not inherited: the nearest element that sets drag or
    // no-drag decides, as in Chromium's region map
    const wouldDrag = (target) => {
        style.disabled = true;
        try {
            for (let el = target; el && el.nodeType === 1; el = el.parentElement) {
                const r = region(el);
                if (r === 'drag') return true;
                if (r === 'no-drag') return false;
            }
            return false;
        } finally {
            style.disabled = false;
        }
    };

    const scale = () => window.devicePixelRatio || 1;
    let st = null;          // the press / drag in progress
    let frame = 0;
    let suppressClick = false;
    let lastPress = { t: 0, x: 0, y: 0 };

    const flush = () => {
        frame = 0;
        if (!st || !st.to) return;
        const { x, y } = st.to;
        st.to = null;
        try {
            W.MoveTo(Math.round(x), Math.round(y), scale());
        } catch (e) {
            /* window gone */
        }
    };

    const moveTo = (x, y) => {
        st.to = { x, y };
        if (!frame) frame = requestAnimationFrame(flush);
    };

    // Restore a maximised window and put it under the pointer at the same
    // relative spot, like dragging a maximised window's title bar does
    const restoreUnderPointer = (sx, sy) => {
        st.restoring = true;
        const ratio = st.cx / Math.max(1, innerWidth);
        let done = false;
        const place = () => {
            if (done || !st) return;
            done = true;
            st.restoring = false;
            st.max = false;
            st.wx = sx - st.ox - ratio * innerWidth;
            st.wy = sy - st.oy - st.cy;
            st.sx = sx;
            st.sy = sy;
            moveTo(st.wx + (st.lastX - sx), st.wy + (st.lastY - sy));
        };
        addEventListener('resize', () => setTimeout(place, 30), { once: true });
        setTimeout(place, 500);
        W.ToggleMaximize();
    };

    const end = (e) => {
        if (!st) return;
        const s = st;
        st = null;
        try {
            document.documentElement.releasePointerCapture(s.id);
        } catch (x) {
            /* already released */
        }
        if (frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
        if (s.to) {
            try {
                W.MoveTo(Math.round(s.to.x), Math.round(s.to.y), scale());
            } catch (x) {
                /* window gone */
            }
        }
        // Dropped at the top edge of the screen: maximise
        if (e && e.type === 'pointerup' && s.moved && !s.restoring &&
            e.screenY <= (screen.availTop || 0) + 1) {
            W.ToggleMaximize();
        }
    };

    addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary || !wouldDrag(e.target)) {
            suppressClick = false;
            return;
        }
        // Over a drag region the page never sees the press: keep it that way
        e.preventDefault();
        e.stopPropagation();
        suppressClick = true;

        const now = Date.now();
        const dbl = now - lastPress.t < 500 &&
            Math.abs(e.screenX - lastPress.x) < 5 && Math.abs(e.screenY - lastPress.y) < 5;
        lastPress = dbl ? { t: 0, x: 0, y: 0 } : { t: now, x: e.screenX, y: e.screenY };
        if (dbl) {
            st = null;
            W.ToggleMaximize();
            return;
        }

        st = {
            id: e.pointerId,
            sx: e.screenX, sy: e.screenY,      // pointer at the press (screen)
            cx: e.clientX, cy: e.clientY,      // pointer at the press (window)
            wx: window.screenX, wy: window.screenY,
            // page origin relative to the window's position (0 in Steam's
            // frameless windows)
            ox: e.screenX - e.clientX - window.screenX,
            oy: e.screenY - e.clientY - window.screenY,
            lastX: e.screenX, lastY: e.screenY,
            moved: false, restoring: false, max: undefined, to: null,
        };
        const mine = st;
        W.IsWindowMaximized().then((m) => {
            if (st === mine) st.max = !!m;
        }, () => {
            if (st === mine) st.max = false;
        });
        try {
            document.documentElement.setPointerCapture(e.pointerId);
        } catch (x) {
            /* not capturable: moves outside the window are lost */
        }
    }, true);

    addEventListener('pointermove', (e) => {
        if (!st || e.pointerId !== st.id) return;
        e.stopPropagation();
        st.lastX = e.screenX;
        st.lastY = e.screenY;
        if (st.restoring) return;
        const dx = e.screenX - st.sx;
        const dy = e.screenY - st.sy;
        if (!st.moved) {
            if (dx * dx + dy * dy < 16 || st.max === undefined) return;
            st.moved = true;
            lastPress = { t: 0, x: 0, y: 0 };
            if (st.max) {
                restoreUnderPointer(e.screenX, e.screenY);
                return;
            }
        }
        moveTo(st.wx + dx, st.wy + dy);
    }, true);

    addEventListener('pointerup', (e) => {
        if (st && e.pointerId === st.id) end(e);
    }, true);
    addEventListener('pointercancel', (e) => {
        if (st && e.pointerId === st.id) end(e);
    }, true);
    document.documentElement.addEventListener('lostpointercapture', (e) => {
        if (st && e.pointerId === st.id) end(e);
    });

    // The click that ends a press on a drag region never reached the page
    // either
    const eatClick = (e) => {
        if (!suppressClick) return;
        suppressClick = false;
        e.preventDefault();
        e.stopPropagation();
    };
    addEventListener('click', eatClick, true);
    addEventListener('dblclick', (e) => {
        if (wouldDrag(e.target)) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);
}

(() => {
    if (window.__mikuWindowDragHost) return;
    window.__mikuWindowDragHost = true;

    const source = '(' + mikuWindowDrag.toString() + ')()';
    const install = () => {
        // this window too (does nothing once installed; retried in case the
        // page had no <head> or SteamClient yet)
        mikuWindowDrag();
        let popups;
        try {
            popups = [...window.opener.g_PopupManager.GetPopups()];
        } catch (e) {
            return;
        }
        for (const p of popups) {
            const w = p && p.m_popup;
            const name = (p && p.m_strName) || '';
            if (!w || w === window || /^contextmenu_|Overlay/i.test(name)) continue;
            try {
                if (w.closed || w.__mikuWindowDrag || !w.document || !w.document.head) continue;
                // run inside that window, so it does not depend on this one
                w.eval(source);
            } catch (e) {
                /* window closing or not ready yet: try again next round */
            }
        }
    };

    install();
    setInterval(install, 1000);
})();

/* Right-click menus get the skin's CSS before Steam measures them.

   Every right-click menu is a new window, which Steam sizes to the menu once
   the window's stylesheets and fonts are ready. The skin loader only adds its
   CSS a moment after that: the menu flashes dark, then grows past its window
   and loses its right and bottom corners. So the main window adds menus.css
   as soon as Steam creates such a window, which makes Steam wait for it and
   measure the skinned menu.

   menus.js goes in as well, for menus that still change size afterwards (the
   friends list's get more CSS from the loader). The loader adds both files
   again later, which changes nothing; that is what covers menus opened while
   there is no main window. */
(() => {
    if (window.__mikuMenuHost) return;

    const install = () => {
        const own = [...document.querySelectorAll('link[rel="stylesheet"]')]
            .find((l) => /\/css\/steam\.css(\?|$)/.test(l.href));
        let manager;
        try {
            manager = window.opener.g_PopupManager;
        } catch (e) {
            return false;
        }
        if (!own || !manager || !manager.AddPopupCreatedCallback) return false;
        const css = new URL('menus.css', own.href).href;
        const js = new URL('../js/menus.js', own.href).href;

        const style = (popup) => {
            try {
                if (!/^contextmenu_/.test(popup.m_strName || '')) return;
                const doc = popup.m_popup.document;
                if (doc.getElementById('miku-menu-css')) return;
                const link = doc.createElement('link');
                link.id = 'miku-menu-css';
                link.rel = 'stylesheet';
                link.href = css;
                const script = doc.createElement('script');
                script.type = 'module';
                script.src = js;
                doc.head.append(link, script);
            } catch (e) {
                /* window already gone or API changed: the loader still adds the CSS */
            }
        };
        const registration = manager.AddPopupCreatedCallback(style);
        addEventListener('pagehide', () => {
            if (registration && registration.Unregister) registration.Unregister();
        });
        return true;
    };

    window.__mikuMenuHost = true;
    if (install()) return;
    let tries = 0;
    const retry = setInterval(() => {
        if (install() || ++tries >= 60) clearInterval(retry);
    }, 500);
})();
