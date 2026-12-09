// Turns the content sections into tabs. Without this script every section stays visible, stacked.
const tabBar = document.querySelector(".tab-bar");
const tabs = Array.from(tabBar.querySelectorAll("[role=tab]"));
const panels = tabs.map((tab) => document.getElementById(tab.hash.slice(1)));

function activate(index, { focus = false } = {}) {
    tabs.forEach((tab, i) => {
        const selected = i === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[i].hidden = !selected;
    });
    document.body.dataset.tab = panels[index].id;

    // On narrow screens the tab bar scrolls sideways; keep the open tab in view.
    const tab = tabs[index];
    if (tab.offsetLeft < tabBar.scrollLeft
        || tab.offsetLeft + tab.offsetWidth > tabBar.scrollLeft + tabBar.clientWidth) {
        tabBar.scrollLeft = tab.offsetLeft;
    }
    if (focus) tabs[index].focus();
}

// A hash may name a tab or anything inside one (e.g. #stratosphere opens Career).
function activateFromLocation() {
    const target = location.hash && document.getElementById(location.hash.slice(1));
    const index = target ? panels.findIndex((panel) => panel.contains(target)) : -1;
    if (index >= 0) {
        activate(index);
    } else if (!document.body.dataset.tab) {
        activate(0);
    }
}

tabs.forEach((tab, index) => {
    tab.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (location.hash !== tab.hash) history.pushState(null, "", tab.hash);
        activate(index);
    });
});

tabBar.addEventListener("keydown", (event) => {
    const current = tabs.indexOf(document.activeElement);
    if (current < 0) return;
    const last = tabs.length - 1;
    const next = {
        ArrowRight: current === last ? 0 : current + 1,
        ArrowLeft: current === 0 ? last : current - 1,
        Home: 0,
        End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    history.replaceState(null, "", tabs[next].hash);
    activate(next, { focus: true });
});

// Links elsewhere on the page (header nav, "See them under Games") open their tab and scroll to the content.
document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || tabBar.contains(link)) return;
    const target = document.getElementById(link.hash.slice(1));
    const index = target ? panels.indexOf(target) : -1;
    if (index < 0) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    activate(index);
    tabBar.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});

window.addEventListener("hashchange", activateFromLocation);
window.addEventListener("popstate", activateFromLocation);
document.body.classList.add("has-tabs");
tabBar.hidden = false;
activateFromLocation();
