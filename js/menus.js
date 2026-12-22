/* Threshold-Miku Light - Menus JS
   Runs in every menu window (right-click menus on store / community pages,
   the tray menu, the root menus) and, through the friends patch, in the
   friends list, the chat windows and the menus opened from them.

   Right-click menus fit their window.

   A right-click menu (and its submenus) is a window of its own. Steam sizes
   that window to the menu once, as the menu appears, which is usually before
   the skin's CSS has loaded. The skinned menu is a little larger, so its
   right and bottom edges, with their rounded corners, are cut off. Steam
   measures the menu again (and resizes and re-places the window, flipping it
   up near the bottom of the screen as usual) whenever nodes inside it
   change, so when the menu's size stops matching its window, add and remove
   an empty node in it.

   The root menus (Steam, View ...) are kept hidden and measured again each
   time they open, so hidden windows are left alone. */

(() => {
    if (window.__mikuMenuFit) return;
    window.__mikuMenuFit = true;

    const start = () => {
        if (!document.body.classList.contains('ContextMenuPopupBody')) return;
        // Steam renders the menu (the element it measures) straight into
        // #popup_target
        const target = document.getElementById('popup_target');
        if (!target) return;

        const nudge = (menu) => {
            if (document.visibilityState !== 'visible') return;
            const r = menu.getBoundingClientRect();
            if (!r.width || !r.height) return;
            if (Math.abs(r.width - innerWidth) < 1.5 && Math.abs(r.height - innerHeight) < 1.5) return;
            const node = document.createComment('');
            menu.appendChild(node);
            node.remove();
        };

        const sizes = new ResizeObserver((entries) => {
            for (const e of entries) nudge(e.target);
        });

        let watched = null;
        const watch = () => {
            const menu = target.firstElementChild;
            if (menu === watched) return;
            if (watched) sizes.unobserve(watched);
            watched = menu;
            if (menu) sizes.observe(menu);
        };
        watch();
        new MutationObserver(watch).observe(target, { childList: true });
    };

    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
