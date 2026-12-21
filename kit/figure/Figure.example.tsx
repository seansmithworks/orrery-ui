// Golden example: the balance at the top of an account page. One hero number with its currency formatted by
// Intl, what it counts under it, and how it moved since last month, with the sign and an arrow beside the color.
// Below it, a smaller figure where a rise is bad, so the caller sets the tone, and a count whose change is an
// absolute number of tickets, not a percent, so the caller sets changeAs. Spacing is token variables only.
import { Figure } from "../index";

export default function AccountBalance() {
  return (
    <section
      aria-label="Operating account"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-24)",
      }}
    >
      <Figure
        size="l"
        value={48312.07}
        format={{ style: "currency", currency: "USD" }}
        label="Available balance"
        change={0.042}
        changeLabel="vs last month"
      />
      <Figure
        size="s"
        value={312}
        unit="ms"
        label="Checkout response time, 95th percentile"
        change={0.18}
        changeTone="caution"
        changeLabel="since the last deploy"
      />
      <Figure
        size="s"
        value={213}
        unit="signups"
        label="Signups this month"
        change={-81}
        changeAs="number"
        changeLabel="vs July"
      />
    </section>
  );
}
