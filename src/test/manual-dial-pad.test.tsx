import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ManualDialPad } from "@/components/crm/manual-dial-pad";
import type { DialContactStore } from "@/lib/dial-contact-store";
import { campaignContacts, matchingDialContact } from "@/lib/manual-dial";
import type { Lead } from "@/lib/crm";

class ResizeObserverStub {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

const contact: Lead = {
  id: "lead-1",
  campaign_id: "campaign-1",
  assigned_to: "agent-1",
  first_name: "Alex",
  last_name: "Smith",
  company: "Acme",
  job_title: "Director",
  linkedin_url: "linkedin.com/in/alex",
  phone: "202",
  email: "",
  notes: "",
  status: "new",
  is_dnc: false,
  callback_at: null,
  callback_state: "none",
  callback_reason: "",
  callback_claimed_at: null,
  last_called_at: null,
  created_at: "2026-12-24T00:00:00Z",
  updated_at: "2026-12-24T00:00:00Z",
};

class MemoryDialContactStore implements DialContactStore {
  resolveCalls = 0;
  resolve(campaignId: string, userId: string, number: string): Promise<Lead> {
    this.resolveCalls += 1;
    const found = matchingDialContact(campaignContacts([contact], campaignId, userId), number);
    return found === null ? Promise.reject(new Error("Contact not found")) : Promise.resolve(found);
  }
}

type PadHarness = {
  onContact: Mock<(lead: Lead) => Promise<boolean>>;
  contactStore: MemoryDialContactStore;
};

function mountPad(started = true, blockedReason: string | null = null): PadHarness {
  const onContact = vi.fn<(lead: Lead) => Promise<boolean>>().mockResolvedValue(started);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const contactStore = new MemoryDialContactStore();
  render(
    <QueryClientProvider client={client}>
      <ManualDialPad
        campaignId="campaign-1"
        userId="agent-1"
        leads={[contact]}
        locked={false}
        blockedReason={blockedReason}
        onContact={onContact}
        contactStore={contactStore}
      />
    </QueryClientProvider>,
  );
  return { onContact, contactStore };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("manual keypad calling", () => {
  it("uses keypad digits, international prefix, delete and clear without placing a call", () => {
    const { onContact } = mountPad();
    for (const digit of ["2", "0", "2"]) {
      fireEvent.click(screen.getByRole("button", { name: `Dial ${digit}` }));
    }
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("202");
    fireEvent.click(screen.getByRole("button", { name: "Add international prefix" }));
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("+202");
    fireEvent.click(screen.getByRole("button", { name: "Delete last digit" }));
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("+20");
    fireEvent.click(screen.getByRole("button", { name: "Clear dialed number" }));
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("");
    expect(onContact).not.toHaveBeenCalled();
  });

  it("starts the keypad destination and clears it only after successful calling", async () => {
    const { onContact } = mountPad();
    for (const digit of ["2", "0", "2"]) {
      fireEvent.click(screen.getByRole("button", { name: `Dial ${digit}` }));
    }
    fireEvent.click(screen.getByRole("button", { name: "Call number" }));
    await waitFor(() => {
      expect(onContact).toHaveBeenCalledExactlyOnceWith(contact);
    });
    await waitFor(() => {
      expect(screen.getByLabelText("Number or contact name")).toHaveValue("");
    });
  });

  it("uses the same call handler when the form is submitted from the keyboard", async () => {
    const { onContact } = mountPad();
    fireEvent.change(screen.getByLabelText("Number or contact name"), { target: { value: "202" } });
    fireEvent.submit(screen.getByRole("form", { name: "Dial a phone number" }));
    await waitFor(() => {
      expect(onContact).toHaveBeenCalledExactlyOnceWith(contact);
    });
  });

  it("keeps the destination and explains failure when the call does not start", async () => {
    mountPad(false);
    fireEvent.change(screen.getByLabelText("Number or contact name"), { target: { value: "202" } });
    fireEvent.submit(screen.getByRole("form", { name: "Dial a phone number" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Call did not start");
    });
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("202");
  });

  it("explains calling restrictions while still allowing the number to be prepared", () => {
    const { onContact, contactStore } = mountPad(true, "Clock in to start calling.");
    fireEvent.click(screen.getByRole("button", { name: "Dial 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Dial 0" }));
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("20");
    expect(screen.getByRole("button", { name: "Call number" })).toBeDisabled();
    expect(screen.getByText("Clock in to start calling.")).toBeVisible();
    fireEvent.submit(screen.getByRole("form", { name: "Dial a phone number" }));
    expect(onContact).not.toHaveBeenCalled();
    expect(contactStore.resolveCalls).toBe(0);
  });

  it("captures physical keypad input when a keypad button has focus", () => {
    mountPad();
    const key = screen.getByRole("button", { name: "Dial 2" });
    fireEvent.keyDown(key, { key: "2" });
    fireEvent.keyDown(key, { key: "0" });
    fireEvent.keyDown(key, { key: "2" });
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("202");
    fireEvent.keyDown(key, { key: "Backspace" });
    expect(screen.getByLabelText("Number or contact name")).toHaveValue("20");
  });
});
