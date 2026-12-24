// The dialing panel (?tune=1). The five springs are settled; what is open is which one does which job, so that is what
// each control picks. DialKit does not write through an import, so Save cannot reach packages/motion/src/roles.ts itself:
// it copies the change as a prompt instead. After roles.ts changes, run build-springs.mjs.
import { DialRoot, useDialKit } from "dialkit";
import "dialkit/styles.css";
import { useEffect } from "react";
import {
  ROLES,
  SPRINGS,
  type RoleName,
  type Roles,
  type SpringName,
} from "../../packages/motion/src/roles";

const options = Object.keys(SPRINGS);

export default function Tune({ onRoles }: { onRoles: (roles: Roles) => void }) {
  // Written out, not through a helper, so that the prompt can say where each value lives.
  const picked = useDialKit("Motion jobs", {
    enter: { type: "select", options, default: ROLES.enter.spring },
    exit: { type: "select", options, default: ROLES.exit.spring },
    shift: { type: "select", options, default: ROLES.shift.spring },
    release: { type: "select", options, default: ROLES.release.spring },
    count: { type: "select", options, default: ROLES.count.spring },
    shareOpen: { type: "select", options, default: ROLES.shareOpen.spring },
    shareClose: { type: "select", options, default: ROLES.shareClose.spring },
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
