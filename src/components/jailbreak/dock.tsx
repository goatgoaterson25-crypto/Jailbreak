import { useState, type ReactNode } from "react";

type DockSpace = {
  background: string;
  aura: string;
};

export function Dock({
  space,
  children,
}: {
  space: DockSpace;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className={isOpen ? "dock open" : "dock closed"}>
      <button
        className="dock-pill"
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="dock-left">
          <span className="dock-dot" />
          <span>Your Space - {space.background} + {space.aura} Aura</span>
        </span>
        <span>{isOpen ? "Close v" : "Edit ^"}</span>
      </button>

      <div className="dock-sheet">
        <div className="drag-handle" />
        {children}
        <button
          className="dock-save"
          type="button"
          onClick={() => setIsOpen(false)}
        >
          Save Space
        </button>
      </div>
    </div>
  );
}
