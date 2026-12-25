import React from "react";
import ReactDOM from "react-dom/client";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { App } from "./App";
import { theme } from "./theme";
import "./theme/fonts";

const analyticsSiteId = import.meta.env.VITE_ANALYTICS_SITE_ID;
if (analyticsSiteId) {
  const script = document.createElement("script");
  script.defer = true;
  script.src = "https://a.stephenknoth.com/static/tracker.js";
  script.dataset.site = analyticsSiteId;
  script.crossOrigin = "anonymous";
  script.referrerPolicy = "no-referrer";
  document.head.appendChild(script);
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
    console.warn("Offline startup unavailable", error);
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, retry: 1, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <MantineProvider theme={theme}>
        <Notifications position="top-right" limit={1} autoClose={2600} />
        <BrowserRouter>
          <ErrorBoundary reload>
            <App />
          </ErrorBoundary>
        </BrowserRouter>
      </MantineProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
