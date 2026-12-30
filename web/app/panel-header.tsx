import Icon from "./icons";

export default function PanelHeader({
  id,
  icon,
  title,
  label,
  close,
  closeLabel = "Close",
}: {
  id: string;
  icon: "terminal" | "docs" | "pulse" | "bookmark" | "cloud";
  title: string;
  label: string;
  close: () => void;
  closeLabel?: string;
}) {
  return (
    <header className="panelHeader">
      <div className="panelLabel">
        <Icon name={icon} size={17} />
        {label}
      </div>
      <h2 id={id}>{title}</h2>
      <button className="panelClose" aria-label={closeLabel} onClick={close}>
        <Icon name="close" size={18} />
      </button>
    </header>
  );
}
