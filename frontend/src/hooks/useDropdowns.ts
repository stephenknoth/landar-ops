import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { api, ApiError, invalidateQueries } from "./api";
import type {
  DropdownAssignmentInput,
  DropdownCatalog,
  DropdownList,
  DropdownListInput,
  DropdownOptionInput,
} from "./types";

export function useDropdowns() {
  return useQuery({
    queryKey: ["dropdowns"],
    queryFn: () => api<DropdownCatalog>("/dropdowns"),
  });
}

export function useDropdownsPage() {
  const catalog = useDropdowns();
  const [editor, setEditor] = useState<{ dropdown?: DropdownList } | null>(
    null,
  );
  const [search, setSearch] = useState("");
  const filtered = (catalog.data?.lists ?? []).filter((dropdown) =>
    [
      dropdown.name,
      ...dropdown.assignments.map((assignment) => assignment.label),
    ].some((value) => value.toLowerCase().includes(search.toLowerCase())),
  );
  return { catalog, editor, setEditor, search, setSearch, filtered };
}

export function useDropdownEditor(
  dropdown: DropdownList | undefined,
  onClose: () => void,
) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<DropdownListInput>(() => ({
    name: dropdown?.name ?? "",
    active: dropdown?.active ?? true,
    options:
      dropdown?.options.map(({ id, label, sort_order, active }) => ({
        id,
        label,
        sort_order,
        active,
      })) ?? [],
    assignments:
      dropdown?.assignments.map((assignment) => ({ ...assignment })) ?? [],
  }));
  const [initial] = useState(() => JSON.stringify(draft));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      api<DropdownList>(
        dropdown ? `/admin/dropdowns/${dropdown.id}` : "/admin/dropdowns",
        dropdown ? "PUT" : "POST",
        {
          ...draft,
          ...(dropdown ? { revision: dropdown.revision } : {}),
        },
      ),
    onSuccess: async () => {
      await invalidateQueries(client, ["dropdowns", "audit"]);
      notifications.show({ message: "Dropdown list saved.", color: "forest" });
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409)
        void client.invalidateQueries({ queryKey: ["dropdowns"] });
    },
  });
  const updateOption = (
    index: number,
    changes: Partial<DropdownOptionInput>,
  ) => {
    setDraft((previous) => ({
      ...previous,
      options: previous.options.map((option, position) =>
        position === index ? { ...option, ...changes } : option,
      ),
    }));
    save.reset();
  };
  const updateAssignment = (
    index: number,
    changes: Partial<DropdownAssignmentInput>,
  ) => {
    setDraft((previous) => ({
      ...previous,
      assignments: previous.assignments.map((assignment, position) =>
        position === index
          ? {
              ...assignment,
              ...changes,
              ...(!assignment.id &&
              (changes.kind || changes.target_field !== undefined)
                ? { field_key: "" }
                : {}),
              ...(!assignment.id &&
              changes.kind &&
              changes.kind !== assignment.kind
                ? { target_field: null }
                : {}),
            }
          : assignment,
      ),
    }));
    save.reset();
  };
  return {
    draft,
    save,
    updateOption,
    updateAssignment,
    confirmDiscard,
    setConfirmDiscard,
    close: () => {
      if (!save.isPending) {
        if (JSON.stringify(draft) !== initial) setConfirmDiscard(true);
        else onClose();
      }
    },
    setName: (name: string) => setDraft((previous) => ({ ...previous, name })),
    setActive: (active: boolean) =>
      setDraft((previous) => ({ ...previous, active })),
    addOption: () =>
      setDraft((previous) => ({
        ...previous,
        options: [
          ...previous.options,
          { label: "", active: true, sort_order: previous.options.length },
        ],
      })),
    removeOption: (index: number) =>
      setDraft((previous) => ({
        ...previous,
        options: previous.options.filter(
          (option, position) => position !== index || option.id != null,
        ),
      })),
    addAssignment: () =>
      setDraft((previous) => ({
        ...previous,
        assignments: [
          ...previous.assignments,
          {
            kind: "expense",
            label: previous.name,
            field_key: "",
            target_field: null,
            required: false,
            active: true,
            sort_order: previous.assignments.length,
          },
        ],
      })),
    removeAssignment: (index: number) =>
      setDraft((previous) => ({
        ...previous,
        assignments: previous.assignments.filter(
          (assignment, position) => position !== index || assignment.id != null,
        ),
      })),
  };
}
