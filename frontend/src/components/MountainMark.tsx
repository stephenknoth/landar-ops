import { Box } from "@mantine/core";
import mountainMark from "../theme/assets/mountain-mark.svg?no-inline";

export function MountainMark({
  width = 52,
  color = "currentColor",
}: {
  width?: number;
  color?: string;
}) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      w={width}
      h={(width * 70) / 202}
      style={{
        display: "block",
        flexShrink: 0,
        backgroundColor: color,
        maskImage: `url("${mountainMark}")`,
        WebkitMaskImage: `url("${mountainMark}")`,
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
      }}
    />
  );
}
