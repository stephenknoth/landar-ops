import { ErrorBoundary } from "./components/ErrorBoundary";
import { DeviceDrafts } from "./components/DeviceDrafts";
import { OfflinePage } from "./pages/OfflinePage";
import { useNetwork } from "@mantine/hooks";
import { useState, useEffect } from "react";
import { Alert, Button, Center, Loader, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./hooks/useAuth";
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
  const id = auth.user?.id;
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
    !auth.user &&
    !auth.expired &&
    (auth.status.isPending ||
      (!auth.status.data?.setup_required &&
        auth.me.isPending &&
        !auth.status.error))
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
  if (!auth.user && auth.connectionError) {
    return (
      <Center mih="100vh">
        <Alert color="red" title="We couldn’t reach your workspace">
          {auth.connectionError.message}
          <Button variant="subtle" onClick={auth.retry}>
            Try again
          </Button>
          <Button variant="subtle" onClick={() => setOfflineStart(true)}>
            Work offline
          </Button>
        </Alert>
      </Center>
    );
  }
  if (!auth.user) {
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
    <Workspace
      key={auth.user.id}
      user={auth.user}
      logout={auth.logout}
      connectionError={auth.connectionError}
      retry={auth.retry}
    />
  );
}

function Workspace({
  user,
  logout,
  connectionError,
  retry,
}: {
  user: User;
  connectionError: Error | null;
  retry: () => void;
  logout: ReturnType<typeof useAuth>["logout"];
}) {
  const { pathname } = useLocation();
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
        {connectionError && (
          <Alert color="yellow" title="Workspace connection interrupted">
            {connectionError.message}
            <Button variant="subtle" onClick={retry}>
              Try again
            </Button>
          </Alert>
        )}
        <DeviceDrafts
          userId={user.id}
          onOpen={(local) => setEditor({ kind: local.data.kind, local })}
        />
        <ErrorBoundary key={pathname}>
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
            <Route
              path="/events"
              element={<EventsPage onSelect={onSelect} />}
            />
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
        </ErrorBoundary>
      </WorkspaceLayout>
      {editor && (
        <ErrorBoundary onClose={() => setEditor(null)}>
          <RecordEditor
            key={`${editor.kind}-${editor.record?.id ?? "new"}`}
            state={editor}
            user={user}
            onClose={() => setEditor(null)}
          />
        </ErrorBoundary>
      )}
    </>
  );
}
