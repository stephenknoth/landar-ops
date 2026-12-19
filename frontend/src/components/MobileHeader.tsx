import { Box, Group, NativeSelect, Title } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { brand, mobile } from "../theme";

export function Contours() {
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      viewBox="0 0 400 260"
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      fill="none"
      stroke="#cad5af"
      strokeWidth=".85"
      opacity=".19"
    >
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={i}
          transform={`translate(${i * 7.5} ${-i * 5.5})`}
          d="M110 -64 C160 14 120 51 194 77 C240 93 231 146 286 149 C353 151 335 210 432 223"
        />
      ))}
    </svg>
  );
}

export function MobileHeader({
  title,
  period,
  onPeriod,
}: {
  title: string;
  period?: string | null;
  onPeriod?: (value: string) => void;
}) {
  return (
    <Group
      justify="space-between"
      gap={6}
      px={3}
      mt={4}
      mb={19}
      c={brand.surface}
    >
      <Title order={1} fz="clamp(24px,8.4vw,34px)" style={mobile.heading}>
        {title}
      </Title>
      {onPeriod && (
        <Box>
          <NativeSelect
            aria-label="Period"
            value={period ?? "all"}
            onChange={(event) => onPeriod(event.currentTarget.value)}
            data={[
              { label: "All time", value: "all" },
              { label: "This month", value: "month" },
              { label: "This year", value: "year" },
              ...(period === "custom"
                ? [{ label: "Custom", value: "custom" }]
                : []),
            ]}
            rightSection={<IconChevronDown size={15} color={brand.surface} />}
            styles={{
              input: {
                width: 123,
                height: 37,
                color: brand.surface,
                background: mobile.green,
                fontWeight: 600,
                fontSize: 13,
                border: "1px solid #ffffff50",
                borderRadius: 25,
              },
            }}
          />
        </Box>
      )}
    </Group>
  );
}
