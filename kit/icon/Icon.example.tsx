// Golden example: a notification row. Icons sit beside their text as decoration (no label), one icon stands alone
// and carries meaning (label), and the row's actions are icon buttons named by aria-label. No icon sets a stroke,
// size or color: the brand's tokens draw them and they take the text color. Spacing is token variables only.
import { useState } from "react";
import { Icon, IconButton } from "../index";

export default function NotificationRow() {
  const [starred, setStarred] = useState(false);
  const [read, setRead] = useState(false);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-12)",
        color: "var(--text)",
      }}
    >
      <Icon name={read ? "check" : "bell"} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4)",
          flex: 1,
          minWidth: 0,
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-4)",
          }}
        >
          Payout to savings
          <Icon name="lock" size={16} label="Private" />
        </span>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-4)",
            color: "var(--text-muted)",
          }}
        >
          <Icon name="clock" size={16} />
          Arrives Friday
        </span>
      </div>
      <IconButton
        variant="quiet"
        icon="star"
        aria-label={starred ? "Unstar" : "Star"}
        aria-pressed={starred}
        onClick={() => setStarred((s) => !s)}
      />
      <IconButton
        variant="quiet"
        icon="check"
        aria-label="Mark as read"
        disabled={read}
        onClick={() => setRead(true)}
      />
    </div>
  );
}
