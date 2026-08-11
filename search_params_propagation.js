$(function () {
    const LANDING_PAGE_PARAM = "landing_page";

    function getCurrentQueryParams() {
        const url = new URL(window.location.href);

        return Object.fromEntries(url.searchParams.entries());
    }

    // Which page the visitor landed on, in the same form as the self-hosted
    // landing pages: the pathname without its surrounding slashes.
    function currentPageSlug() {
        return window.location.pathname.replace(/^\/+|\/+$/g, "") || "index";
    }

    function appendUTMToLinks() {
        const params = getCurrentQueryParams();
        // First-touch: a visitor who lands on an LP and then browses the site keeps
        // being attributed to the LP, because the value travels with them.
        if (!params[LANDING_PAGE_PARAM]) {
            params[LANDING_PAGE_PARAM] = currentPageSlug();
        }

        document.querySelectorAll("a").forEach(link => {
            const href = link.getAttribute("href");
            if (href && (href.startsWith("/") || href.startsWith(window.location.origin)) && !href.includes("#") && !href.includes("mailto:") && !href.includes("tel:")) {
                const url = new URL(href, window.location.origin);

                // Only fill what the link doesn't already carry. Appending instead would
                // duplicate a parameter the link sets on purpose, and would pile up copies
                // as the visitor moves from page to page.
                Object.keys(params).forEach((key) => {
                    if (!url.searchParams.has(key)) {
                        url.searchParams.set(key, params[key]);
                    }
                });
                link.setAttribute("href", url.toString());
            }
        });
    }

    appendUTMToLinks();
});
