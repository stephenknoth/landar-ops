import { Alert, Button, Skeleton } from "@mantine/core";
import type { ReactNode } from "react";

interface SectionQuery {
  isPending: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
}

export function QuerySection({
  queries,
  children,
}: {
  queries: SectionQuery[];
  children: ReactNode;
}) {
  const failed = queries.filter((query) => query.error);
  if (failed.length)
    return (
      <Alert color="red" title="Could not load data">
        {failed[0].error?.message}
        <Button
          variant="subtle"
          onClick={() =>
            void Promise.all(failed.map((query) => query.refetch()))
          }
        >
          Retry
        </Button>
      </Alert>
    );
  if (queries.some((query) => query.isPending)) return <Skeleton height={60} />;
  return children;
}
