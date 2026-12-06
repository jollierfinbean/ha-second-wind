// Views and the tab bar. The URL hash (#path) picks the view; subviews have no tab and show a
// back button instead, as in Home Assistant.
import { el, show, clear } from "./dom.ts";
import { t } from "./i18n.ts";
import { setIcon } from "./icons.ts";
import { UI_ICONS } from "./icon-defaults.ts";
import type { ViewConfig, Views } from "./types.ts";

export function viewByPath(views: ViewConfig[], path: string): ViewConfig | null {
  for (var i = 0; i < views.length; i++) {
    var v = views[i];
    if (v && v.path === path) return v;
  }
  return null;
}

/** The view for a location hash ("#kitchen"); the first view if none matches. */
export function viewForHash(views: Views, hash: string): ViewConfig {
  var path = hash.replace(/^#/, "");
  try {
    path = decodeURIComponent(path);
  } catch (e) {
    /* malformed %-escape: use the raw hash */
  }
  return viewByPath(views, path) || views[0];
}

/** The views that get a tab: all but subviews. */
export function tabViews(views: ViewConfig[]): ViewConfig[] {
  return views.filter(function (v) { return !v.subview; });
}

/**
 * Where a subview's back button goes: back="…", else the view we came from (previousPath) if it
 * links here, else the first view that links here, else the first tab.
 */
export function backTarget(views: Views, view: ViewConfig, previousPath: string | null): ViewConfig {
  var target: ViewConfig | null = null;
  var firstLink = view.backlinks[0];
  if (view.back) target = viewByPath(views, view.back);
  else if (previousPath && view.backlinks.indexOf(previousPath) !== -1) target = viewByPath(views, previousPath);
  else if (firstLink) target = viewByPath(views, firstLink);
  // The build checks these paths and that some view is not a subview; this is only for safety.
  return target || tabViews(views)[0] || views[0];
}

function hrefOf(view: ViewConfig): string {
  return "#" + encodeURIComponent(view.path);
}

/** Fills the tab bar: tabs for normal views, a back bar for a subview. */
export function renderTabs(tabs: HTMLElement, views: Views, active: ViewConfig, previousPath: string | null) {
  clear(tabs);
  if (active.subview) {
    var target = backTarget(views, active, previousPath);
    var back = el("a", "tab back");
    var icon = el("span", "icon");
    setIcon(icon, "mdi:" + UI_ICONS.back);
    back.appendChild(icon);
    back.appendChild(document.createTextNode(target.title));
    back.href = hrefOf(target);
    back.title = t("nav.back");
    tabs.appendChild(back);
    tabs.appendChild(el("span", "subview-title", active.title));
    tabs.className = "subview-bar";
    show(tabs, true);
    return;
  }
  tabs.className = "";
  var list = tabViews(views);
  show(tabs, list.length > 1);
  list.forEach(function (v) {
    var a = el("a", v === active ? "tab active" : "tab");
    if (v.icon) {
      var tabIcon = el("span", "icon");
      setIcon(tabIcon, v.icon);
      a.appendChild(tabIcon);
    }
    a.appendChild(document.createTextNode(v.title));
    a.href = hrefOf(v);
    tabs.appendChild(a);
  });
}
