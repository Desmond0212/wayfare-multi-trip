import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Member } from "@/lib/model";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    to,
    params: _p,
    ...rest
  }: {
    children: ReactNode;
    to: string;
    params?: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  listInviteLinks: vi.fn(),
  createInviteLink: vi.fn(),
  revokeInviteLink: vi.fn(),
  setMemberRole: vi.fn(),
  removeMember: vi.fn(),
  transferTrip: vi.fn(),
  leaveTrip: vi.fn(),
  previewInvite: vi.fn(),
  acceptInvite: vi.fn(),
}));
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  ...api,
}));

const refresh = vi.fn(async () => {});
vi.mock("@/lib/trip-store", () => ({
  getTripStore: () => ({ refresh }),
  clearGuestCopy: vi.fn(),
}));

const { SharePanel } = await import("@/components/share/SharePanel");
const { JoinInvite } = await import("@/components/share/JoinInvite");
const { HttpError } = await import("@/lib/api-client");

const members: Member[] = [
  {
    userId: "u-owner",
    name: "Olive Owner",
    avatarUrl: null,
    role: "owner",
    joinedAt: 1,
    lastActiveAt: 1,
  },
  {
    userId: "u-ed",
    name: "Eddie Editor",
    avatarUrl: null,
    role: "editor",
    joinedAt: 2,
    lastActiveAt: 2,
  },
  {
    userId: "u-view",
    name: "Vera Viewer",
    avatarUrl: null,
    role: "viewer",
    joinedAt: 3,
    lastActiveAt: 3,
  },
] as Member[];

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.listInviteLinks.mockResolvedValue({ links: [{ role: "viewer", createdAt: 1 }] });
});

describe("Share", () => {
  it("lets the owner change roles and manage invite links", async () => {
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    expect(screen.getByLabelText("Access for Eddie Editor")).toHaveValue("editor");
    expect(screen.getByLabelText("Access for Vera Viewer")).toHaveValue("viewer");
    expect(screen.queryByLabelText("Access for Olive Owner")).toBeNull();
    expect(screen.queryByRole("button", { name: /leave trip/i })).toBeNull();

    // The viewer link is on, but its token isn't on this device.
    expect(await screen.findByText(/Active — make a new link/)).toBeInTheDocument();
    // What a view-only link gives away is said where it's made.
    expect(screen.getByText(/without signing in\. They don't see the group/)).toBeInTheDocument();

    api.setMemberRole.mockResolvedValue({});
    fireEvent.change(screen.getByLabelText("Access for Vera Viewer"), {
      target: { value: "editor" },
    });
    await waitFor(() => expect(api.setMemberRole).toHaveBeenCalledWith("t1", "u-view", "editor"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());

    api.createInviteLink.mockResolvedValue({ token: "a".repeat(43), role: "editor" });
    api.listInviteLinks.mockResolvedValue({
      links: [
        { role: "viewer", createdAt: 1 },
        { role: "editor", createdAt: 2 },
      ],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Create link" }));
    await waitFor(() => expect(api.createInviteLink).toHaveBeenCalledWith("t1", "editor"));
    expect(
      await screen.findByDisplayValue(`${location.origin}/join/${"a".repeat(43)}`),
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("wayfare:links:t1")!)).toEqual({
      editor: "a".repeat(43),
    });
  });

  it("shows a viewer the people and a leave button, but no controls", async () => {
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="viewer" myUserId="u-view" />,
    );
    expect(screen.getByText("Eddie Editor")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Access for/)).toBeNull();
    expect(screen.queryByText("Invite links")).toBeNull();
    expect(api.listInviteLinks).not.toHaveBeenCalled();

    api.leaveTrip.mockResolvedValue({});
    fireEvent.click(screen.getByRole("button", { name: /leave trip/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Leave trip" }));
    await waitFor(() => expect(api.leaveTrip).toHaveBeenCalledWith("t1"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/" }));
  });
});

describe("Join", () => {
  const preview = {
    tripId: "t9",
    title: "Taipei eats",
    startDate: "2027-01-10",
    endDate: "2027-01-12",
    role: "editor" as const,
    inviterName: "Mei",
    inviterAvatarUrl: null,
    memberCount: 2,
    placeCount: 14,
    dayCount: 3,
    countries: ["TW"],
    myRole: null,
  };

  it("shows the trip and joins", async () => {
    api.previewInvite.mockResolvedValue(preview);
    api.acceptInvite.mockResolvedValue({ tripId: "t9", role: "editor" });
    wrap(<JoinInvite token="tok" />);
    expect(await screen.findByText("Taipei eats")).toBeInTheDocument();
    expect(screen.getByText("14 places · 3 days")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Join trip" }));
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: "/trips/$tripId", params: { tripId: "t9" } }),
    );
  });

  it("offers to open the trip for someone already on it", async () => {
    api.previewInvite.mockResolvedValue({ ...preview, role: "viewer", myRole: "editor" });
    wrap(<JoinInvite token="tok" />);
    expect(await screen.findByText("Open trip")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join trip" })).toBeNull();
  });

  it("explains a link that no longer works", async () => {
    api.previewInvite.mockRejectedValue(new HttpError(404, "invite-not-found"));
    wrap(<JoinInvite token="tok" />);
    expect(await screen.findByText("This link doesn't work")).toBeInTheDocument();
  });
});
