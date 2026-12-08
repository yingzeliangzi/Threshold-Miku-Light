/* Threshold-Miku Light - Friends JS
   Runs in the friends list, the chat windows, and the menus and dialogs
   opened from them (every window whose body has friendsui-container).

   Menus opened from the friends list fit their window.

   A friend's right-click menu (and its 管理 / トレード中 submenus) is a
   window of its own. Steam sizes that window to the menu once, as the menu
   appears, which is usually before the skin's CSS has loaded. The skin's
   roomier rows then no longer fit, and the bottom and right of the menu are
   cut off. Steam measures the menu again (and resizes and re-places the
   window, flipping it up near the bottom of the screen as usual) whenever
   nodes inside it change, so when the menu's size stops matching its
   window, add and remove an empty node in it. */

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
