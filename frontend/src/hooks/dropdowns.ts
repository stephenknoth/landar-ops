import type { BusinessRecord, DropdownCatalog, Kind } from "./types";

export const dropdownAreas: { value: Kind; label: string }[] = [
  { value: "time", label: "Time" },
  { value: "expense", label: "Expenses" },
  { value: "revenue", label: "Revenue" },
  { value: "asset", label: "Assets" },
];

export function assignedDropdowns(
  catalog: DropdownCatalog | undefined,
  kind: Kind,
) {
  return (catalog?.lists ?? [])
    .flatMap((dropdown) =>
      dropdown.assignments
        .filter((assignment) => assignment.kind === kind)
        .map((assignment) => ({ dropdown, assignment })),
    )
    .sort(
      (first, second) =>
        first.assignment.sort_order - second.assignment.sort_order ||
        first.assignment.id - second.assignment.id,
    );
}

export function indexDropdowns(
  catalog: DropdownCatalog | undefined,
  kind: Kind,
) {
  const assignments = assignedDropdowns(catalog, kind);
  const bindings = assignments
    .filter((item) => item.assignment.target_field)
    .sort(
      (first, second) =>
        Number(second.dropdown.active && second.assignment.active) -
          Number(first.dropdown.active && first.assignment.active) ||
        second.assignment.id - first.assignment.id,
    );
  return assignments
    .filter(
      (item) =>
        !item.assignment.target_field ||
        bindings.find(
          (binding) =>
            binding.assignment.target_field === item.assignment.target_field,
        )?.assignment.id === item.assignment.id,
    )
    .map(({ dropdown, assignment }) => ({
      dropdown,
      assignment,
      byValue: new Map(
        dropdown.options.map((option) => [option.value, option]),
      ),
      byId: new Map(dropdown.options.map((option) => [option.id, option])),
    }));
}

export function dropdownDisplayValues(
  record: BusinessRecord,
  catalog?: DropdownCatalog,
  indexed = indexDropdowns(catalog, record.data.kind),
) {
  return indexed.flatMap(({ dropdown, assignment, byValue, byId }) => {
    let option;
    let value: string;
    if (assignment.target_field) {
      value =
        record.data.kind === "revenue"
          ? record.data.revenue_stream
          : record.data.category;
      option = byValue.get(value);
    } else {
      const selected = record.dropdown_values?.[String(assignment.id)];
      if (selected === undefined) return [];
      value = String(selected);
      option = byId.get(selected);
    }
    return [
      {
        assignment,
        value,
        label: option?.label ?? value,
        active: dropdown.active && assignment.active && !!option?.active,
      },
    ];
  });
}
