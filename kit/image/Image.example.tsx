// Golden example: the reference card on a display calibration page. The frame is 3:4 and fills the column's
// width, so the layout holds its space before the file arrives; the alt says what the picture shows.
import { Image, Stack, Text } from "../index";

export default function CalibrationCard() {
  return (
    <Stack gap={12} style={{ maxWidth: "var(--layout-label)" }}>
      <Image
        src="/media/orrery-iris-portrait.jpg"
        alt="Vertical bars of red, green, yellow, blue, magenta and cyan"
        ratio="3:4"
      />
      <Text size="s" tone="muted">
        Each bar should look evenly lit.
      </Text>
    </Stack>
  );
}
