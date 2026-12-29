/* Threshold-Miku Light - WebKit JS
   Runs in the store and community web pages.

   "Back to top" while something is open over the page.

   On a community hub, news and posts open in a layer over the page (images
   and guides in an older kind of layer). The page's own "back to top" button
   stays visible underneath, at the bottom right, but the layer takes every
   click, so nothing happens. While such a layer is open, the button under it
   is hidden (webkit.css) and the layer gets a copy, which scrolls the layer
   itself and shows once that is scrolled down. */

(() => {
    if (window.__mikuBackToTop || window.top !== window) return;
    window.__mikuBackToTop = true;

    const SHOW_FROM = 600;      // px, as on Steam's own pages
    let copy = null;

    const scrolls = (el) => el.scrollHeight > el.clientHeight + 80 &&
        el.clientHeight > innerHeight / 2 &&
        /auto|scroll/.test(getComputedStyle(el).overflowY);

    // The open layer: where the copy goes and what it has to scroll
    const layer = () => {
        const box = document.querySelector('.FullModalOverlay .ModalOverlayContent.active');
        if (box) {
            const area = [box, ...box.querySelectorAll('div')].find(scrolls);
            return { box, area };
        }
        const old = document.getElementById('modalContent');
        if (old && old.offsetWidth) {
            const frame = [...old.querySelectorAll('iframe')].find((f) => f.offsetWidth);
            let area = null;
            try {
                area = frame && frame.contentDocument.scrollingElement;
            } catch (e) {
                /* a page from another site */
            }
            return { box: old, area };
        }
        return null;
    };

    const update = () => {
        const button = document.getElementById('BackToTop');
        if (!button) return;
        const open = layer();
        document.documentElement.classList.toggle('miku-layer-open', !!open);
        if (copy && (!open || copy.parentNode !== open.box)) {
            copy.remove();
            copy = null;
        }
        if (!open || !open.area) return;
        if (!copy) {
            copy = button.cloneNode(true);
            copy.id = 'MikuBackToTop';
            copy.removeAttribute('style');
            copy.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const now = layer();
                if (now && now.area) now.area.scrollTop = 0;
                update();
            });
            open.box.appendChild(copy);
        }
        copy.classList.toggle('miku-show', open.area.scrollTop > SHOW_FROM);
    };

    // The layers come and go without a page load, and scrolling inside a
    // frame is not reported to this page
    setInterval(update, 400);
    addEventListener('scroll', update, true);
})();
