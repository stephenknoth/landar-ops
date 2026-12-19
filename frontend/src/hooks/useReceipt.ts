import { useState } from "react";

export function useReceipt(initial?: string) {
  const [image, setImage] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const choose = async (file: File | null) => {
    setError("");
    if (!file) return;
    setProcessing(true);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error();
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      for (const quality of [0.86, 0.72, 0.56, 0.4]) {
        const jpeg = canvas.toDataURL("image/jpeg", quality).split(",")[1];
        if (jpeg && jpeg.length <= 1_000_000) {
          setImage(jpeg);
          return;
        }
      }
      setError("This image is too large. Choose a smaller photo.");
    } catch {
      setError("Could not read this image. Try a JPEG or PNG photo.");
    } finally {
      setProcessing(false);
    }
  };
  return {
    image,
    preview,
    setPreview,
    processing,
    error,
    choose,
    remove: () => {
      setImage("");
      setError("");
    },
  };
}
