import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useReceipt } from "./useReceipt";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("discards cancelled and superseded receipt operations and closes their bitmaps", async () => {
  const pending: ((bitmap: ImageBitmap) => void)[] = [];
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(() => new Promise<ImageBitmap>((resolve) => pending.push(resolve))),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
    "data:image/jpeg;base64,current",
  );
  const { result, unmount } = renderHook(() => useReceipt());
  const file = new File(["image"], "receipt.png");
  act(() => {
    void result.current.choose(file);
  });
  act(() => result.current.remove());
  expect(result.current.processing).toBe(false);
  act(() => {
    void result.current.choose(file);
  });
  act(() => {
    void result.current.choose(file);
  });
  const bitmaps = Array.from({ length: 3 }, () => ({
    width: 2000,
    height: 1000,
    close: vi.fn(),
  }));
  await act(async () => {
    pending[0](bitmaps[0]);
    pending[1](bitmaps[1]);
  });
  expect(result.current.image).toBe("");
  expect(result.current.processing).toBe(true);
  await act(async () => pending[2](bitmaps[2]));
  expect(result.current.image).toBe("current");
  expect(result.current.processing).toBe(false);
  for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledOnce();
  unmount();
});
