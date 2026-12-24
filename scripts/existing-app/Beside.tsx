"use client";

// The new page: Orrery's parts next to the app's own.
import { Button } from "ORRERY";
import Ours from "./Ours";
import Theirs from "./Theirs";

export default function Beside() {
  return (
    <main style={{ display: "grid", gap: 24, width: 900, padding: 24, boxSizing: "border-box" }}>
      {/* A whole number of pixels tall, so what comes after it is drawn as it was on a page of its own. */}
      <div style={{ height: 360 }}>
        <Ours />
      </div>
      <Theirs />
      <Button data-wide className="rounded-none px-12">
        Wide
      </Button>
    </main>
  );
}
