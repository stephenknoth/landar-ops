import { Component, type ErrorInfo, type ReactNode } from "react";
import { Alert, Button, Modal, Stack } from "@mantine/core";

interface Props {
  children: ReactNode;
  onClose?: () => void;
  reload?: boolean;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Rendering failed", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { onClose, reload } = this.props;
    const fallback = (
      <Alert color="red" title="Something went wrong">
        <Stack align="flex-start">
          This content could not be displayed.
          <Button
            onClick={
              onClose ??
              (() => {
                if (reload) window.location.reload();
                else this.setState({ failed: false });
              })
            }
          >
            {onClose ? "Close" : reload ? "Reload application" : "Try again"}
          </Button>
        </Stack>
      </Alert>
    );
    return onClose ? (
      <Modal opened onClose={onClose} title="Unable to open dialog">
        {fallback}
      </Modal>
    ) : (
      fallback
    );
  }
}
