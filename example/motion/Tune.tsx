// The dialing panel (?tune=1). The five springs are settled; what is open is which one does which job, so that is what
// each control picks. Save writes the choice into packages/motion/src/roles.ts. Run build-springs.mjs after.
import { DialRoot, useDialKit } from "dialkit";
import "dialkit/styles.css";
import { useEffect } from "react";
import {
  ROLES,
  SPRINGS,
  type RoleName,
  type Roles,
  type SpringName,
} from "../../packages/motion/src";

const options = Object.keys(SPRINGS);
const pick = (spring: SpringName) =>
  ({ type: "select", options, default: spring }) as const;

export default function Tune({ onRoles }: { onRoles: (roles: Roles) => void }) {
  const picked = useDialKit("Motion jobs", {
    enter: pick(ROLES.enter.spring),
    exit: pick(ROLES.exit.spring),
    shift: pick(ROLES.shift.spring),
    release: pick(ROLES.release.spring),
    count: pick(ROLES.count.spring),
    shareOpen: pick(ROLES.shareOpen.spring),
    shareClose: pick(ROLES.shareClose.spring),
  });
  const key = JSON.stringify(picked);
  useEffect(() => {
    const springs = JSON.parse(key) as Record<RoleName, SpringName>;
    onRoles(
      Object.fromEntries(
        (Object.keys(ROLES) as RoleName[]).map((name) => [
          name,
          { ...ROLES[name], spring: springs[name] },
        ]),
      ) as Roles,
    );
  }, [key, onRoles]);
  return <DialRoot />;
}
