import { Star } from './art/Ornaments';

interface MenuItemProps {
  id: string;
  label: string;
  onSelect(): void;
  autoFocus?: boolean;
}

/** A written line of a menu. The star marks the chosen one, whether chosen by mouse or keyboard. */
export function MenuItem({ id, label, onSelect, autoFocus }: MenuItemProps) {
  return (
    <button
      type="button"
      className="fl-item"
      data-id={id}
      data-autofocus={autoFocus ? '' : undefined}
      onPointerEnter={(event) => event.currentTarget.focus()}
      onClick={onSelect}
    >
      <Star />
      <span>{label}</span>
    </button>
  );
}
