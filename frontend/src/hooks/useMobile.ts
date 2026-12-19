import { useMediaQuery } from "@mantine/hooks";

export function useMobile() {
  return !!useMediaQuery("(max-width: 47.99em)", false, {
    getInitialValueInEffect: false,
  });
}
