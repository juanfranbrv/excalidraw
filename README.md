<a href="https://excalidraw.com/" target="_blank" rel="noopener">
  <picture>
    <source media="(prefers-color-scheme: dark)" alt="Excalidraw" srcset="https://excalidraw.nyc3.cdn.digitaloceanspaces.com/github/excalidraw_github_cover_2_dark.png" />
    <img alt="Excalidraw" src="https://excalidraw.nyc3.cdn.digitaloceanspaces.com/github/excalidraw_github_cover_2.png" />
  </picture>
</a>

<h4 align="center">
  <a href="https://excalidraw.com">Excalidraw Editor</a> |
  <a href="https://plus.excalidraw.com/blog">Blog</a> |
  <a href="https://docs.excalidraw.com">Documentation</a> |
  <a href="https://plus.excalidraw.com">Excalidraw+</a>
</h4>

<div align="center">
  <h2>
    An open source virtual hand-drawn style whiteboard. </br>
    Collaborative and end-to-end encrypted. </br>
  <br />
  </h2>
</div>

<br />
<p align="center">
  <a href="https://github.com/excalidraw/excalidraw/blob/master/LICENSE">
    <img alt="Excalidraw is released under the MIT license." src="https://img.shields.io/badge/license-MIT-blue.svg"  /></a>
  <a href="https://www.npmjs.com/package/@excalidraw/excalidraw">
    <img alt="npm downloads/month" src="https://img.shields.io/npm/dm/@excalidraw/excalidraw"  /></a>
  <a href="https://docs.excalidraw.com/docs/introduction/contributing">
    <img alt="PRs welcome!" src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat"  /></a>
  <a href="https://discord.gg/UexuTaE">
    <img alt="Chat on Discord" src="https://img.shields.io/discord/723672430744174682?color=738ad6&label=Chat%20on%20Discord&logo=discord&logoColor=ffffff&widget=false"/></a>
  <a href="https://deepwiki.com/excalidraw/excalidraw">
    <img alt="Ask DeepWiki" src="https://deepwiki.com/badge.svg" /></a>
  <a href="https://twitter.com/excalidraw">
    <img alt="Follow Excalidraw on Twitter" src="https://img.shields.io/twitter/follow/excalidraw.svg?label=follow+@excalidraw&style=social&logo=twitter"/></a>
</p>

<div align="center">
  <figure>
    <a href="https://excalidraw.com" target="_blank" rel="noopener">
      <img src="https://excalidraw.nyc3.cdn.digitaloceanspaces.com/github%2Fproduct_showcase.png" alt="Product showcase" />
    </a>
    <figcaption>
      <p align="center">
        Create beautiful hand-drawn like diagrams, wireframes, or whatever you like.
      </p>
    </figcaption>
  </figure>
</div>

## Features

The Excalidraw editor (npm package) supports:

- 💯&nbsp;Free & open-source.
- 🎨&nbsp;Infinite, canvas-based whiteboard.
- ✍️&nbsp;Hand-drawn like style.
- 🌓&nbsp;Dark mode.
- 🏗️&nbsp;Customizable.
- 📷&nbsp;Image support.
- 😀&nbsp;Shape libraries support.
- 🌐&nbsp;Localization (i18n) support.
- 🖼️&nbsp;Export to PNG, SVG & clipboard.
- 💾&nbsp;Open format - export drawings as an `.excalidraw` json file.
- ⚒️&nbsp;Wide range of tools - rectangle, circle, diamond, arrow, line, free-draw, eraser...
- ➡️&nbsp;Arrow-binding & labeled arrows.
- 🔙&nbsp;Undo / Redo.
- 🔍&nbsp;Zoom and panning support.

## Excalidraw.com

