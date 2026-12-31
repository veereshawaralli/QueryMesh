import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Icon from "./icons";
import type { Drafts } from "./practice-room";

const Room = dynamic(() => import("./practice-room"), {
  loading: () => (
    <div className="panelContent">Opening interview practice…</div>
  ),
});

export default function Practice() {
  const modal = useRef<HTMLDialogElement>(null);
  const [drafts] = useState<Drafts>({});
  const [open, setOpen] = useState(false);
  function show() {
    setOpen(true);
    modal.current?.showModal();
  }
  useEffect(() => {
    if (new URLSearchParams(location.search).has("practice")) show();
  }, []);
  return (
    <>
      <button
        aria-label="Interview practice"
        title="Interview practice"
        aria-haspopup="dialog"
        onClick={show}
      >
        <Icon name="terminal" size={19} />
        <span className="practiceLabel">Practice</span>
      </button>
      <dialog
        ref={modal}
        className="workspacePanel practice"
        aria-label="Interview practice"
        onClose={() => {
          setOpen(false);
          const url = new URL(location.href);
          if (url.searchParams.has("practice")) {
            url.searchParams.delete("practice");
            history.replaceState(history.state, "", url);
          }
        }}
      >
        {open && <Room drafts={drafts} close={() => modal.current?.close()} />}
      </dialog>
    </>
  );
}
