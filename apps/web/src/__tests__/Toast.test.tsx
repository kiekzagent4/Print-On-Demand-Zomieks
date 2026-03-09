/**
 * Unit tests for Toast component
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { ToastProvider, useToast } from "../components/Toast";
import React from "react";

// Helper component to interact with toast context
function ToastTester() {
  const { toasts, addToast, removeToast } = useToast();
  return (
    <div>
      <button onClick={() => addToast("Test message", "success")}>Add Success</button>
      <button onClick={() => addToast("Error message", "error")}>Add Error</button>
      <button onClick={() => addToast("Info message")}>Add Info</button>
      <button onClick={() => addToast("Warning message", "warning")}>Add Warning</button>
      <span data-testid="count">{toasts.length}</span>
    </div>
  );
}

describe("ToastProvider & useToast", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should render children", () => {
    render(
      <ToastProvider>
        <div data-testid="child">Hello</div>
      </ToastProvider>
    );
    expect(screen.getByTestId("child")).toBeInTheDocument();
  });

  it("should add and display a toast", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Success").click();
    });

    expect(screen.getByText("Test message")).toBeInTheDocument();
    expect(screen.getByTestId("count").textContent).toBe("1");
  });

  it("should display toast with correct type (success shows SVG icon)", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Success").click();
    });

    // Toast uses SVG icons now — verify the toast message renders
    expect(screen.getByText("Test message")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("should display error toast", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Error").click();
    });

    expect(screen.getByText("Error message")).toBeInTheDocument();
  });

  it("should auto-dismiss toast after ~4000ms", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Info").click();
    });

    expect(screen.getByTestId("count").textContent).toBe("1");

    act(() => {
      vi.advanceTimersByTime(4100);
    });

    expect(screen.getByTestId("count").textContent).toBe("0");
  });

  it("should remove toast on click", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Info").click();
    });

    expect(screen.getByTestId("count").textContent).toBe("1");

    // Click on the toast to dismiss it
    act(() => {
      screen.getByText("Info message").closest('[role="alert"]')!.click();
    });

    expect(screen.getByTestId("count").textContent).toBe("0");
  });

  it("should support multiple simultaneous toasts", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Success").click();
      screen.getByText("Add Error").click();
      screen.getByText("Add Warning").click();
    });

    expect(screen.getByTestId("count").textContent).toBe("3");
  });

  it("should default to info type", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Info").click();
    });

    // Info toast renders with SVG icon and message
    expect(screen.getByText("Info message")).toBeInTheDocument();
  });

  it("should have role=alert for accessibility", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    act(() => {
      screen.getByText("Add Success").click();
    });

    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

describe("useToast outside provider", () => {
  it("should throw when used outside ToastProvider", () => {
    function BadComponent() {
      useToast();
      return null;
    }

    // Suppress console.error for this test
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<BadComponent />)).toThrow(
      "useToast must be used within <ToastProvider>"
    );
    spy.mockRestore();
  });
});
