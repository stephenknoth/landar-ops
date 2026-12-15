import { useState } from "react";
import type { User } from "./types";

export function useAdminPage() {
  const [editor, setEditor] = useState<{ user?: User } | null>(null);
  const [search, setSearch] = useState("");
  return { editor, setEditor, search, setSearch };
}
