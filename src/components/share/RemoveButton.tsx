import type { ReactNode } from "react";
import { ConfirmButton } from "@/components/more/ui";
import type { Member } from "@/lib/model";

/** Asks before taking somebody out of the group, and says what happens to the links. */
export function RemoveButton({
  member,
  onRemove,
  children,
  label,
  className,
  disabled = false,
}: {
  member: Member;
  onRemove: () => Promise<void>;
  children: ReactNode;
  /** For a button that is only a picture. */
  label?: string;
  className: string;
  disabled?: boolean;
}) {
  return (
    <ConfirmButton
      className={className}
      disabled={disabled}
      {...(label ? { label } : {})}
      title={`Remove ${member.name} from the group?`}
      description="They can't open this trip anymore. All invite links are turned off too, so an old one can't let them back in. What they added to the plan stays."
      confirmLabel="Remove"
      onConfirm={onRemove}
    >
      {children}
    </ConfirmButton>
  );
}
