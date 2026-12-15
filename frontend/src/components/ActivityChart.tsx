import { Box, Group, Text } from "@mantine/core";
import { money } from "../hooks/format";

export function ActivityChart({
  months,
  mode,
}: {
  months: { label: string; time: number; revenue: number; expense: number }[];
  mode: string;
}) {
  const max = Math.max(
    mode === "time" ? 5 : 100,
    ...months.flatMap((month) =>
      mode === "time" ? [month.time] : [month.revenue, month.expense],
    ),
  );
  return (
    <Box>
      <Group gap="lg" mb={12}>
        <Group gap={6}>
          <Box w={7} h={7} bg="forest.5" style={{ borderRadius: 3 }} />
          <Text size="xs" c="dimmed">
            {mode === "time" ? "Hours contributed" : "Revenue received"}
          </Text>
        </Group>
        {mode !== "time" && (
          <Group gap={6}>
            <Box w={7} h={7} bg="#c7a17e" style={{ borderRadius: 3 }} />
            <Text size="xs" c="dimmed">
              Expenses
            </Text>
          </Group>
        )}
      </Group>
      <Box
        component="svg"
        viewBox="0 0 670 235"
        w="100%"
        role="img"
        aria-label={
          mode === "time"
            ? "Monthly hours contributed"
            : "Monthly revenue received and expenses"
        }
      >
        {[0, 1, 2, 3, 4].map((tick) => (
          <g key={tick}>
            <line
              x1={48}
              x2={658}
              y1={195 - tick * 43}
              y2={195 - tick * 43}
              stroke="#e2e1d7"
              strokeDasharray="3 4"
            />
            <text
              x={38}
              y={199 - tick * 43}
              textAnchor="end"
              fill="#666e5f"
              fontSize={10}
            >
              {mode === "time"
                ? ((max * tick) / 4).toFixed(1)
                : `$${Math.round((max * tick) / 4)}`}
            </text>
          </g>
        ))}
        {months.map((month, index) => {
          const x = 62 + index * 50;
          const height =
            ((mode === "time" ? month.time : month.revenue) / max) * 172;
          const expenseHeight = (month.expense / max) * 172;
          return (
            <g key={month.label}>
              <rect
                x={x}
                y={195 - height}
                width={mode === "time" ? 20 : 12}
                height={height}
                rx={4}
                fill="#596e41"
              >
                <title>
                  {month.label}:{" "}
                  {mode === "time"
                    ? `${month.time} hours`
                    : money(month.revenue)}
                </title>
              </rect>
              {mode !== "time" && (
                <rect
                  x={x + 15}
                  y={195 - expenseHeight}
                  width={12}
                  height={expenseHeight}
                  rx={4}
                  fill="#c7a17e"
                >
                  <title>
                    {month.label}: {money(month.expense)} expenses
                  </title>
                </rect>
              )}
              <text
                x={x + 10}
                y={222}
                textAnchor="middle"
                fill="#666e5f"
                fontSize={10}
              >
                {month.label}
              </text>
            </g>
          );
        })}
      </Box>
    </Box>
  );
}