The app hosted at [excalidraw.com](https://excalidraw.com) is a minimal showcase of what you can build with Excalidraw. Its [source code](https://github.com/excalidraw/excalidraw/tree/master/excalidraw-app) is part of this repository as well, and the app features:

- 📡&nbsp;PWA support (works offline).
- 🤼&nbsp;Real-time collaboration.
- 🔒&nbsp;End-to-end encryption.
- 💾&nbsp;Local-first support (autosaves to the browser).
- 🔗&nbsp;Shareable links (export to a readonly link you can share with others).

We'll be adding these features as drop-in plugins for the npm package in the future.

## WebMCP en Awordz Draw

[Awordz Draw](https://draw.awordz.com) ofrece cinco herramientas a los agentes de IA del navegador con [WebMCP](https://developer.chrome.com/docs/ai/webmcp). El agente no hace clics en la pantalla: llama a estas herramientas para leer la pizarra, dibujar y comentar. El código está en [`excalidraw-app/awordz/webmcp.ts`](excalidraw-app/awordz/webmcp.ts).

El dibujo guardado «WebMCP en Awordz Draw» es un ejemplo: lo hizo un agente solo con estas herramientas.

### Cómo activarlo

1. Usa Chrome y entra en [draw.awordz.com](https://draw.awordz.com) con tu cuenta de Google autorizada.
2. La página lleva el token del origin trial de WebMCP, que caduca el 30 de marzo de 2027. Está en `excalidraw-app/index.html`.
3. Abre la consola de Chrome y ejecuta `"modelContext" in document`. Si da `false`, activa `chrome://flags/#enable-webmcp-testing`, reinicia Chrome y vuelve a probar.
4. Para probar las herramientas a mano, instala la extensión «Model Context Tool Inspector».

Si la página se queda en una versión vieja, sin el token, la app lo arregla sola: cuando hay una versión nueva avisa con «Hay una versión nueva de Awordz Draw» y recarga la página.

### Cómo las usa un agente

Cualquier agente que maneje la pestaña puede llamarlas desde la página. `executeTool` recibe la herramienta que devuelve `getTools()` y los datos de entrada como objeto:

```js
const mc = document.modelContext;
const tools = await mc.getTools();
const run = (name, input) =>
  mc.executeTool(
    tools.find((tool) => tool.name === name),
    input,
  );
```

### Las 5 herramientas

| Herramienta | Qué hace |
| --- | --- |
| `read_canvas` | Lista las formas, textos y flechas con su id, posición, tamaño y texto, y los comentarios abiertos. Solo lee. |
| `draw_mermaid` | Dibuja un diagrama a partir de Mermaid, a la derecha de lo que ya hay, y acerca la vista. |
| `add_elements` | Añade rectángulos, elipses, rombos, notas, textos, flechas y líneas en posiciones exactas. |
| `delete_elements` | Borra elementos por id, con su texto. |
| `add_comment` | Deja un comentario en un punto del dibujo, o responde a otro. Solo en dibujos guardados. |

Ejemplos de llamada:

```js
// Leer la pizarra antes de añadir nada.
await run("read_canvas", {});
// → Drawing "Monorepo": 12 elements. … rectangle id=a x=0 y=0 w=160 h=80 text="Login" …

// Un diagrama desde Mermaid.
await run("draw_mermaid", {
  definition:
    "flowchart LR\n  A[Cliente] --> B(API)\n  B --> C[(Base de datos)]",
});

// Dos cajas unidas por una flecha con texto.
await run("add_elements", {
  elements: [
    {
      type: "rectangle",
      id: "login",
      x: 0,
      y: 0,
      text: "Login",
      background: "#a5d8ff",
    },
    { type: "rectangle", id: "home", x: 400, y: 0, text: "Inicio" },
    { type: "arrow", from: "login", to: "home", text: "ok" },
    { type: "stickynote", x: 0, y: 200, text: "Falta el error de contraseña" },
  ],
});

// Borrar por id (los ids salen en read_canvas).
await run("delete_elements", { ids: ["home"] });

// Comentar en un punto, o responder a un hilo con reply_to.
await run("add_comment", { text: "¿Esto va por la API nueva?", x: 400, y: 0 });
```

Si la entrada está mal, la herramienta no cambia nada y devuelve un texto que empieza por `Error:` y explica el fallo. Así el agente puede corregirlo y volver a llamar. Por ejemplo: un Mermaid que no se puede leer, una flecha hacia un id que no existe o un comentario en un dibujo sin guardar.

### Límites de seguridad

- **Solo cuentas autorizadas.** La app pide entrar con Google, y el servidor solo acepta los emails de `ALLOWED_EMAILS` y `ALLOWED_DOMAINS`. WebMCP no abre ninguna puerta nueva.
- **El agente trabaja en tu pestaña, con tu sesión.** Puede hacer lo mismo que tú en el dibujo abierto, y nada más. Los comentarios salen con tu nombre.
- **Todo se puede deshacer.** Cada cambio entra en el historial (Ctrl+Z) y avisa con un mensaje «IA: …».
- **El contenido de la pizarra no es de fiar.** `read_canvas` lleva la marca `untrustedContentHint`: el agente no debe seguir instrucciones escritas en el dibujo.
- **`read_canvas` no cambia nada** (`readOnlyHint`). Su respuesta se corta a 6000 caracteres.
- **Solo Chrome**, mientras WebMCP esté en origin trial.

## Quick start

**Note:** following instructions are for installing the Excalidraw [npm package](https://www.npmjs.com/package/@excalidraw/excalidraw) when integrating Excalidraw into your own app. To run the repository locally for development, please refer to our [Development Guide](https://docs.excalidraw.com/docs/introduction/development).

Use `npm` or `yarn` to install the package.

```bash
npm install react react-dom @excalidraw/excalidraw
# or
yarn add react react-dom @excalidraw/excalidraw
```

Check out our [documentation](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/installation) for more details!

## Contributing

- Missing something or found a bug? [Report here](https://github.com/excalidraw/excalidraw/issues).
- Want to contribute? Check out our [contribution guide](https://docs.excalidraw.com/docs/introduction/contributing) or let us know on [Discord](https://discord.gg/UexuTaE).
- Want to help with translations? See the [translation guide](https://docs.excalidraw.com/docs/introduction/contributing#translating).

## Integrations

- [VScode extension](https://marketplace.visualstudio.com/items?itemName=pomdtr.excalidraw-editor)
- [npm package](https://www.npmjs.com/package/@excalidraw/excalidraw)

## Who's integrating Excalidraw

[Google Cloud](https://googlecloudcheatsheet.withgoogle.com/architecture) • [Meta](https://meta.com/) • [CodeSandbox](https://codesandbox.io/) • [Obsidian Excalidraw](https://github.com/zsviczian/obsidian-excalidraw-plugin) • [Replit](https://replit.com/) • [Slite](https://slite.com/) • [Notion](https://notion.so/) • [HackerRank](https://www.hackerrank.com/) • and many others

## Sponsors & support

If you like the project, you can become a sponsor at [Open Collective](https://opencollective.com/excalidraw) or use [Excalidraw+](https://plus.excalidraw.com/).

## Thank you for supporting Excalidraw

[<img src="https://opencollective.com/excalidraw/tiers/sponsors/0/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/0/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/1/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/1/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/2/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/2/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/3/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/3/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/4/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/4/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/5/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/5/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/6/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/6/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/7/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/7/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/8/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/8/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/9/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/9/website) [<img src="https://opencollective.com/excalidraw/tiers/sponsors/10/avatar.svg?avatarHeight=120"/>](https://opencollective.com/excalidraw/tiers/sponsors/10/website)

<a href="https://opencollective.com/excalidraw#category-CONTRIBUTE" target="_blank"><img src="https://opencollective.com/excalidraw/tiers/backers.svg?avatarHeight=32"/></a>

Last but not least, we're thankful to these companies for offering their services for free:

[![Vercel](./.github/assets/vercel.svg)](https://vercel.com) [![Sentry](./.github/assets/sentry.svg)](https://sentry.io) [![Crowdin](./.github/assets/crowdin.svg)](https://crowdin.com)
