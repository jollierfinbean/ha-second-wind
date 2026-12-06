import { t } from "./i18n.js";

// Small DOM helpers. Only APIs that exist on old browsers (iOS 9 / Android 4.4):
// no Element.append/remove, CSS.escape, URL, fetch or NodeList.forEach.

export function $(id) {
  return document.getElementById(id);
}

export function el(tag, className, text) {
  var e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

export function show(node, visible) {
  if (visible) node.classList.remove("hidden");
  else node.classList.add("hidden");
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

// fetch is missing on iOS 9 and Android 4.4, so use XHR.
export function getText(url) {
  return new Promise(function (resolve, reject) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.responseText);
      else {
        var err = new Error("HTTP " + xhr.status);
        err.status = xhr.status;
        reject(err);
      }
    };
    xhr.onerror = function () { reject(new Error(t("err.network"))); };
    xhr.send();
  });
}
