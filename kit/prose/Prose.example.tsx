// Golden example: an assistant's answer to "why did signups dip on Monday?". A heading, two paragraphs given as
// plain strings, a list of the causes and a closing Text, all at the brand's reading measure. Prose spaces the
// blocks; nothing is spaced by hand.
import { Heading, Prose, Text } from "../index";

export default function SignupAnswer() {
  return (
    <Prose>
      <Heading level={2}>Why signups dipped on Monday</Heading>
      Signups fell to 212 on Monday, about a third below the usual weekday.
      Two of the three regions paused their campaigns over the weekend and
      restarted them on Tuesday morning.
      <ul>
        <li>North paused its search ads from Saturday to Monday.</li>
        <li>West moved its newsletter from Monday to Wednesday.</li>
        <li>South ran as normal and grew by 4%.</li>
      </ul>
      <Text tone="muted">
        Tuesday is back to 318, so no change to the plan is needed.
      </Text>
    </Prose>
  );
}
