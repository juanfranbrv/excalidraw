import { DefaultSidebar, Sidebar } from "@excalidraw/excalidraw";
import { messageCircleIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";

import { CommentsPanel } from "../awordz/CommentsPanel";

// Barra lateral: biblioteca y búsqueda (de Excalidraw) y la pestaña "Comentarios".
// Los dibujos del equipo van en su propia ventana (awordz/DrawingsDialog.tsx).
export const AppSidebar = () => {
  const { openSidebar } = useUIAppState();

  return (
    <DefaultSidebar>
      <DefaultSidebar.TabTriggers>
        <Sidebar.TabTrigger
          tab="comments"
          title="Comentarios"
          style={{ opacity: openSidebar?.tab === "comments" ? 1 : 0.4 }}
        >
          {messageCircleIcon}
        </Sidebar.TabTrigger>
      </DefaultSidebar.TabTriggers>
      <Sidebar.Tab tab="comments">
        <CommentsPanel />
      </Sidebar.Tab>
    </DefaultSidebar>
  );
};
