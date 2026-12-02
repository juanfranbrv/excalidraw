// Avisa cuando hay una versión nueva de la app y recarga la página.
//
// El service worker (vite-plugin-pwa, registerType "autoUpdate") guarda la
// app en caché. Tras publicar, la primera visita aún carga la versión vieja
// y el worker nuevo se instala de fondo. Cuando el worker nuevo toma el
// control (controllerchange), enseñamos un aviso y recargamos, para que
// nadie se quede con la página vieja (por ejemplo, sin el token de WebMCP).
//
// Si la persona está escribiendo, esperamos a que salga del campo de texto.

import "./awordz.scss";

const RELOAD_DELAY_MS = 2500;
// Una pestaña abierta mucho tiempo también busca versiones nuevas.
const UPDATE_CHECK_MS = 30 * 60 * 1000;

const isTyping = () => {
  const el = document.activeElement as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === "TEXTAREA" ||
      el.tagName === "INPUT" ||
      el.isContentEditable)
  );
};

let shown = false;

// Solo para los tests.
export const resetUpdateNotice = () => {
  shown = false;
  document.querySelector(".awordz-update")?.remove();
};

export const showUpdateNotice = (
  reload: () => void = () => window.location.reload(),
) => {
  if (shown) {
    return;
  }
  shown = true;

  const notice = document.createElement("div");
  notice.className = "awordz-update";
  notice.setAttribute("role", "status");

  const text = document.createElement("span");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Recargar ahora";
  button.addEventListener("click", () => reload());
  notice.append(text, button);
  document.body.appendChild(notice);

  const reloadSoon = () => {
    text.textContent = "Hay una versión nueva de Awordz Draw. Recargando…";
    window.setTimeout(reload, RELOAD_DELAY_MS);
  };

  if (isTyping()) {
    text.textContent =
      "Hay una versión nueva de Awordz Draw. Se recargará cuando termines de escribir.";
    const onFocusOut = () => {
      // focusout salta antes de mover el foco; miramos en el siguiente tick.
      window.setTimeout(() => {
        if (!isTyping()) {
          document.removeEventListener("focusout", onFocusOut);
          reloadSoon();
        }
      });
    };
    document.addEventListener("focusout", onFocusOut);
  } else {
    reloadSoon();
  }
};

export const registerServiceWorker = () => {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) {
    return;
  }

  // Si no había worker, el primero que toma el control no es una versión
  // nueva: es la primera instalación.
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) {
      showUpdateNotice();
    }
    hadController = true;
  });

  navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .then((registration) => {
      const check = () => registration.update().catch(() => {});
      window.setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          check();
        }
      });
    })
    .catch((error) => console.error("Service worker", error));
};
