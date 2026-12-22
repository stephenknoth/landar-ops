import { DeviceDrafts } from "./components/DeviceDrafts";
import { OfflinePage } from "./pages/OfflinePage";
import { useNetwork } from "@mantine/hooks";
import { useState, useEffect } from "react";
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
import { EventsPage } from "./pages/EventsPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { RevenuePage } from "./pages/RevenuePage";
import { AdminPage } from "./pages/AdminPage";
import type { BusinessRecord, EditorState, Kind, User } from "./hooks/types";

export function App() {
  const auth = useAuth();

  const { online } = useNetwork();
  const [offlineStart, setOfflineStart] = useState(() => !navigator.onLine);
  const id = auth.me.data?.id;
  useEffect(() => {
    if (id && !offlineStart) {
      try {
        localStorage.setItem("landar:last-user", String(id));
      } catch {
        /* Private storage may be unavailable. */
      }
    }
  }, [id, offlineStart]);
  if (offlineStart || (!online && !id)) {
    let previous = 0;
    try {
      previous = Number(localStorage.getItem("landar:last-user"));
    } catch {
      /* No local drafts. */
    }
    return (
      <OfflinePage
        userId={previous}
        finish={() => {
          if (navigator.onLine) setOfflineStart(false);
        }}
      />
    );
  }
  if (
    auth.status.isPending ||
    (!auth.status.data?.setup_required &&
      auth.me.isPending &&
      !auth.status.error)
  ) {
    return (
      <Center mih="100vh" bg="#f3f1eb">
        <Stack align="center">
          <Loader color="forest" size="sm" />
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
          <Button variant="subtle" onClick={() => setOfflineStart(true)}>
            Work offline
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
  return (
    <Workspace key={auth.me.data.id} user={auth.me.data} logout={auth.logout} />
  );
}

function Workspace({
  user,
  logout,
}: {
  user: User;
  logout: ReturnType<typeof useAuth>["logout"];
}) {
  const [editor, setEditor] = useState<EditorState | null>(null);
  const onAdd = (kind: Kind) => setEditor({ kind });
  const onSelect = (record: BusinessRecord) =>
    setEditor({ kind: record.data.kind, record });
  return (
    <>
      <WorkspaceLayout
        user={user}
        onAdd={onAdd}
        onSelect={onSelect}
        loggingOut={logout.isPending}
        onLogout={() =>
          logout.mutate(undefined, {
            onError: (error) =>
              notifications.show({ color: "red", message: error.message }),
          })
        }
      >
        <DeviceDrafts
          userId={user.id}
          onOpen={(local) => setEditor({ kind: local.data.kind, local })}
        />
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
            element={<RevenuePage onAdd={onAdd} onSelect={onSelect} />}
          />
          <Route path="/events" element={<EventsPage onSelect={onSelect} />} />
          <Route path="/transactions" element={<TransactionsPage />} />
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
      </WorkspaceLayout>
      {editor && (
        <RecordEditor
          key={`${editor.kind}-${editor.record?.id ?? "new"}`}
          state={editor}
          user={user}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
