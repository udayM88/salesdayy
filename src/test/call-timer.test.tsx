import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { CallTimer } from "@/components/crm/call-timer";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("call timer", () => {
  it("updates the call duration without re-rendering its parent and stops on unmount", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T08:00:00Z"));
    let renders = 0;
    function Parent(): React.JSX.Element {
      renders += 1;
      return <CallTimer startedAt={Date.parse("2026-12-25T07:59:30Z")} />;
    }
    const { unmount } = render(<Parent />);
    expect(screen.getByText("00:30")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText("00:32")).toBeInTheDocument();
    expect(renders).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows zero until a call timestamp exists", () => {
    render(<CallTimer startedAt={null} />);
    expect(screen.getByText("00:00")).toBeInTheDocument();
  });
});
