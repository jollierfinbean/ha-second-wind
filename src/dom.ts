import { t } from "./i18n.ts";

// Small DOM helpers. Only APIs that exist on old browsers (iOS 9 / Android 4.4):
// no Element.append/remove, CSS.escape, URL, fetch or NodeList.forEach.

/** An element that index.html always has. */
export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  var node = document.getElementById(id);
  if (!node) throw new Error("#" + id + " is missing from index.html");
  return node as T;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string | null, text?: string | null): HTMLElementTagNameMap[K] {
  var e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

export function show(node: Element, visible: boolean) {
  if (visible) node.classList.remove("hidden");
  else node.classList.add("hidden");
}

export function clear(node: Node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

// fetch is missing on iOS 9 and Android 4.4, so use XHR.
export function getText(url: string): Promise<string> {
  return new Promise(function (resolve, reject) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.responseText);
      else {
        reject(new Error("HTTP " + xhr.status));
      }
    };
    xhr.onerror = function () { reject(new Error(t("err.network"))); };
    xhr.send();
  });
}
