import { useMemo } from "react";
import {
  dropdownAreas,
  dropdownDisplayValues,
  indexDropdowns,
} from "./dropdowns";
import type { BusinessRecord, DropdownCatalog, PaymentMethod } from "./types";

export function useSearchableRecords(
  records: BusinessRecord[] | undefined,
  dropdowns: DropdownCatalog | undefined,
  paymentMethods: PaymentMethod[] | undefined,
) {
  return useMemo(() => {
    const assignments = new Map(
      dropdownAreas.map(({ value }) => [
        value,
        indexDropdowns(dropdowns, value),
      ]),
    );
    const methods = new Map(
      paymentMethods?.map((method) => [method.id, method.name]),
    );
    return (records ?? []).map((record) => {
      const { data } = record;
      const fields = dropdownDisplayValues(
        record,
        dropdowns,
        assignments.get(data.kind),
      );
      return {
        record,
        fields,
        values: [
          ...Object.values(data),
          ...fields.map((field) => field.label),
          data.kind === "expense" && data.payment_method_id != null
            ? (methods.get(data.payment_method_id) ?? "")
            : "",
        ].map((value) => String(value).toLowerCase()),
      };
    });
  }, [records, dropdowns, paymentMethods]);
}
