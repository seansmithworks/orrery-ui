import { CodeBlock } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "CodeBlock";
export const note = "strawman";

export default function CodeBlockSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <div className="spec-cell" data-cell="short">
        <span className="spec-label" aria-hidden="true">
          short
        </span>
        <CodeBlock language="bash">npm install @orrery-ui/iris</CodeBlock>
      </div>
      <div className="spec-cell" data-cell="long line scrolls">
        <span className="spec-label" aria-hidden="true">
          long line scrolls
        </span>
        <CodeBlock language="ts">
          {
            'export const keys = await orbit.keys.list({ project: "staging", olderThan: "90d", includeRevoked: false, limit: 50 });'
          }
        </CodeBlock>
      </div>
      <div className="spec-cell" data-cell="no language">
        <span className="spec-label" aria-hidden="true">
          no language
        </span>
        <CodeBlock>{"line one\nline two"}</CodeBlock>
      </div>
    </div>
  );
}
