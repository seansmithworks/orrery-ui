// Golden example: the step of a setup guide that needs code. The prose says what to do; the blocks hold only what
// the person pastes. The second block's long line scrolls sideways and takes focus to do so.
import { CodeBlock } from "../index";

export default function InstallStep() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-12)",
        maxWidth: "var(--layout-read)",
      }}
    >
      <p style={{ margin: 0 }}>Install the package, then load its styles once.</p>
      <CodeBlock language="bash">npm install @orrery-ui/iris</CodeBlock>
      <CodeBlock language="tsx">
        {`import { Iris } from "@orrery-ui/iris";
import "@orrery-ui/iris/styles.css"; // load once, at the root of the app, before any component that uses Iris`}
      </CodeBlock>
    </div>
  );
}
