import { Image } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Image";
export const note = "strawman";

function Cell({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="spec-cell" data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}

const SRC = "/media/orrery-iris-portrait.jpg";
const ALT = "Vertical bars of red, green, yellow, blue, magenta and cyan";

export default function ImageSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest, 16:9">
        <Image src={SRC} alt={ALT} loading="eager" />
      </Cell>
      <Cell name="1:1">
        <Image src={SRC} alt={ALT} ratio="1:1" loading="eager" />
      </Cell>
      <Cell name="3:4">
        <Image src={SRC} alt={ALT} ratio="3:4" loading="eager" />
      </Cell>
      <Cell name="decorative">
        <Image src={SRC} alt="" ratio="3:2" loading="eager" />
      </Cell>
    </div>
  );
}
