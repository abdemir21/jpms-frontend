import { describe, expect, it, vi } from "vitest";
import { notificationTarget } from "./notifications";
import { reviewsApi } from "../api/endpoints";

vi.mock("../api/endpoints", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, reviewsApi: { ...real.reviewsApi, getInvitation: vi.fn() } };
});

describe("where a notification leads ([FE] 17)", () => {
  it("opens the manuscript page for manuscript notifications", async () => {
    expect(await notificationTarget({ entity_type: "manuscript", entity_id: 4 }, 2)).toBe("/manuscripts/4");
  });

  it("opens the invitation page for the invited reviewer", async () => {
    reviewsApi.getInvitation.mockResolvedValue({ id: 8, reviewer_id: 7, manuscript_id: 3 });
    expect(await notificationTarget({ entity_type: "review_invitation", entity_id: 8 }, 7)).toBe("/reviews/8");
  });

  it("opens the manuscript page for editors (e.g. invitation answered)", async () => {
    reviewsApi.getInvitation.mockResolvedValue({ id: 8, reviewer_id: 7, manuscript_id: 3 });
    expect(await notificationTarget({ entity_type: "review_invitation", entity_id: 8 }, 4)).toBe("/manuscripts/3");
  });

  it("returns no link when the invitation is no longer accessible or there is no entity", async () => {
    reviewsApi.getInvitation.mockRejectedValue(Object.assign(new Error("Forbidden"), { status: 403 }));
    expect(await notificationTarget({ entity_type: "review_invitation", entity_id: 8 }, 7)).toBeNull();
    expect(await notificationTarget({ entity_type: null, entity_id: null }, 7)).toBeNull();
  });
});

describe("bell stays in sync with the notifications page ([FE] 32)", () => {
  it("refreshes listeners when notifications are marked read elsewhere", async () => {
    const { renderHook } = await import("@testing-library/react");
    const { announceNotificationsChanged, useNotificationsChanged } = await import("./notifications");
    const handler = vi.fn();
    const { unmount } = renderHook(() => useNotificationsChanged(handler));
    announceNotificationsChanged();
    expect(handler).toHaveBeenCalledTimes(1);
    unmount();
    announceNotificationsChanged();
    expect(handler).toHaveBeenCalledTimes(1); // listener removed on unmount
  });
});
