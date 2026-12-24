// The Motion page. In slow motion (?stage=1&clock=1&speed=0.25) it runs on the repo's virtual clock, which has to be
// installed before Motion and React load, so everything else is a dynamic import.
import { installClock } from "../play/virtual-clock";

installClock();
void import("./mount");
