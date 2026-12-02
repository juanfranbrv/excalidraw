# Skills de Claude Code para Awordz Draw

Copias de los skills que usan los agentes con esta app. El original vive en la carpeta de skills del usuario (`~/.claude/skills/`); esta copia es para tenerlo versionado y compartirlo.

- [`awordz-draw`](awordz-draw/SKILL.md): dibuja diagramas y esquemas en draw.awordz.com con las herramientas WebMCP, desde Chrome con Claude in Chrome. Ver también la sección «WebMCP en Awordz Draw» del README.

Para instalarlo, copia la carpeta del skill a tu carpeta de skills:

```powershell
Copy-Item -Recurse docs/skills/awordz-draw "$HOME/.claude/skills/awordz-draw"
```

Si cambias el skill, actualiza las dos copias.
