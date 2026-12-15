import { useState } from "react";
import { Alert, Button, Center, Loader, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./hooks/useAuth";
import { ApiError } from "./hooks/api";
import { WorkspaceLayout } from "./components/WorkspaceLayout";
import { RecordEditor } from "./components/RecordEditor";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { RecordsPage } from "./pages/RecordsPage";
import { AdminPage } from "./pages/AdminPage";
import type { BusinessRecord, EditorState, Kind } from "./hooks/types";

export function App() {
  const auth = useAuth();
  const [editor, setEditor] = useState<EditorState | null>(null);
  if (
    auth.status.isPending ||
    (!auth.status.data?.setup_required &&
      auth.me.isPending &&
      !auth.status.error)
  ) {
    return (
      <Center mih="100vh" bg="#f7f7fa">
        <Stack align="center">
          <Loader color="violet" size="sm" />
          <Text size="sm" c="dimmed">
            Opening your workspace…
          </Text>
        </Stack>
      </Center>
    );
  }
  if (
    auth.status.error ||
    (auth.me.error &&
      !(auth.me.error instanceof ApiError && auth.me.error.status === 401))
  ) {
    return (
      <Center mih="100vh">
        <Alert color="red" title="We couldn’t reach your workspace">
          {auth.status.error?.message ?? auth.me.error?.message}
          <Button
            variant="subtle"
            onClick={() => {
              void auth.status.refetch();
              void auth.me.refetch();
            }}
          >
            Try again
          </Button>
        </Alert>
      </Center>
    );
  }
  if (auth.status.data?.setup_required || !auth.me.data || auth.me.error) {
    return (
      <LoginPage
        setup={auth.status.data?.setup_required ?? false}
        pending={auth.authenticate.isPending}
        error={auth.authenticate.error}
        onSubmit={auth.authenticate.mutateAsync}
      />
    );
  }
  const user = auth.me.data;
  const onAdd = (kind: Kind) => setEditor({ kind });
  const onSelect = (record: BusinessRecord) =>
    setEditor({ kind: record.data.kind, record });
  return (
    <WorkspaceLayout
      user={user}
      onAdd={onAdd}
      onSelect={onSelect}
      loggingOut={auth.logout.isPending}
      onLogout={() =>
        auth.logout.mutate(undefined, {
          onError: (error) =>
            notifications.show({ color: "red", message: error.message }),
        })
      }
    >
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage user={user} onAdd={onAdd} onSelect={onSelect} />
          }
        />
        <Route
          path="/time"
          element={
            <RecordsPage
              key="time"
              kind="time"
              onAdd={onAdd}
              onSelect={onSelect}
            />
          }
        />
        <Route
          path="/expenses"
          element={
            <RecordsPage
              key="expense"
              kind="expense"
              onAdd={onAdd}
              onSelect={onSelect}
            />
          }
        />
        <Route
          path="/revenue"
          element={
            <RecordsPage
              key="revenue"
              kind="revenue"
              onAdd={onAdd}
              onSelect={onSelect}
            />
          }
        />
        <Route
          path="/assets"
          element={
            <RecordsPage
              key="asset"
              kind="asset"
              onAdd={onAdd}
              onSelect={onSelect}
            />
          }
        />
        <Route
          path="/admin"
          element={
            user.role === "admin" ? (
              <AdminPage user={user} />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {editor && (
        <RecordEditor
          key={`${editor.kind}-${editor.record?.id ?? "new"}`}
          state={editor}
          user={user}
          onClose={() => setEditor(null)}
        />
      )}
    </WorkspaceLayout>
  );
}
